import { Component, Input, signal } from '@angular/core';
import { BOARD_ROWS, numberToWords, rhymeFor } from '../../utils/lo-to-caller';

/** The "người kêu số" area: current number with its call-out line, plus the 1–90 board. */
@Component({
  selector: 'app-caller-stage',
  standalone: true,
  template: `
    <section class="stage" [class.full]="openByDefault">
      <div class="now">
        @if (lastCalled !== null) {
          @for (n of [lastCalled]; track n) {
            <div class="ball">{{ n }}</div>
          }
        } @else {
          <div class="ball waiting">?</div>
        }
        <div class="info">
          <div class="words" aria-live="polite">
            @if (lastCalled !== null) {
              <span class="rhyme">{{ rhyme(lastCalled) }}…</span>
              <strong class="reading">{{ words(lastCalled) }}</strong>
            } @else {
              <span class="rhyme">Cờ ra con mấy, con mấy gì đây…</span>
              <strong class="reading">Chờ số đầu tiên</strong>
            }
          </div>
          <!-- Newest first; scroll sideways for the older calls -->
          <div class="recent" aria-label="Các số đã kêu trước đó">
            @for (n of previous(); track n) {
              <span>{{ n }}</span>
            }
          </div>
        </div>
        <ng-content />
        <button type="button" class="board-toggle" [attr.aria-expanded]="isOpen()" (click)="toggleBoard()">
          {{ isOpen() ? 'Ẩn bảng' : 'Bảng số' }}
        </button>
      </div>

      <div class="board" [class.open]="isOpen()">
        <span class="board-title">Bảng số · {{ calledNumbers.length }}/90</span>
        @for (row of rows; track $index) {
          <div class="board-row">
            @for (n of row; track n) {
              <span
                class="num"
                [class.called]="calledNumbers.includes(n)"
                [class.latest]="n === lastCalled"
                >{{ n }}</span
              >
            }
          </div>
        }
      </div>
    </section>
  `,
  styles: [
    `
      .stage { display: flex; flex-direction: column; gap: 8px; }
      .now, .board { background: var(--card); border: 1px solid var(--line); border-radius: var(--radius-card); padding: 10px; }
      .now { display: flex; align-items: center; gap: 10px; }
      .ball {
        flex-shrink: 0; width: 64px; height: 64px; border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        background: var(--red); border: 3px solid var(--gold); color: var(--card);
        font: 700 34px var(--font-num);
        animation: drop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
      }
      .ball.waiting { background: var(--paper); border-color: var(--line); color: var(--muted); }
      @keyframes drop { from { transform: translateY(-14px) scale(0.6) rotate(-25deg); opacity: 0; } }
      .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
      .words { height: 80px; display: flex; flex-direction: column; justify-content: center; overflow: hidden; }
      .rhyme, .reading { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
      .rhyme, .reading { flex-shrink: 0; }
      .rhyme { font-size: 12px; line-height: 16px; font-style: italic; color: var(--muted); }
      .reading { font: 400 19px/24px var(--font-head); color: var(--red); }
      .reading::first-letter { text-transform: uppercase; }
      .recent { display: flex; gap: 4px; min-height: 30px; overflow-x: auto; scrollbar-width: none; }
      .recent span {
        flex-shrink: 0; width: 30px; height: 30px; border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        border: 2px solid var(--line); font: 700 16px var(--font-num);
      }
      .board-toggle {
        flex-shrink: 0; width: 64px; min-height: 56px; padding: 0 2px; border-radius: 12px; white-space: nowrap;
        background: var(--paper); color: var(--red); font-size: 13px; font-weight: 700;
      }
      .board { display: none; flex-direction: column; gap: 3px; min-width: 0; }
      .board.open { display: flex; }
      .board-title { font-size: 12px; font-weight: 700; margin-bottom: 2px; }
      .board-row { display: grid; grid-template-columns: repeat(11, minmax(0, 1fr)); gap: 3px; }
      .num {
        text-align: center; padding: 2px 0; border-radius: 4px;
        font: 700 15px var(--font-num); color: var(--muted); background: var(--paper);
      }
      .num.called { background: var(--red); color: var(--card); }
      .num.latest { background: var(--gold); color: var(--ink); }

      /* Host and spectators on a phone: big ball in the middle, board under it */
      @media (max-width: 767px) {
        .full .now { flex-direction: column; background: none; border: 0; padding: 4px 0; text-align: center; }
        .full .ball { width: 120px; height: 120px; font-size: 68px; }
        .full .info { flex: none; width: 100%; align-items: center; }
        .full .words { height: 64px; width: 100%; align-items: center; }
        .full .reading { font-size: 26px; line-height: 32px; -webkit-line-clamp: 1; }
        .full .recent { max-width: 100%; }
        .full .board-toggle { width: auto; min-height: 44px; padding: 0 16px; background: var(--card); }
      }

      @media (min-width: 768px) {
        .board-toggle { display: none; }
        .board { display: flex; }
        .now { flex-direction: column; text-align: center; padding: 12px; }
        .ball { width: 88px; height: 88px; font-size: 50px; }
        .info { flex: none; width: 100%; align-items: center; }
        .words { width: 100%; height: 88px; align-items: center; }
        .reading { font-size: 22px; line-height: 28px; }
        .recent { max-width: 100%; }
      }
      /* Short phones: one line each, so the whole sheet stays above the bottom bar */
      @media (max-width: 767px) and (max-height: 700px) {
        .stage:not(.full) .words { height: 38px; }
        .stage:not(.full) .rhyme, .stage:not(.full) .reading { -webkit-line-clamp: 1; }
        .stage:not(.full) .rhyme { font-size: 11px; line-height: 14px; }
        .stage:not(.full) .reading { font-size: 17px; line-height: 22px; }
        .stage:not(.full) .now { padding: 6px 8px; }
      }
      @media (min-width: 768px) and (max-width: 1023px) {
        .stage { display: grid; grid-template-columns: 220px minmax(0, 1fr); align-items: stretch; }
      }
      @media (min-width: 1024px) {
        .stage.full { display: grid; grid-template-columns: 240px minmax(0, 1fr); align-items: start; }
        .full .num { padding: 7px 0; font-size: 18px; }
      }
    `,
  ],
})
export class CallerStageComponent {
  @Input() calledNumbers: number[] = [];
  @Input() lastCalled: number | null = null;
  /** Open the board until the user chooses otherwise (used for players without a sheet). */
  @Input() openByDefault = false;

  readonly rows = BOARD_ROWS;
  readonly words = numberToWords;
  readonly rhyme = rhymeFor;

  private userChoice = signal<boolean | null>(null);

  previous(): number[] {
    return this.calledNumbers.filter((n) => n !== this.lastCalled).reverse();
  }

  isOpen(): boolean {
    return this.userChoice() ?? this.openByDefault;
  }

  toggleBoard(): void {
    this.userChoice.set(!this.isOpen());
  }
}
