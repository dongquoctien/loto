import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { LeaderboardRow } from '@loto/shared';
import { environment } from '../../../environments/environment';

export function leaderTitle(row: LeaderboardRow, index: number): string {
  if (index === 0) return `Thần Tài · Kinh ${row.wins} ván`;
  return row.games <= 2 ? 'Lộc lá · mới vào đã trúng' : `Kinh ${row.wins} ván`;
}

const money = (value: number) => `+${value.toLocaleString('vi-VN')}đ`;

/** Who is ahead: this week everywhere, or since the start in one room. */
@Component({
  selector: 'app-leaderboard-dialog',
  standalone: true,
  template: `
    <div class="t-overlay" (click)="closed.emit()">
      <div class="t-dialog board" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
        <h3 class="t-title">{{ roomCode() ? 'Tổng kết buổi chơi' : 'Bảng vàng tuần này' }}</h3>
        <img src="/stickers/tet/phat-tai.svg" alt="" />
        @if (rows(); as list) {
          @for (row of list; track row.userId; let i = $index) {
            <div class="row t-card">
              <b class="t-num rank">{{ i + 1 }}</b>
              <span class="who"><strong>{{ row.name }}</strong><small>{{ title(row, i) }}</small></span>
              <b class="t-num">{{ amount(row.net) }}</b>
            </div>
          } @empty {
            <p>Chưa ai lời. Chơi thêm ván nữa nào!</p>
          }
          @if (roomCode() && list.length > 0) {
            <button type="button" class="t-btn" (click)="share(list)">Gửi vào chat</button>
          }
        } @else {
          <p>{{ failed() ? 'Không tải được, thử lại sau.' : 'Đang tính...' }}</p>
        }
        <button type="button" class="t-btn ghost" (click)="closed.emit()">Đóng</button>
      </div>
    </div>
  `,
  styles: [`
    .t-overlay { z-index: 2200; }
    .board { display: flex; flex-direction: column; gap: 8px; text-align: center; max-height: 92dvh; overflow-y: auto; padding-bottom: calc(18px + env(safe-area-inset-bottom, 0px)); }
    h3 { font-size: 22px; color: var(--red); }
    img { width: 96px; height: 96px; object-fit: contain; align-self: center; }
    .row { display: flex; align-items: center; gap: 10px; padding: 8px 12px; text-align: left; }
    .rank { font-size: 22px; color: var(--red); width: 18px; }
    .who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .who strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .who small, p { font-size: 12px; color: var(--muted); }
    .t-btn { flex-shrink: 0; }
  `],
})
export class LeaderboardDialogComponent implements OnInit {
  private http = inject(HttpClient);

  roomCode = input<string | null>(null);
  closed = output<void>();
  send = output<string>();

  rows = signal<LeaderboardRow[] | null>(null);
  failed = signal(false);

  readonly title = leaderTitle;
  readonly amount = money;

  ngOnInit() {
    const code = this.roomCode();
    const url = code ? `${environment.apiUrl}/rooms/${code}/report/leaderboard` : `${environment.apiUrl}/leaderboard/week`;
    this.http.get<LeaderboardRow[]>(url).subscribe({
      next: (rows) => this.rows.set(rows),
      error: () => this.failed.set(true),
    });
  }

  share(list: LeaderboardRow[]) {
    this.send.emit(['🏆 Tổng kết buổi chơi', ...list.map((r, i) => `${i + 1}. ${r.name} ${money(r.net)}`)].join(' · '));
    this.closed.emit();
  }
}
