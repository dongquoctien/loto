import { Component, Input, Output, EventEmitter, OnInit, signal, inject } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { avatarColor, initials } from '../player-list/avatar.util';

export interface PlayerProfile {
  id: number;
  displayName: string;
  avatarUrl: string | null;
  qrCodeUrl: string | null;
  winCount: number;
  gamesPlayed: number;
  winRate: number;
  totalRevenue: number;
}

@Component({
  selector: 'app-player-profile-popup',
  standalone: true,
  imports: [CommonModule, DecimalPipe],
  template: `
    <div class="overlay" (click)="close.emit()">
      <div class="profile-card" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
        @if (loading()) {
          <div class="state">
            <div class="loading-spinner"></div>
            <span>Đang tải...</span>
          </div>
        } @else if (error()) {
          <div class="state">
            <span>Không thể tải thông tin</span>
            <button type="button" class="t-btn outline" (click)="loadProfile()">Thử lại</button>
          </div>
        } @else if (profile()) {
          <div class="avatar" [style.background-color]="avatarColor(profile()!.id)">
            @if (profile()!.avatarUrl) {
              <img [src]="profile()!.avatarUrl" alt="" />
            } @else {
              {{ initials(profile()!.displayName) }}
            }
          </div>
          <h2 class="t-title player-name">{{ profile()!.displayName }}</h2>
          @if (profile()!.winCount > 0) {
            <span class="rank-badge" [ngClass]="'rank-' + getRank(profile()!.winCount)">
              Hạng {{ getRankName(profile()!.winCount) }}
            </span>
          }

          <div class="donut">
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <circle class="track" cx="18" cy="18" r="15.915" />
              @if (profile()!.winRate > 0) {
                <circle class="arc" cx="18" cy="18" r="15.915"
                        [attr.stroke-dasharray]="profile()!.winRate + ' ' + (100 - profile()!.winRate)" />
              }
            </svg>
            <div class="donut-text">
              <span class="t-num donut-value">{{ profile()!.winRate }}%</span>
              <span class="donut-label">Tỷ lệ thắng</span>
            </div>
          </div>

          <div class="stats">
            <div class="stat">
              <span class="t-num stat-value">{{ profile()!.gamesPlayed }}</span>
              <span class="stat-label">Ván đã chơi</span>
            </div>
            <div class="stat">
              <span class="t-num stat-value">{{ profile()!.winCount }}</span>
              <span class="stat-label">Ván thắng</span>
            </div>
            <div class="stat" [class.negative]="profile()!.totalRevenue < 0"
                 [title]="'Tiền thắng - Tiền thua: ' + (profile()!.totalRevenue | number:'1.0-0') + 'đ'">
              <span class="t-num stat-value">{{ formatRevenue(profile()!.totalRevenue) }}</span>
              <span class="stat-label">Lời/lỗ</span>
            </div>
          </div>

          @if (profile()!.qrCodeUrl) {
            <button type="button" class="t-btn gold" [attr.aria-expanded]="qrExpanded()" (click)="toggleQr()">
              {{ qrExpanded() ? 'Ẩn mã QR' : 'Mã QR chuyển khoản' }}
            </button>
            @if (qrExpanded()) {
              <img [src]="profile()!.qrCodeUrl" alt="Mã QR chuyển khoản" class="qr-image" />
            }
          }
        }
        <button type="button" class="t-btn ghost" (click)="close.emit()">Đóng</button>
      </div>
    </div>
  `,
  styles: [`
    .overlay {
      position: fixed;
      inset: 0;
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: var(--overlay);
    }
    .profile-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      width: 100%;
      max-width: 346px;
      max-height: calc(100dvh - 32px);
      overflow-y: auto;
      padding: 18px;
      background: var(--card);
      color: var(--ink);
      border-top: 4px solid var(--gold);
      border-radius: 22px;
    }
    .profile-card > * { flex-shrink: 0; }
    .profile-card > .t-btn { width: 100%; }
    @media (min-width: 768px) {
      .profile-card { max-width: 304px; }
    }

    .state { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 32px 0; color: var(--muted); }
    .loading-spinner {
      width: 36px;
      height: 36px;
      border: 3px solid var(--line);
      border-top-color: var(--red);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    .avatar {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 64px;
      height: 64px;
      overflow: hidden;
      border-radius: 50%;
      color: var(--card);
      font-size: 22px;
      font-weight: 700;
    }
    .avatar img { width: 100%; height: 100%; object-fit: cover; }
    .player-name { max-width: 100%; font-size: 22px; text-align: center; overflow-wrap: anywhere; }
    .rank-badge { padding: 0 10px; border: 1px solid currentColor; border-radius: 10px; font-size: 11px; font-weight: 700; }
    .rank-iron { color: #6b6b6b; }
    .rank-bronze { color: #8c5320; }
    .rank-silver { color: #5f6b73; }
    .rank-gold { color: #8a6d00; }
    .rank-diamond { color: #1f6f8b; }

    .donut { position: relative; width: 128px; height: 128px; }
    .donut svg { width: 100%; height: 100%; transform: rotate(-90deg); }
    .donut circle { fill: none; stroke-width: 4; }
    .donut .track { stroke: var(--line); }
    .donut .arc { stroke: var(--red); }
    .donut-text { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
    .donut-value { color: var(--red); font-size: 34px; line-height: 1; }
    .donut-label { font-size: 11px; color: var(--muted); }

    .stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; width: 100%; }
    .stat { display: flex; flex-direction: column; align-items: center; padding: 8px 4px; background: var(--paper); border-radius: var(--radius-input); }
    .stat-value { font-size: 24px; line-height: 1.2; white-space: nowrap; }
    .stat.negative .stat-value { color: var(--red); }
    .stat-label { font-size: 11px; color: var(--muted); }

    .qr-image { width: 100%; max-width: 220px; background: #fff; padding: 8px; border: 1px solid var(--line); border-radius: var(--radius-input); }
  `],
})
export class PlayerProfilePopupComponent implements OnInit {
  @Input() playerId!: number;
  @Output() close = new EventEmitter<void>();

  private http = inject(HttpClient);
  readonly avatarColor = avatarColor;
  readonly initials = initials;

  profile = signal<PlayerProfile | null>(null);
  loading = signal(true);
  error = signal(false);
  qrExpanded = signal(false);

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.error.set(false);

    this.http.get<PlayerProfile>(`${environment.apiUrl}/user/profile/${this.playerId}`).subscribe({
      next: (data) => {
        this.profile.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  getRank(winCount: number): string {
    if (winCount >= 151) return 'diamond';
    if (winCount >= 61) return 'gold';
    if (winCount >= 26) return 'silver';
    if (winCount >= 11) return 'bronze';
    return 'iron';
  }

  getRankName(winCount: number): string {
    if (winCount >= 151) return 'Kim Cương';
    if (winCount >= 61) return 'Vàng';
    if (winCount >= 26) return 'Bạc';
    if (winCount >= 11) return 'Đồng';
    return 'Sắt';
  }

  /** Short form for the stat tile: +45k, -12,5k, +1,2tr. */
  formatRevenue(amount: number): string {
    const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
    const abs = Math.abs(amount);
    const short = (value: number, unit: string) =>
      sign + value.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + unit;
    if (abs >= 1_000_000) return short(abs / 1_000_000, 'tr');
    if (abs >= 1_000) return short(abs / 1_000, 'k');
    return short(abs, 'đ');
  }

  toggleQr(): void {
    this.qrExpanded.update(v => !v);
  }
}
