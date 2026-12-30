import { Component, OnDestroy, OnInit, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { FunState, LIXI_TOTALS, LUCKY_WINDOW, LixiMode, LixiView, LuckyHit, LuckyPick, ThrownSticker } from '@loto/shared';
import { SocketService } from '../../../../core/services/socket.service';

interface FunRoomPlayer {
  userId: number;
  displayName: string;
  isOnline: boolean;
}

/** Lucky numbers, thrown stickers and play-money envelopes: the parts of a round that are only for fun. */
@Component({
  selector: 'app-room-fun',
  standalone: true,
  template: `
    <div class="fun-bar">
      @if (gameStatus() === 'preparing') {
        <button type="button" class="fun-chip" (click)="openPicker()">
          {{ myPick() ? 'Số hên của bạn: ' + myPick() : 'Chọn số hên' }}
        </button>
      }
      @if (others().length > 0) {
        <button type="button" class="fun-chip" [class.on]="showThrow()" (click)="showThrow.set(!showThrow())">Ném sticker</button>
      }
      @if (lixi()?.mine) {
        <button type="button" class="fun-chip gold" (click)="hidden.set(0)">Mở lì xì</button>
      }
      @if (canGive()) {
        <button type="button" class="fun-chip gold" (click)="openGive()">Phát lì xì</button>
      }
    </div>

    @if (picks().length > 0 && gameStatus() !== 'finished') {
      <div class="lucky-row t-card">
        <span>Số hên của cả phòng</span>
        <div class="lucky-list">
          @for (pick of picks(); track pick.userId) {
            <span class="lucky" [class.me]="pick.userId === currentUserId()">
              <b class="t-num">{{ pick.number }}</b>
              <small>{{ pick.userId === currentUserId() ? 'Bạn' : pick.name }}</small>
            </span>
          }
        </div>
      </div>
    }

    @if (showPicker()) {
      <div class="t-overlay" (click)="showPicker.set(false)">
        <div class="t-dialog fun-dialog" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
          <h3 class="t-title">Chọn số hên ván này</h3>
          <p>Số của bạn mà ra trong {{ window }} số đầu là cả phòng phải khen</p>
          <div class="grid">
            @for (n of numbers; track n) {
              <button type="button" class="t-num" [class.on]="draft() === n" (click)="draft.set(n)">{{ n }}</button>
            }
          </div>
          <button type="button" class="t-btn" [disabled]="!draft()" (click)="confirmPick()">
            {{ draft() ? 'Chốt số ' + draft() : 'Chọn một số' }}
          </button>
          <button type="button" class="t-btn ghost" (click)="showPicker.set(false)">Bỏ qua</button>
        </div>
      </div>
    }

    @if (hit(); as h) {
      @if (h.userId === currentUserId()) {
        <div class="t-overlay top">
          <div class="t-dialog fun-dialog" role="alertdialog">
            <img src="/stickers/tet/cung-hy.svg" alt="" />
            <h3 class="t-title big">SỐ HÊN ĐÃ RA!</h3>
            <span class="ball t-num">{{ h.number }}</span>
            <p>Số thứ {{ h.order }}. Bạn là Vua Hên ván này!</p>
            <button type="button" class="t-btn" (click)="hit.set(null)">Nhận lời khen</button>
          </div>
        </div>
      } @else {
        <div class="hit-banner" role="status">
          <span class="ball small t-num">{{ h.number }}</span>
          <span><strong>{{ h.name }}</strong> trúng số hên ở lượt {{ h.order }}. Khen đi!</span>
        </div>
      }
    }

    @if (showThrow()) {
      <div class="throw-panel">
        <div class="targets">
          <span>Ném cho:</span>
          <button type="button" [class.on]="target() === null" (click)="target.set(null)">Cả phòng</button>
          @for (p of others(); track p.userId) {
            <button type="button" [class.on]="target() === p.userId" (click)="target.set(p.userId)">{{ p.displayName }}</button>
          }
          <button type="button" class="close" aria-label="Đóng" (click)="showThrow.set(false)">✕</button>
        </div>
        <div class="stickers">
          @for (s of throwables; track s) {
            <button type="button" (click)="throwSticker(s)"><img [src]="'/stickers/tet/' + s + '.svg'" [alt]="s" /></button>
          }
        </div>
      </div>
    }

    <div class="fly-layer" aria-hidden="true">
      @for (f of flying(); track f.id) {
        <div class="flying" [style.left.%]="f.x" [style.top.%]="f.y">
          <img [src]="f.url" alt="" />
          <span>{{ f.label }}</span>
        </div>
      }
    </div>

    @if (showGive()) {
      <div class="t-overlay top" (click)="showGive.set(false)">
        <div class="t-dialog fun-dialog" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
          <img src="/stickers/tet/li-xi.svg" alt="" />
          <h3 class="t-title">Bạn thắng rồi! Phát lộc?</h3>
          <strong class="label">Tổng lộc</strong>
          <div class="pick-row">
            @for (t of totals; track t) {
              <button type="button" [class.on]="total() === t" (click)="total.set(t)">{{ t }}</button>
            }
          </div>
          <strong class="label">Chia kiểu</strong>
          <div class="pick-row">
            <button type="button" [class.on]="mode() === 'random'" (click)="mode.set('random')">Hên xui</button>
            <button type="button" [class.on]="mode() === 'even'" (click)="mode.set('even')">Chia đều</button>
          </div>
          <p>Lộc ảo cho vui, không tính vào tiền ván.</p>
          <button type="button" class="t-btn" (click)="give()">Phát cho cả phòng</button>
          <button type="button" class="t-btn ghost" (click)="showGive.set(false)">Để sau</button>
        </div>
      </div>
    }

    @if (envelope(); as env) {
      <div class="t-overlay top">
        <div class="t-dialog fun-dialog" role="dialog" aria-modal="true">
          @if (env.shares) {
            <img src="/stickers/tet/phat-tai.svg" alt="" />
            @if (myShare(env); as amount) {
              <span class="won t-num">+{{ amount }}</span>
              <p>lộc từ {{ env.giver.name }}</p>
            } @else {
              <h3 class="t-title">Bạn đã phát {{ env.total }} lộc</h3>
            }
            <ul>
              @for (s of env.shares; track s.userId) {
                <li><span>{{ s.userId === currentUserId() ? 'Bạn' : s.name }}</span><b class="t-num">{{ s.amount }}</b></li>
              }
            </ul>
            <p>Lộc ảo cho vui, không tính vào tiền ván.</p>
            @if (env.giver.userId === currentUserId()) {
              <button type="button" class="t-btn" (click)="closeEnvelope(env)">Đóng</button>
            } @else {
              <button type="button" class="t-btn" (click)="thank(env)">Cảm ơn {{ env.giver.name }}</button>
            }
          } @else {
            <h3 class="t-title">{{ env.giver.name }} phát lì xì!</h3>
            <button type="button" class="envelope t-title" (click)="open(env)">LỘC</button>
            <p>Còn {{ env.unopened }} bao · chạm để mở</p>
            <button type="button" class="t-btn" (click)="open(env)">Mở bao</button>
            <button type="button" class="t-btn ghost" (click)="closeEnvelope(env)">Để sau</button>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    :host { display: contents; }
    .fun-bar { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
    .fun-bar:empty { display: none; }
    .fun-chip { min-height: 40px; padding: 0 16px; border-radius: 20px; border: 1px solid var(--line); background: var(--card); color: var(--ink); font-weight: 700; font-size: 13px; }
    .fun-chip.on { background: var(--red); color: var(--gold); border-color: var(--red); }
    .fun-chip.gold { background: var(--gold); border-color: var(--gold); }
    .lucky-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 12px; font-size: 13px; font-weight: 700; }
    .lucky-list { display: flex; gap: 8px; overflow-x: auto; }
    .lucky { display: flex; flex-direction: column; align-items: center; gap: 2px; max-width: 64px; }
    .lucky b { width: 30px; height: 30px; border-radius: 50%; border: 3px solid var(--line); display: flex; align-items: center; justify-content: center; font-size: 15px; box-sizing: border-box; }
    .lucky.me b { background: var(--gold); border-color: var(--gold); }
    .lucky small { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 400; font-size: 11px; }
    .t-overlay.top { z-index: 2200; }
    .fun-dialog { display: flex; flex-direction: column; align-items: stretch; gap: 8px; text-align: center; max-height: 92dvh; overflow-y: auto; padding-bottom: calc(18px + env(safe-area-inset-bottom, 0px)); }
    .fun-dialog > img { width: 110px; height: 110px; object-fit: contain; align-self: center; }
    .fun-dialog h3 { font-size: 22px; color: var(--red); }
    .fun-dialog h3.big { font-size: 28px; }
    .fun-dialog p { font-size: 13px; color: var(--muted); }
    .fun-dialog .t-btn { flex-shrink: 0; }
    .grid { display: grid; grid-template-columns: repeat(9, 1fr); gap: 4px; }
    .grid button { aspect-ratio: 1; min-width: 0; padding: 0; border-radius: 8px; background: var(--paper); color: var(--ink); font-weight: 700; font-size: 15px; }
    .grid button.on { background: var(--red); color: var(--gold); }
    .ball { align-self: center; width: 88px; height: 88px; flex-shrink: 0; border-radius: 50%; background: var(--gold); display: flex; align-items: center; justify-content: center; font-size: 40px; font-weight: 700; }
    .ball.small { width: 36px; height: 36px; font-size: 18px; color: var(--ink); }
    .hit-banner { position: fixed; left: 8px; right: 8px; top: calc(68px + env(safe-area-inset-top, 0px)); max-width: 440px; margin: 0 auto; z-index: 1800; display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 14px; background: var(--red); color: var(--card); border: 2px solid var(--gold); font-size: 13px; pointer-events: none; }
    .throw-panel { position: fixed; left: 8px; right: 8px; bottom: calc(84px + env(safe-area-inset-bottom, 0px)); max-width: 440px; margin: 0 auto; z-index: 260; padding: 8px; border-radius: 16px; background: var(--card); border: 1px solid var(--line); box-shadow: 0 6px 24px rgba(42, 26, 18, .25); }
    .targets { display: flex; align-items: center; gap: 6px; overflow-x: auto; font-size: 12px; }
    .targets button { flex-shrink: 0; min-height: 32px; max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 10px; border-radius: 16px; background: var(--paper); color: var(--ink); font-size: 12px; }
    .targets button.on { background: var(--red); color: var(--gold); font-weight: 700; }
    .targets .close { margin-left: auto; }
    .stickers { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; margin-top: 6px; }
    .stickers button { padding: 2px; background: transparent; border-radius: 10px; }
    .stickers button:active { transform: scale(.9); background: var(--paper); }
    .stickers img { width: 100%; aspect-ratio: 1; object-fit: contain; display: block; }
    .fly-layer { position: fixed; inset: 0; z-index: 1850; pointer-events: none; overflow: hidden; }
    .flying { position: absolute; display: flex; flex-direction: column; align-items: center; animation: fly 2.6s ease-out forwards; }
    .flying img { width: 96px; height: 96px; object-fit: contain; }
    .flying span { padding: 3px 10px; border-radius: 12px; background: var(--ink); color: var(--card); font-size: 12px; font-weight: 700; white-space: nowrap; }
    @keyframes fly { 0% { transform: translateY(60vh) scale(.4) rotate(-20deg); opacity: 0; } 18% { transform: translateY(0) scale(1.15) rotate(6deg); opacity: 1; } 28% { transform: scale(1) rotate(0); } 82% { opacity: 1; } 100% { transform: translateY(-20px); opacity: 0; } }
    .label { font-size: 12px; }
    .pick-row { display: flex; gap: 8px; }
    .pick-row button { flex: 1; min-height: 44px; border-radius: 22px; background: var(--paper); color: var(--ink); font-weight: 700; }
    .pick-row button.on { background: var(--red); color: var(--gold); }
    .envelope { align-self: center; width: 150px; height: 190px; flex-shrink: 0; border-radius: 14px; background: var(--red); color: var(--gold); border: 4px solid var(--gold); font-size: 30px; }
    .won { font-size: 56px; font-weight: 700; color: var(--red); line-height: 1; }
    ul { list-style: none; padding: 0; margin: 0; }
    li { display: flex; justify-content: space-between; padding: 6px 4px; border-bottom: 1px solid var(--line); font-size: 14px; }
    @media (min-width: 1024px) { .throw-panel { bottom: 16px; } }
    @media (prefers-reduced-motion: reduce) { .flying { animation: none; } }
  `],
})
export class RoomFunComponent implements OnInit, OnDestroy {
  private socket = inject(SocketService);
  private destroy$ = new Subject<void>();

