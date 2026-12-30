import { Component, HostListener, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Sticker, StickerService } from '../../../../core/services/sticker.service';
import { stickerStill } from './sticker-still';

const RECENT_KEY = 'loto_recent_stickers';
const RECENT = -1;
const WIDTH = 340;
const HEIGHT = 400;

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

/**
 * Choose a sticker. On tablet and desktop it is a small window above the sticker button with a
 * tail pointing at it; on a phone it is a sheet above the message box.
 */
@Component({
  selector: 'app-sticker-picker',
  standalone: true,
  template: `
    <div class="sticker-picker" role="dialog" aria-label="Bảng sticker" [style.left.px]="place?.left" [style.top.px]="place?.top" [style.height.px]="place?.height" [style.--tail.px]="place?.tail" (click)="$event.stopPropagation()">
      <div class="tabs">
        <button type="button" [attr.aria-label]="query() === null ? 'Tìm sticker' : 'Đóng tìm kiếm'" [class.on]="query() !== null" (click)="toggleSearch()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        </button>
        @if (query() !== null) {
          <input type="text" class="search" placeholder="Tìm: lì xì, kinh..." aria-label="Tìm sticker" [value]="query()" (input)="search($event)" />
        } @else {
          <button type="button" aria-label="Vừa gửi" title="Vừa gửi" [class.on]="tab() === recentTab" (click)="tab.set(recentTab)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
          </button>
          <div class="strip">
            @for (cat of categories(); track cat.id) {
              <button type="button" [attr.aria-label]="cat.name" [title]="cat.name" [class.on]="activeTab() === cat.id" (click)="tab.set(cat.id)">
                <img [src]="cat.cover" alt="" />
              </button>
            }
          </div>
        }
      </div>
      <p class="cap">{{ caption() }}</p>
      <div class="grid">
        @for (s of shown(); track s.stickerId) {
          <button type="button" class="sticker-item" [title]="s.name" [disabled]="disabled()" (click)="choose(s)">
            <img [src]="still(s.url)" [alt]="s.name" loading="lazy" />
          </button>
        } @empty {
          <p class="empty">{{ tab() === recentTab && query() === null ? 'Chưa gửi sticker nào' : 'Không có sticker nào' }}</p>
        }
      </div>
    </div>
  `,
  styles: [`
    :host { display: contents; }
    .sticker-picker { position: absolute; left: 0; right: 0; bottom: 69px; z-index: 100; max-height: min(360px, calc(100% - 69px)); height: 360px; display: flex; flex-direction: column; background: var(--card); color: var(--ink); border-top: 4px solid var(--gold); border-radius: 22px 22px 0 0; box-shadow: 0 -6px 20px rgba(42, 26, 18, .18); }
    .tabs { display: flex; flex-shrink: 0; align-items: center; gap: 2px; padding: 6px 6px 0; border-bottom: 1px solid var(--line); }
    .tabs button { display: flex; flex: none; align-items: center; justify-content: center; width: 44px; height: 46px; border-bottom: 3px solid transparent; color: var(--muted); }
    .tabs button.on { border-bottom-color: var(--red); color: var(--red); }
    .tabs svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
    .tabs img { width: 34px; height: 34px; object-fit: contain; }
    .strip { display: flex; flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; }
    .search { flex: 1; min-width: 0; width: auto; height: 38px; margin: 4px 0; padding: 0 14px; border: 0; border-radius: 19px; background: var(--paper); color: var(--ink); font-size: 16px; }
    .cap { flex-shrink: 0; margin: 0; padding: 8px 12px 2px; font-size: 12px; font-weight: 700; color: var(--muted); }
    .grid { display: grid; flex: 1; min-height: 0; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); grid-auto-rows: max-content; align-content: start; gap: 4px; padding: 4px 8px 10px; overflow: hidden auto; overscroll-behavior: contain; }
    .sticker-item { aspect-ratio: 1; min-width: 0; padding: 2px; border-radius: 12px; }
    .sticker-item:hover, .sticker-item:focus-visible { background: var(--paper); }
    .sticker-item img { width: 100%; height: 100%; object-fit: contain; pointer-events: none; }
    .empty { grid-column: 1 / -1; margin: 0; padding: 24px 8px; text-align: center; font-size: 13px; color: var(--muted); }
    @media (min-width: 768px) {
      .sticker-picker { position: fixed; right: auto; bottom: auto; z-index: 1100; width: ${WIDTH}px; max-height: none; border: 0; border-radius: 16px; box-shadow: 0 10px 36px rgba(42, 26, 18, .38), 0 0 0 1px var(--line); animation: in .14s; }
      .sticker-picker::after { content: ''; position: absolute; bottom: -8px; left: var(--tail); width: 16px; height: 16px; background: var(--card); transform: rotate(45deg); box-shadow: 3px 3px 4px rgba(42, 26, 18, .12); }
      .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    }
    @keyframes in { from { opacity: 0; transform: translateY(8px) scale(.97); } }
    @media (prefers-reduced-motion: reduce) { .sticker-picker { animation: none; } }
  `],
})
export class StickerPickerComponent {
  /** The button the window points at. */
  anchor = input.required<HTMLElement>();
  disabled = input(false);
  picked = output<string>();
  closed = output<void>();

