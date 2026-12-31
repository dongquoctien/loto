import { Injectable, OnDestroy, inject } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { Observable, Subject, BehaviorSubject, takeUntil } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { NoticeService } from './notice.service';

@Injectable({ providedIn: 'root' })
export class SocketService implements OnDestroy {
  private notices = inject(NoticeService);
  private socket: Socket | null = null;
  private destroy$ = new Subject<void>();
  /** Times in a row the server has dropped us without accepting the token */
  private rejections = 0;

  /** Emits true when socket reconnects after a disconnect */
  private reconnected$ = new Subject<void>();
  /** Observable that components can subscribe to for reconnect events */
  readonly onReconnected$ = this.reconnected$.asObservable();

  /** Tracks connection state */
  private connectionState$ = new BehaviorSubject<'connected' | 'disconnected' | 'reconnecting'>('disconnected');
  readonly connectionState = this.connectionState$.asObservable();

  constructor(private authService: AuthService) {
    // Listen for logout to disconnect socket
    this.authService.onLogout$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      console.log('User logged out, disconnecting socket');
      this.disconnect();
    });

    // Listen for login to reconnect socket with new token
    this.authService.onLogin$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      console.log('User logged in, reconnecting socket with new token');
      this.disconnect(); // Ensure old socket is fully disconnected
      this.connect(); // Connect with new token
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.retryNow());
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.retryNow();
      });
    }
  }

  /** Skip socket.io's growing retry delay once the phone is back online or back in front. */
  private retryNow(): void {
    if (!this.socket || this.socket.connected) return;
    this.socket.disconnect();
    this.socket.connect();
  }

  connect(): void {
    // Reuse the one socket: while it is still reconnecting a second one would take over
    // and private messages would land on the old one.
    if (this.socket) {
      if (!this.socket.active) this.socket.connect();
      return;
    }

    const token = this.authService.getToken();
    if (!token) return;

    this.socket = io(environment.wsUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      timeout: 20000,
    });

    this.socket.on('connect', () => {
      console.log('Socket connected, id:', this.socket?.id);
      const prevState = this.connectionState$.value;
      this.connectionState$.next('connected');

      // If we were disconnected/reconnecting, notify subscribers to rejoin
      if (prevState === 'reconnecting' || prevState === 'disconnected') {
        this.reconnected$.next();
      }
    });

    this.socket.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
      this.connectionState$.next(reason === 'io client disconnect' ? 'disconnected' : 'reconnecting');
      // socket.io does not retry by itself when the server closes the connection
      if (reason === 'io server disconnect') this.handleServerDisconnect();
    });

    this.socket.on('authenticated', () => (this.rejections = 0));

    this.socket.io.on('reconnect_attempt', (attempt) => {
      console.log(`Socket reconnection attempt #${attempt}`);
      this.connectionState$.next('reconnecting');
    });

    this.socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error.message);

      // Check if error is due to authentication failure (token expired/invalid)
      if (error.message?.includes('jwt') || error.message?.includes('unauthorized') || error.message?.includes('token')) {
        this.expireSession();
      }
    });
  }

  /** The server rejects a bad token by disconnecting, so tell that apart from a restart. */
  private handleServerDisconnect(): void {
    const socket = this.socket;
    this.rejections++;
    if (this.isTokenExpired() || this.rejections >= 3) {
      this.expireSession();
      return;
    }
    setTimeout(() => {
      if (socket && this.socket === socket) socket.connect();
    }, 1500);
  }

  private isTokenExpired(): boolean {
    try {
      const payload = this.authService.getToken()!.split('.')[1];
      const { exp } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
      return !!exp && exp * 1000 <= Date.now();
    } catch {
      return false;
    }
  }

  private expireSession(): void {
    this.rejections = 0;
    this.authService.logout(); // disconnects this socket
    this.notices.sessionExpired();
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.connectionState$.next('disconnected');
  }

  emit(event: string, data?: unknown): void {
    this.socket?.emit(event, data);
  }

  on<T>(event: string): Observable<T> {
    return new Observable<T>((subscriber) => {
      // Handler function to attach to socket
      const handler = (data: T) => subscriber.next(data);

      // If socket exists, attach handler immediately
      if (this.socket) {
        this.socket.on(event, handler);
      }

      // Subscribe to connection state to attach handler when socket connects
      const stateSub = this.connectionState$.subscribe((state) => {
        if (state === 'connected' && this.socket) {
          // Re-attach handler on reconnection (socket.io auto-removes on disconnect)
          this.socket.off(event, handler); // Remove to avoid duplicates
          this.socket.on(event, handler);
        }
      });

      return () => {
        stateSub.unsubscribe();
        this.socket?.off(event, handler);
      };
    });
  }

  get isConnected(): boolean {
    return this.socket?.connected ?? false;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.disconnect();
  }
}
