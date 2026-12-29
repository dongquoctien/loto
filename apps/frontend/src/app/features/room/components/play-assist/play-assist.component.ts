import { Component, EventEmitter, Input, Output } from '@angular/core';

/** The player's own status strip: what they are waiting for and what they have not ticked yet. */
@Component({
  selector: 'app-play-assist',
  standalone: true,
  template: `
    <div class="assist" [class.hot]="waiting.length > 0">
      <div class="status" aria-live="polite">
        @if (waiting.length > 0) {
          <span class="title">ĐANG ĐỢI ×{{ waiting.length }}</span>
          @if (detail) {
            <span class="detail">{{ detail }}</span>
          }
        } @else if (hint && missed > 0) {
          <span class="text">Còn {{ missed }} số đã kêu chưa đánh</span>
        } @else {
          <span class="text muted">Số đã kêu thì chạm vào ô để đánh dấu</span>
        }
      </div>
      @if (waiting.length > 0) {
        <div class="balls">
          @for (n of waiting; track n) {
            <span class="wait-ball">{{ n }}</span>
          }
        </div>
      }
      <button type="button" class="hint-btn" [class.on]="hint" [attr.aria-pressed]="hint" (click)="hintToggle.emit()" [attr.aria-label]="hint ? 'Tắt gợi ý' : 'Bật gợi ý'">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>
        </svg>
        <span>{{ hint ? 'Gợi ý bật' : 'Gợi ý tắt' }}</span>
      </button>
    </div>
  `,
  styles: [
    `
      .assist {
        display: flex; align-items: center; gap: 8px; min-height: 66px;
        background: var(--card); border: 1px solid var(--line);
        border-radius: var(--radius-card); padding: 6px 8px 6px 12px;
      }
      .assist.hot { background: var(--red-deep); border: 3px solid var(--gold); color: var(--card); padding: 4px 6px 4px 10px; }
      .status { flex: 1; min-width: 0; display: flex; flex-direction: column; }
      .title { font: 400 19px var(--font-head); color: var(--gold); }
      .detail { font-size: 12px; }
      .text { font-size: 13px; font-weight: 600; }
      .text.muted { color: var(--muted); font-weight: 400; }
      .balls { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; max-width: 150px; }
      .wait-ball {
        width: 42px; height: 42px; border-radius: 50%;
        display: inline-flex; align-items: center; justify-content: center;
        background: var(--gold); border: 3px solid var(--card); color: var(--ink);
        font: 700 22px var(--font-num);
        animation: beat 0.9s ease-in-out infinite;
      }
      @keyframes beat { 50% { transform: scale(1.12); } }
      @media (prefers-reduced-motion: reduce) { .wait-ball { animation: none; } }
      .hint-btn {
        flex-shrink: 0; min-width: 44px; min-height: 44px; padding: 2px 4px;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        color: var(--muted); font-size: 10px; border-radius: 10px;
      }
      .hint-btn svg { width: 20px; height: 20px; }
      .hint-btn.on { color: var(--red); }
      .hot .hint-btn { color: var(--line); }
      .hot .hint-btn.on { color: var(--gold); }
    `,
  ],
})
export class PlayAssistComponent {
  @Input() waiting: number[] = [];
  /** Which sheet each waiting number is on. */
  @Input() detail = '';
  @Input() missed = 0;
  @Input() hint = true;
  @Output() hintToggle = new EventEmitter<void>();
}
