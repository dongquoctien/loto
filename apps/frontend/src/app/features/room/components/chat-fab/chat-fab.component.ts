import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Input,
  OnChanges,
  ViewChild,
  afterNextRender,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ChatMessagePayload, ServerEvents } from '@loto/shared';
import { ChatService } from '../../../../core/services/chat.service';
import { SocketService } from '../../../../core/services/socket.service';
import { ChatPanelComponent } from '../chat-panel/chat-panel.component';

type Side = 'l' | 'r';
interface Rect { x: number; y: number; w: number; h: number; }

const SIZE = 60;
const EDGE = 8;
const PANEL_W = 340;
const PANEL_H = 540;
const STORE = 'loto_chat_fab';
/** What the button must never rest on. */
const KEEP_CLEAR = [
  '.inline-kinh',
  'app-game-controls',
  'app-sheet-display',
  '.stage-col .ball',
  '.side-col > *',
  '.ready-btn',
];

const hit = (a: Rect, b: Rect, pad = 4) =>
  a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

/** The room chat on tablet and desktop: a button to drag to either edge, and a window beside it. */
@Component({
  selector: 'app-chat-fab',
  standalone: true,
  imports: [ChatPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!blocked && !chat.fabHidden()) {
      @if (dragging()) {
        <div class="hide-zone" [class.over]="overHide()">Thả để ẩn</div>
      }

      <button
        #fab
        type="button"
        class="fab"
        [class.drag]="dragging()"
        [class.glide]="gliding()"
        [style.visibility]="placed() ? null : 'hidden'"
        [style.left.px]="pos().x"
        [style.top.px]="pos().y"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="(open() ? 'Đóng chat' : 'Mở chat') + (chat.unreadCount() ? ', ' + chat.unreadCount() + ' tin chưa đọc' : '') + '. Phím mũi tên để dời nút.'"
        (pointerdown)="down($event)"
        (pointermove)="move($event)"
        (pointerup)="up($event)"
        (pointercancel)="cancel()"
        (click)="tap()"
        (contextmenu)="showMenu($event)"
        (keydown)="nudge($event)"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4z" /><path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01" stroke-linecap="round" /></svg>
        @if (chat.unreadCount() > 0 && !open()) {
          <span class="badge">{{ chat.unreadCount() > 99 ? '99+' : chat.unreadCount() }}</span>
        }
      </button>

      @if (peek(); as m) {
        @if (!open() && !menu() && !dragging()) {
          <button type="button" class="peek" [style.top.px]="pos().y + 8" [style.left.px]="side() === 'l' ? pos().x + 68 : null" [style.right.px]="side() === 'r' ? 76 : null" (click)="openChat()">
            <b>{{ m.name }}</b><span>{{ m.text }}</span>
          </button>
        }
      }

      @if (open()) {
        <section class="panel" role="dialog" aria-modal="false" aria-label="Chat cả phòng" [style.left.px]="panel().x" [style.top.px]="panel().y" [style.width.px]="panel().w" [style.height.px]="panel().h">
          <header>
            <h2>Chat cả phòng</h2>
            <button type="button" aria-label="Vị trí nút chat" [attr.aria-expanded]="!!menu()" (click)="toggleMenu()">⋯</button>
            <button type="button" aria-label="Đóng chat" (click)="close()">×</button>
          </header>
          <app-chat-panel></app-chat-panel>
        </section>
      }

      @if (menu(); as at) {
        <div class="menu" role="menu" [style.left.px]="at.x" [style.top.px]="at.y">
          <p>Dời nút chat tới</p>
          <button type="button" role="menuitem" (click)="corner('l', 0)">Trên trái</button>
          <button type="button" role="menuitem" (click)="corner('r', 0)">Trên phải</button>
          <button type="button" role="menuitem" (click)="corner('l', 1)">Dưới trái</button>
          <button type="button" role="menuitem" (click)="corner('r', 1)">Dưới phải</button>
          <button type="button" role="menuitem" class="wide" (click)="hide()">Ẩn nút chat</button>
        </div>
      }
    }
  `,
  styles: [`
    :host { display: contents; }
    .fab { position: fixed; z-index: 195; width: 60px; height: 60px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--red); color: var(--gold); border: 3px solid var(--gold); box-shadow: 0 6px 16px rgba(42, 26, 18, .4); cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    .fab.glide { transition: left .2s, top .2s; }
    .fab.drag { transform: scale(1.1); cursor: grabbing; z-index: 960; }
    .fab svg { width: 28px; height: 28px; pointer-events: none; }
    .badge { position: absolute; top: -7px; right: -7px; min-width: 24px; height: 24px; padding: 0 6px; border-radius: 12px; background: var(--gold); color: var(--ink); border: 2px solid var(--card); font-size: 13px; font-weight: 700; line-height: 20px; }
    .peek { position: fixed; z-index: 194; max-width: 260px; min-height: 44px; display: flex; align-items: center; gap: 6px; padding: 6px 14px; border: 0; border-radius: 999px; background: rgba(42, 26, 18, .9); color: var(--card); font: inherit; font-size: 13px; cursor: pointer; animation: rise .25s; }
    .peek b { flex: none; color: var(--gold); }
    .peek span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .panel { position: fixed; z-index: 196; display: flex; flex-direction: column; overflow: hidden; background: var(--card); color: var(--ink); border: 2px solid var(--gold); border-radius: 18px; box-shadow: 0 14px 40px rgba(42, 26, 18, .35); animation: rise .18s; }
    header { display: flex; align-items: center; gap: 2px; flex-shrink: 0; padding: 2px 4px 2px 14px; background: var(--red); color: var(--card); }
    h2 { flex: 1; margin: 0; font-size: 17px; }
    header button { width: 44px; height: 44px; border-radius: 10px; color: var(--gold); font-size: 20px; }
    app-chat-panel { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .menu { position: fixed; z-index: 970; width: 236px; display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 6px; background: var(--card); color: var(--ink); border: 2px solid var(--red); border-radius: 14px; box-shadow: 0 10px 30px rgba(42, 26, 18, .35); }
    .menu p { grid-column: 1 / -1; margin: 0; padding: 2px 4px; font-size: 12px; color: var(--muted); }
    .menu button { min-height: 44px; border-radius: 10px; background: var(--paper); font-size: 13px; font-weight: 600; }
    .menu button.wide { grid-column: 1 / -1; color: var(--red); }
    .hide-zone { position: fixed; z-index: 950; left: 50%; bottom: 24px; transform: translateX(-50%); padding: 18px 34px; border-radius: 999px; border: 2px dashed var(--card); background: rgba(42, 26, 18, .85); color: var(--card); font-weight: 700; }
    .hide-zone.over { background: var(--red); border-color: var(--gold); }
    @keyframes rise { from { opacity: 0; transform: translateY(12px); } }
    @media (prefers-reduced-motion: reduce) { .fab.glide, .peek, .panel { animation: none; transition: none; } }
  `],
})
export class ChatFabComponent implements OnChanges {
  @Input({ required: true }) roomCode = '';
  @Input() myId: number | null = null;
  /** A result popup is on screen: stay out of the way. */
  @Input() blocked = false;
  /** Changes whenever the room is laid out differently, so the button can find a free spot again. */
  @Input() layoutKey = '';

  @ViewChild('fab') private fab?: ElementRef<HTMLButtonElement>;

  protected chat = inject(ChatService);

  open = signal(false);
  side = signal<Side>('r');
  pos = signal({ x: -100, y: -100 });
  panel = signal<Rect>({ x: 0, y: 0, w: PANEL_W, h: PANEL_H });
  menu = signal<{ x: number; y: number } | null>(null);
  dragging = signal(false);
  overHide = signal(false);
  /** The button stays unseen until it has its spot, so it never flies in from a corner. */
  placed = signal(false);
  /** It only slides when the player moves it; the room re-laying itself out moves it at once. */
  gliding = signal(false);
  peek = signal<{ name: string; text: string } | null>(null);

  /** Height as a share of the free edge: 0 at the top, 1 at the bottom. */
  private frac = 1;
  private grab: { px: number; py: number; x: number; y: number } | null = null;
  private swallowClick = false;
  private longPress?: ReturnType<typeof setTimeout>;
  private peekTimer?: ReturnType<typeof setTimeout>;
  private settle?: ReturnType<typeof setTimeout>;
  private glideTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    const destroyRef = inject(DestroyRef);
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null');
      if (saved) {
        this.side.set(saved.side === 'l' ? 'l' : 'r');
        this.frac = Math.min(1, Math.max(0, Number(saved.frac) || 0));
      }
    } catch {
      // a broken saved value just means the default spot
    }

    inject(SocketService)
      .on<ChatMessagePayload>(ServerEvents.CHAT_MESSAGE)
      .pipe(takeUntilDestroyed())
      .subscribe((m) => this.showPeek(m));

    // Other parts of the room close the chat when their own sheet closes
    effect(() => {
      if (this.open() && !this.chat.isPanelOpen()) untracked(() => this.chat.openPanel());
    });

    const relayout = () => this.place();
    window.visualViewport?.addEventListener('resize', relayout);
    const observer = new ResizeObserver(() => this.later());
    afterNextRender(() => {
      observer.observe(document.body);
      this.later();
    });

    destroyRef.onDestroy(() => {
      window.visualViewport?.removeEventListener('resize', relayout);
      observer.disconnect();
      clearTimeout(this.longPress);
      clearTimeout(this.peekTimer);
      clearTimeout(this.settle);
      clearTimeout(this.glideTimer);
      if (this.open()) this.chat.closePanel();
    });
  }

  ngOnChanges() {
    if (this.blocked) this.close();
    this.later();
  }

  @HostListener('window:resize')
  onResize() {
    this.place();
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    // The sticker window closes itself first
    if (document.querySelector('app-chat-fab .sticker-picker')) return;
    if (this.menu()) this.menu.set(null);
    else if (this.open()) this.close();
  }

  openChat() {
    this.peek.set(null);
    this.menu.set(null);
    this.chat.openPanel();
    this.open.set(true);
    this.place();
  }

  close() {
    this.menu.set(null);
    if (!this.open()) return;
    this.open.set(false);
    this.chat.closePanel();
  }

  tap() {
    if (this.swallowClick) {
      this.swallowClick = false;
      return;
    }
    if (this.open()) this.close();
    else this.openChat();
  }

  down(e: PointerEvent) {
    if (e.button !== 0) return;
    this.swallowClick = false;
    this.grab = { px: e.clientX, py: e.clientY, ...this.pos() };
    this.fab?.nativeElement.setPointerCapture(e.pointerId);
    this.longPress = setTimeout(() => {
      this.swallowClick = true;
      this.grab = null;
      this.openMenuAt(this.pos().x, this.pos().y);
    }, 550);
  }

  move(e: PointerEvent) {
    if (!this.grab) return;
    const dx = e.clientX - this.grab.px;
    const dy = e.clientY - this.grab.py;
    if (!this.dragging() && Math.hypot(dx, dy) < 8) return;
    clearTimeout(this.longPress);
    this.dragging.set(true);
    this.menu.set(null);
    this.pos.set({ x: this.grab.x + dx, y: this.grab.y + dy });
    this.overHide.set(e.clientY > window.innerHeight - 100 && Math.abs(e.clientX - window.innerWidth / 2) < 110);
    if (this.open()) this.close();
  }

  up(e: PointerEvent) {
    clearTimeout(this.longPress);
    this.grab = null;
    if (!this.dragging()) return;
    this.swallowClick = true;
    this.dragging.set(false);
    if (this.overHide()) {
      this.overHide.set(false);
      this.hide();
      return;
    }
    const { top, bottom } = this.limits();
    this.side.set(this.pos().x + SIZE / 2 < window.innerWidth / 2 ? 'l' : 'r');
    this.frac = bottom > top ? Math.min(1, Math.max(0, (this.pos().y - top) / (bottom - top))) : 1;
    this.save();
    this.glide();
    this.place();
  }

  cancel() {
    clearTimeout(this.longPress);
    this.grab = null;
    this.dragging.set(false);
    this.overHide.set(false);
    this.place();
  }

  showMenu(e: Event) {
    e.preventDefault();
    this.swallowClick = false;
    this.openMenuAt(this.pos().x, this.pos().y);
  }

  toggleMenu() {
    if (this.menu()) this.menu.set(null);
    else this.openMenuAt(this.panel().x + this.panel().w - 240, this.panel().y + 48);
  }

  corner(side: Side, frac: number) {
    this.side.set(side);
    this.frac = frac;
    this.menu.set(null);
    this.save();
    this.glide();
    this.place();
  }

  hide() {
    this.close();
    this.chat.setFabHidden(true);
  }

  nudge(e: KeyboardEvent) {
    const step = { ArrowUp: -0.1, ArrowDown: 0.1 }[e.key];
    if (step !== undefined) this.frac = Math.min(1, Math.max(0, this.frac + step));
    else if (e.key === 'ArrowLeft') this.side.set('l');
    else if (e.key === 'ArrowRight') this.side.set('r');
    else return;
    e.preventDefault();
    this.save();
    this.glide();
    this.place();
  }

  private glide() {
    this.gliding.set(true);
    clearTimeout(this.glideTimer);
    this.glideTimer = setTimeout(() => this.gliding.set(false), 300);
  }

  private openMenuAt(x: number, y: number) {
    this.menu.set({
      x: Math.max(EDGE, Math.min(window.innerWidth - 244, x)),
      y: Math.max(EDGE, Math.min(window.innerHeight - 210, y)),
    });
  }

  private save() {
    localStorage.setItem(STORE, JSON.stringify({ side: this.side(), frac: this.frac }));
  }

  /** Wait for the room to finish re-laying itself out. */
  private later() {
    clearTimeout(this.settle);
    this.settle = setTimeout(() => this.place(), 120);
  }

  private rects(selector: string): Rect[] {
    return Array.from(document.querySelectorAll(selector))
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height }));
  }

  private limits() {
    const header = this.rects('.sticky-top')[0];
    const bar = this.rects('.mobile-bottom-bar')[0];
    const top = (header ? header.y + header.h : 60) + EDGE;
    const floor = bar ? bar.y : window.innerHeight;
    return { top, floor, bottom: floor - SIZE - EDGE };
  }

  private place() {
    if (this.dragging()) return;
    const { top, floor, bottom } = this.limits();
    const xOf = (side: Side) => (side === 'l' ? EDGE : window.innerWidth - SIZE - EDGE);
    const wanted = top + this.frac * Math.max(0, bottom - top);
    const blockers = KEEP_CLEAR.flatMap((s) => this.rects(s));
    const free = (x: number, y: number) => !blockers.some((b) => hit({ x, y, w: SIZE, h: SIZE }, b));

    // The nearest free height on the chosen edge, then on the other one
    let at = { side: this.side(), x: xOf(this.side()), y: wanted };
    search: for (const side of [this.side(), this.side() === 'l' ? 'r' : 'l'] as Side[]) {
      const x = xOf(side);
      for (let d = 0; d <= bottom - top; d += 8) {
        for (const y of [wanted - d, wanted + d]) {
          if (y >= top && y <= bottom && free(x, y)) {
            at = { side, x, y };
            break search;
          }
        }
      }
    }
    this.pos.set({ x: at.x, y: at.y });
    this.placed.set(true);
    if (this.open()) this.placePanel(at, top, floor);
  }

  private placePanel(at: { side: Side; x: number; y: number }, top: number, floor: number) {
    const view = window.visualViewport?.height ?? window.innerHeight;
    const low = Math.min(floor, view) - EDGE;
    const w = Math.min(PANEL_W, window.innerWidth - EDGE * 2);
    let h = Math.min(PANEL_H, low - top);
    let x = at.side === 'r' ? window.innerWidth - w - EDGE : EDGE;
    let y: number;
    const above = at.y - 10 - top;
    const below = low - (at.y + SIZE + 10);
    if (above >= 360) {
      h = Math.min(h, above);
      y = at.y - 10 - h;
    } else if (below >= 360) {
      h = Math.min(h, below);
      y = at.y + SIZE + 10;
    } else {
      x = at.side === 'r' ? at.x - 10 - w : at.x + SIZE + 10;
      y = Math.max(top, Math.min(low - h, at.y + SIZE / 2 - h / 2));
    }
    // Never cover KINH or the newest number
    for (const r of [...this.rects('.stage-col .ball'), ...this.rects('.inline-kinh app-kinh-button')]) {
      if (!hit({ x, y, w, h }, r, 6)) continue;
      const room = r.y - 8 - top;
      const under = low - (r.y + r.h + 8);
      if (room >= 300) {
        h = Math.min(h, room);
        y = Math.min(y, r.y - 8 - h);
      } else if (under >= 300) {
        y = r.y + r.h + 8;
        h = Math.min(h, under);
      } else {
        x = at.side === 'r' ? r.x + r.w + 8 : r.x - 8 - w;
      }
    }
    this.panel.set({ x: Math.max(EDGE, Math.min(window.innerWidth - w - EDGE, x)), y: Math.max(top, y), w, h });
  }

  private showPeek(m: ChatMessagePayload) {
    if (m.roomCode !== this.roomCode || m.senderId === this.myId || this.open()) return;
    if (m.type !== 'text' && m.type !== 'sticker') return;
    this.peek.set({ name: m.senderName, text: m.type === 'sticker' ? 'gửi một nhãn dán' : m.content });
    clearTimeout(this.peekTimer);
    this.peekTimer = setTimeout(() => this.peek.set(null), 3500);
  }
}