  gameStatus = input.required<string>();
  players = input.required<FunRoomPlayer[]>();
  currentUserId = input.required<number | null | undefined>();
  roomCode = input.required<string>();

  readonly window = LUCKY_WINDOW;
  readonly totals = LIXI_TOTALS;
  readonly numbers = Array.from({ length: 90 }, (_, i) => i + 1);
  readonly throwables = ['hu', 'khinh', 'tuc', 'voi', 'do-do', 'chung-tien'];

  picks = signal<LuckyPick[]>([]);
  hit = signal<LuckyHit | null>(null);
  lixi = signal<LixiView | null>(null);
  canGive = signal(false);
  showPicker = signal(false);
  draft = signal<number | null>(null);
  showThrow = signal(false);
  target = signal<number | null>(null);
  showGive = signal(false);
  total = signal<number>(100);
  mode = signal<LixiMode>('random');
  flying = signal<{ id: number; url: string; label: string; x: number; y: number }[]>([]);
  /** Round whose envelope popup was put away */
  hidden = signal(0);

  myPick = computed(() => this.picks().find((p) => p.userId === this.currentUserId())?.number ?? null);
  others = computed(() => this.players().filter((p) => p.userId !== this.currentUserId() && p.isOnline));
  envelope = computed(() => {
    const view = this.lixi();
    if (!view || view.sessionId === this.hidden()) return null;
    return view.mine || view.shares ? view : null;
  });

