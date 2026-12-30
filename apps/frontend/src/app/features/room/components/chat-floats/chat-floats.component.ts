import { Component, DestroyRef, EventEmitter, Input, Output, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ChatMessagePayload, ServerEvents } from '@loto/shared';
import { ChatService } from '../../../../core/services/chat.service';
import { SocketService } from '../../../../core/services/socket.service';
import { StickerService } from '../../../../core/services/sticker.service';

interface Bubble {
  id: string;
  senderId: number;
  name: string;
  avatar: string | null;
  text: string;
  sticker: string | null;
  leaving: boolean;
}

/** How long a message floats above the Chat button before it starts to leave. */
const SHOW_MS = 3500;
const LEAVE_MS = 400;

/** New messages from others, floating above the Chat button while the chat is closed. */
@Component({
  selector: 'app-chat-floats',
  standalone: true,
  template: `
    @for (b of bubbles(); track b.id) {
      <button type="button" class="bub" [class.gone]="b.leaving" (click)="openChat()">
        <span class="av" [style.background]="colorOf(b.senderId)">
          @if (b.avatar) { <img [src]="b.avatar" alt="" /> } @else { {{ initial(b.name) }} }
        </span>
        <span class="tx"><b>{{ b.name }}</b>{{ b.text }}</span>
        @if (b.sticker) { <img class="stk" [src]="b.sticker" alt="sticker" /> }
      </button>
    }
  `,
  styles: [`
    :host { position: fixed; z-index: 230; left: 8px; bottom: calc(86px + env(safe-area-inset-bottom, 0px)); display: flex; flex-direction: column; align-items: flex-start; gap: 6px; pointer-events: none; }
    .bub { pointer-events: auto; display: flex; align-items: center; gap: 8px; max-width: min(250px, calc(100vw - 16px)); min-height: 40px; padding: 6px 12px 6px 6px; border: 0; border-radius: 999px; background: rgba(42, 26, 18, 0.86); color: var(--card); font: inherit; font-size: 13px; text-align: left; cursor: pointer; box-shadow: 0 4px 12px rgba(42, 26, 18, 0.3); animation: rise .28s cubic-bezier(.34, 1.56, .64, 1); transition: opacity .4s, transform .4s; }
    .av { flex: none; width: 28px; height: 28px; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; font-weight: 700; }
    .av img { width: 100%; height: 100%; object-fit: cover; }
    .tx { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tx b { color: var(--gold); margin-right: 6px; }
    .stk { flex: none; width: 40px; height: 40px; object-fit: contain; }
    .bub.gone { opacity: 0; transform: translateY(-18px); pointer-events: none; }
    @keyframes rise { from { opacity: 0; transform: translateY(20px) scale(.85); } }
    @media (min-width: 1024px) { :host { display: none; } }
    @media (prefers-reduced-motion: reduce) { .bub { animation: none; transition: none; } }
  `],
})
export class ChatFloatsComponent {
  @Input({ required: true }) roomCode = '';
  @Input() myId: number | null = null;
  @Input() max = 3;
  @Input() colorOf: (userId: number) => string = () => '';
  @Output() open = new EventEmitter<void>();

  bubbles = signal<Bubble[]>([]);

  private stickers = inject(StickerService);
  private chat = inject(ChatService);
  private timers = new Set<ReturnType<typeof setTimeout>>();

  constructor() {
    const destroyRef = inject(DestroyRef);

    // Only live messages: history loaded on joining never floats
    inject(SocketService)
      .on<ChatMessagePayload>(ServerEvents.CHAT_MESSAGE)
      .pipe(takeUntilDestroyed())
      .subscribe((m) => this.push(m));

    // The list is otherwise only fetched when the chat is opened
    this.stickers.getActiveStickers().pipe(takeUntilDestroyed()).subscribe();

    effect(() => {
      if (this.chat.isPanelOpen()) this.bubbles.set([]);
    });

    destroyRef.onDestroy(() => this.timers.forEach(clearTimeout));
  }

  openChat() {
    this.bubbles.set([]);
    this.open.emit();
  }

  initial(name: string): string {
    return (name.trim().split(/\s+/).pop() ?? '').charAt(0).toUpperCase();
  }

  private push(m: ChatMessagePayload) {
    if (m.roomCode !== this.roomCode || m.senderId === this.myId || this.chat.isPanelOpen()) return;
    if (m.type !== 'text' && m.type !== 'sticker') return;

    const sticker = m.type === 'sticker' && m.stickerId ? this.stickers.getStickerById(m.stickerId)?.url ?? null : null;
    const bubble: Bubble = {
      id: m.id,
      senderId: m.senderId,
      name: m.senderName,
      avatar: m.senderAvatar,
      text: sticker ? '' : m.content,
      sticker,
      leaving: false,
    };
    this.bubbles.update((list) => [...list, bubble].slice(-this.max));

    this.later(() => {
      this.bubbles.update((list) => list.map((b) => (b.id === m.id ? { ...b, leaving: true } : b)));
      this.later(() => this.bubbles.update((list) => list.filter((b) => b.id !== m.id)), LEAVE_MS);
    }, SHOW_MS);
  }

  private later(run: () => void, ms: number) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      run();
    }, ms);
    this.timers.add(timer);
  }
}
