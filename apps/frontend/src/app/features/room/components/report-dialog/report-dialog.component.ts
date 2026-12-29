import { Component, HostListener, output, signal, computed, inject } from '@angular/core';
import { ReportService } from '../../../../core/services/report.service';
import { AuthService } from '../../../../core/services/auth.service';
import { netByCounterpart, settle } from './settlement';

type TabType = 'personal' | 'room';

const AVATAR_COLORS = ['#6a4c93', '#1f5d3a', '#1f4e79', '#c75a12', '#9e1b16'];

@Component({
  selector: 'app-report-dialog',
  standalone: true,
  template: `
    <div class="page" (click)="onBackdrop($event)">
     <div class="popup" role="dialog" aria-modal="true" aria-label="Tất toán">
      <header class="t-header page-header">
        <button type="button" class="back-btn" (click)="close.emit()" aria-label="Đóng">
          <svg class="ico-back" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          <svg class="ico-x" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <h2 class="t-title">Tất toán</h2>
        @if (reportService.roomReport(); as room) {
          <div class="room-meta">
            <span class="room-name">{{ room.roomName }} · {{ room.totalGames }} ván</span>
            <span class="room-price">{{ money(room.pricePerSheet) }}/tờ</span>
          </div>
        }
      </header>

      <div class="page-body">
        <div class="layout" [class.group]="activeTab() === 'room'">
          <div class="tabs" role="tablist">
            <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'personal'" [attr.aria-selected]="activeTab() === 'personal'" (click)="activeTab.set('personal')">Của tôi</button>
            <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'room'" [attr.aria-selected]="activeTab() === 'room'" (click)="activeTab.set('room')">Cả nhóm</button>
          </div>

          @if (reportService.loading()) {
            <div class="state">
              <div class="spinner"></div>
              <p>Đang tải báo cáo...</p>
            </div>
          } @else if (reportService.error()) {
            <div class="state error">
              <p>{{ reportService.error() }}</p>
            </div>
          } @else if (activeTab() === 'personal') {
            @if (reportService.personalReport(); as report) {
              <div class="side">
                <div class="hero">
                  <span class="hero-label">{{ heroLabel(report.gamesPlayed, report.totalProfit) }}</span>
                  <span class="hero-value t-num">{{ signed(report.totalProfit) }}</span>
                  <span class="hero-sub">Thắng {{ report.totalWins }} · Thua {{ report.totalLosses }}</span>
                </div>
              </div>

              <div class="main">
                @for (line of myLines(); track line.userId) {
                  <div class="row t-card">
                    @if (line.avatarUrl) {
                      <img [src]="line.avatarUrl" alt="" class="av" />
                    } @else {
                      <span class="av" [style.background]="color(line.userId)">{{ initial(line.displayName) }}</span>
                    }
                    <div class="who">
                      <span class="name">{{ line.displayName }}</span>
                      <span class="sub">Ăn {{ money(line.owedToMe) }} ({{ line.owedToMeCount }} tờ) · nợ {{ money(line.iOwe) }} ({{ line.iOweCount }} ván)</span>
                    </div>
                    <span class="amount t-num" [class.plus]="line.net > 0" [class.minus]="line.net < 0">{{ signed(line.net) }}</span>
                  </div>
                } @empty {
                  <div class="state"><p>Chưa có dữ liệu thống kê. Hãy chơi một vài ván!</p></div>
                }
                @if (myLines().length > 0) {
                  <p class="note">Dòng xanh: họ đưa bạn. Dòng đỏ: bạn đưa họ.</p>
                  <p class="note">Tính trên mọi ván đã xong, chưa trừ khoản đã đánh dấu trả trong chat.</p>
                }
              </div>
            }
          } @else {
            @if (reportService.roomReport(); as report) {
              @if (report.players.length > 0) {
                <section class="people">
                  <h3>Mỗi người một dòng</h3>
                  @for (player of report.players; track player.userId) {
                    <div class="row">
                      @if (player.avatarUrl) {
                        <img [src]="player.avatarUrl" alt="" class="av" />
                      } @else {
                        <span class="av" [style.background]="color(player.userId)">{{ initial(player.displayName) }}</span>
                      }
                      <div class="who">
                        <span class="name">{{ nameOf(player.userId) }}</span>
                        <span class="sub">{{ role(player.totalProfit) }} · thắng {{ player.wins }}, thua {{ player.losses }} · {{ player.gamesPlayed }} ván</span>
                      </div>
                      <span class="amount t-num" [class.plus]="player.totalProfit > 0" [class.minus]="player.totalProfit < 0">{{ signed(player.totalProfit) }}</span>
                    </div>
                  }
                </section>

                <section class="transfers">
                  @if (!settlement().balanced) {
                    <p class="note warn">Số dư cả nhóm không khớp nhau nên chưa gợi ý được cách chuyển.</p>
                  } @else if (settlement().transfers.length === 0) {
                    <h3>Không ai phải chuyển</h3>
                  } @else {
                    <h3>Chuyển {{ settlement().transfers.length }} lần là xong</h3>
                    @for (t of settlement().transfers; track t.fromId + '-' + t.toId) {
                      <div class="transfer t-card" [class.mine]="t.fromId === myId() || t.toId === myId()">
                        <span class="av small" [style.background]="color(t.fromId)">{{ initial(playerName(t.fromId)) }}</span>
                        <span class="route">{{ nameOf(t.fromId) }} → <strong>{{ nameOf(t.toId) }}</strong></span>
                        <span class="amount t-num">{{ money(t.amount) }}</span>
                      </div>
                    }
                    <p class="note">Chuyển theo danh sách này thay cho mục "Của tôi", đừng trả cả hai.</p>
                    <p class="note">Tính trên mọi ván đã xong, chưa trừ khoản đã đánh dấu trả trong chat.</p>
                  }
                </section>
              } @else {
                <div class="state"><p>Chưa có dữ liệu thống kê. Hãy chơi một vài ván!</p></div>
              }
            }
          }
        </div>
      </div>
     </div>
    </div>
  `,
  styles: [`
    .page {
      position: fixed; inset: 0; z-index: 1000;
      display: flex; flex-direction: column;
      background: var(--paper); color: var(--ink);
    }
    .popup { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .ico-x { display: none; }
    .page-header { flex-shrink: 0; min-height: 64px; }
    .page-header h2 { font-size: 22px; white-space: nowrap; }
    .back-btn {
      width: 44px; height: 44px; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center; color: var(--card);
    }
    .room-meta { margin-left: auto; min-width: 0; display: flex; flex-direction: column; align-items: flex-end; font-size: 12px; }
    .room-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .room-price { opacity: 0.8; }

    .page-body { flex: 1; min-height: 0; overflow-y: auto; }
    .layout {
      display: flex; flex-direction: column; gap: 12px;
      padding: 14px 12px calc(20px + env(safe-area-inset-bottom));
      max-width: 560px; margin: 0 auto;
    }

    .tabs { display: flex; gap: 8px; }
    .tab-btn { flex: 1; min-height: 44px; border-radius: 22px; font-weight: 700; font-size: 14px; color: var(--ink); }
    .tab-btn.active { background: var(--red); color: var(--gold); }

    .hero {
      display: flex; flex-direction: column; align-items: center; text-align: center;
      padding: 14px; border-radius: var(--radius-card);
      background: var(--red-deep); color: var(--card);
    }
    .hero-label, .hero-sub { font-size: 13px; }
    .hero-value { font-size: 44px; line-height: 1.15; color: var(--gold); }

    .main, .people, .transfers { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
    h3 { font-size: 15px; font-weight: 700; }

    .row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; }
    .av {
      width: 40px; height: 40px; flex-shrink: 0; border-radius: 50%; object-fit: cover;
      display: flex; align-items: center; justify-content: center;
      color: #fff; font-weight: 700; font-size: 13px;
    }
    .av.small { width: 30px; height: 30px; font-size: 11px; }
    .who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .name { font-weight: 700; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sub { font-size: 11px; color: var(--muted); }
    .amount { font-size: 21px; white-space: nowrap; }
    .plus { color: var(--green); }
    .minus { color: var(--red); }

    .transfer { display: flex; align-items: center; gap: 10px; padding: 10px 12px; min-height: 52px; }
    .transfer.mine { border: 2px solid var(--gold); }
    .route { flex: 1; min-width: 0; font-size: 13px; overflow-wrap: anywhere; }

    .note { font-size: 12px; color: var(--muted); text-align: center; }
    .note.warn { color: var(--red); }

    .state { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 40px 16px; color: var(--muted); text-align: center; }
    .state.error { color: var(--red); }
    .spinner {
      width: 40px; height: 40px; border-radius: 50%;
      border: 3px solid var(--line); border-top-color: var(--red);
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    @media (min-width: 768px) {
      .page { align-items: center; justify-content: center; padding: 24px; background: var(--overlay); }
      /* a fixed height, so switching tabs does not resize the popup */
      .popup {
        flex: none; width: min(900px, 100%); height: min(600px, 100%);
        overflow: hidden; border-radius: 22px; background: var(--paper); box-shadow: 0 24px 60px rgba(42, 26, 18, 0.35);
      }
      .page-header { min-height: 56px; }
      .back-btn { order: 3; }
      .ico-back { display: none; }
      .ico-x { display: block; }
      .layout {
        display: grid; align-content: start; align-items: start;
        grid-template-columns: minmax(0, 18rem) minmax(0, 26rem);
        grid-template-rows: auto auto 1fr; justify-content: center; max-width: none; column-gap: 16px; padding: 16px 24px 24px;
      }
      .tabs { grid-column: 1; }
      .side { grid-column: 1; grid-row: 2; }
      .main { grid-column: 2; grid-row: 1 / span 3; }
      .layout.group { grid-template-columns: repeat(2, minmax(0, 26rem)); column-gap: 32px; }
      .layout.group .tabs { grid-column: 1 / -1; justify-self: center; width: 18rem; }
      .state { grid-column: 1 / -1; }
      .main .state { padding-top: 16px; }
    }
  `],
})
export class ReportDialogComponent {
  close = output<void>();