  private flyId = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();

  constructor() {
    // A round starting or ending changes who may hand out an envelope
    effect(() => {
      this.gameStatus();
      untracked(() => this.socket.emit('fun:state', {}));
    });
  }

  ngOnInit() {
    this.on<FunState>('fun:state', (state) => {
      this.picks.set(state.picks);
      this.lixi.set(state.lixi);
      this.canGive.set(state.canGiveLixi);
    });
    this.on<{ picks: LuckyPick[] }>('fun:picks', (data) => this.picks.set(data.picks));
    this.on<LuckyHit>('fun:lucky-hit', (hit) => {
      this.hit.set(hit);
      this.later(() => this.hit.set(null), 6000);
    });
    this.on<ThrownSticker>('fun:thrown', (thrown) => this.fly(thrown));
    this.on('room:joined', () => this.socket.emit('fun:state', {}));
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
    this.timers.forEach(clearTimeout);
  }

  openPicker() {
    this.draft.set(this.myPick());
    this.showPicker.set(true);
  }

  confirmPick() {
    this.socket.emit('fun:lucky', { number: this.draft() });
    this.showPicker.set(false);
  }

  throwSticker(name: string) {
    this.socket.emit('fun:throw', { stickerId: `tet-${name}`, targetUserId: this.target() });
  }