  private service = inject(StickerService);
  private loaded = toSignal(this.service.getActiveStickers(), { initialValue: [] as Sticker[] });
  readonly recentTab = RECENT;
  readonly still = stickerStill;

  tab = signal<number | null>(null);
  query = signal<string | null>(null);
  place: { left: number; top: number; height: number; tail: number } | null = null;

  categories = computed(() => {
    this.loaded();
    return this.service.getCategories().map((c) => ({ ...c, cover: stickerStill(this.of(c.id)[0]?.url ?? '') }));
  });
  activeTab = computed(() => this.tab() ?? this.categories()[0]?.id ?? RECENT);
  caption = computed(() => {
    if (this.query() !== null) return this.query() ? 'Kết quả' : 'Tất cả';
    if (this.activeTab() === RECENT) return 'Vừa gửi';
    return this.categories().find((c) => c.id === this.activeTab())?.name ?? '';
  });
  shown = computed(() => {
    const all = this.loaded();
    const q = this.query();
    if (q !== null) return all.filter((s) => plain(s.name).includes(plain(q.trim())));
    if (this.activeTab() === RECENT) {
      return this.recent().flatMap((id) => all.filter((s) => s.stickerId === id));
    }
    return this.of(this.activeTab());
  });

  ngOnInit() {
    this.position();
  }

  @HostListener('window:resize')
  position() {
    if (window.innerWidth < 768) {
      this.place = null;
      return;
    }
    const button = this.anchor().getBoundingClientRect();
    const centre = button.left + button.width / 2;
    const height = Math.min(HEIGHT, button.top - 24);
    // Lean towards the middle of the screen, away from the edge the chat is on
    const wanted = centre > window.innerWidth / 2 ? centre - 250 : centre - 56;
    const left = Math.max(8, Math.min(window.innerWidth - WIDTH - 8, wanted));
    this.place = { left, top: button.top - 12 - height, height, tail: centre - left - 8 };
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.closed.emit();
  }

  toggleSearch() {
    this.query.set(this.query() === null ? '' : null);
  }

  search(event: Event) {
    this.query.set((event.target as HTMLInputElement).value);
  }

  choose(sticker: Sticker) {
    const next = [sticker.stickerId, ...this.recent().filter((id) => id !== sticker.stickerId)].slice(0, 12);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    this.picked.emit(sticker.stickerId);
  }

  private recent(): string[] {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  private of(categoryId: number): Sticker[] {
    return this.loaded().filter((s) => s.categoryId === categoryId);
  }
}