  onBackdrop(event: Event): void {
    if (event.target === event.currentTarget) this.close.emit();
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.close.emit();
  }

  reportService = inject(ReportService);
  private authService = inject(AuthService);
  activeTab = signal<TabType>('personal');

  myId = computed(() => this.authService.user()?.id ?? this.reportService.personalReport()?.userId ?? null);

  myLines = computed(() => {
    const report = this.reportService.personalReport();
    return report ? netByCounterpart(report.owedToMe, report.iOwe) : [];
  });

  settlement = computed(() =>
    settle((this.reportService.roomReport()?.players ?? []).map((p) => ({ userId: p.userId, net: p.totalProfit })))
  );

  playerName(userId: number): string {
    return this.reportService.roomReport()?.players.find((p) => p.userId === userId)?.displayName ?? '?';
  }

  /** Display name, with the signed-in player shown as "Bạn" */
  nameOf(userId: number): string {
    return userId === this.myId() ? 'Bạn' : this.playerName(userId);
  }

  initial(name: string): string {
    return name.trim().charAt(0).toUpperCase() || '?';
  }

  color(userId: number): string {
    return AVATAR_COLORS[userId % AVATAR_COLORS.length];
  }

  role(net: number): string {
    return net > 0 ? 'Nhận' : net < 0 ? 'Trả' : 'Hoà';
  }

  heroLabel(games: number, net: number): string {
    const tail = net > 0 ? 'bạn được nhận' : net < 0 ? 'bạn cần trả' : 'bạn huề';
    return `Sau ${games} ván, ${tail}`;
  }

  /** Exact amount, never rounded: money is being settled from these numbers */
  money(amount: number): string {
    return Math.abs(amount).toLocaleString('vi-VN') + 'đ';
  }

  signed(amount: number): string {
    const sign = amount > 0 ? '+' : amount < 0 ? '−' : '';
    return sign + this.money(amount);
  }
}