  openGive() {
    this.showGive.set(true);
  }

  give() {
    this.socket.emit('fun:lixi-give', { total: this.total(), mode: this.mode() });
    this.showGive.set(false);
  }

  open(env: LixiView) {
    this.socket.emit('fun:lixi-open', { sessionId: env.sessionId });
  }

  closeEnvelope(env: LixiView) {
    this.hidden.set(env.sessionId);
  }

  thank(env: LixiView) {
    this.socket.emit('chat:send', { roomCode: this.roomCode(), content: `Cảm ơn ${env.giver.name} lì xì! 🧧` });
    this.closeEnvelope(env);
  }

  myShare(env: LixiView): number | null {
    return env.shares?.find((s) => s.userId === this.currentUserId())?.amount ?? null;
  }

  private fly(thrown: ThrownSticker) {
    const me = this.currentUserId();
    const name = (p: { userId: number; name: string }) => (p.userId === me ? 'Bạn' : p.name);
    const id = ++this.flyId;
    const label = thrown.to ? `${name(thrown.from)} → ${name(thrown.to)}` : name(thrown.from);
    // At most a handful on screen, so a busy room never hides the sheet for long
    this.flying.update((list) => [...list.slice(-4), { id, url: thrown.url, label, x: 6 + Math.random() * 56, y: 18 + Math.random() * 40 }]);
    this.later(() => this.flying.update((list) => list.filter((f) => f.id !== id)), 2700);
  }

  private on<T>(event: string, handler: (data: T) => void) {
    this.socket.on<T>(event).pipe(takeUntil(this.destroy$)).subscribe(handler);
  }

  private later(task: () => void, ms: number) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      task();
    }, ms);
    this.timers.add(timer);
  }
}
