import { Component, HostListener, input, output, signal, computed, inject } from '@angular/core';
import { SettlementPayment } from '@loto/shared';
import { ReportService } from '../../../../core/services/report.service';
import { AuthService } from '../../../../core/services/auth.service';
import { CounterpartLine, netByCounterpart, settle } from './settlement';

interface LedgerLine extends CounterpartLine {
  qrCodeUrl: string | null;
  /** Confirmed transfers: positive when I paid them, negative when they paid me */
  paid: number;
  /** A transfer still waiting for the receiver: mine to them, or theirs to me */
  sent: SettlementPayment | null;
  received: SettlementPayment | null;
}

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
          @if (activeTab() === 'room') {
            <button type="button" class="t-btn gold summary-btn" (click)="summary.emit()">Tổng kết buổi chơi</button>
          }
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
                  <span class="hero-label">{{ heroLabel(report.gamesPlayed, outstanding()) }}</span>
                  <span class="hero-value t-num">{{ signed(outstanding()) }}</span>
                  <span class="hero-sub">Thắng {{ report.totalWins }} · Thua {{ report.totalLosses }}</span>
                </div>
              </div>

              <div class="main">
                @if (actionError()) {
                  <p class="note warn" role="alert">{{ actionError() }}</p>
                }
                @for (line of myLines(); track line.userId) {
                  <div class="person t-card">
                    <div class="row">
                      @if (line.avatarUrl) {
                        <img [src]="line.avatarUrl" alt="" class="av" />
                      } @else {
                        <span class="av" [style.background]="color(line.userId)">{{ initial(line.displayName) }}</span>
                      }
                      <div class="who">
                        <span class="name">{{ line.displayName }}</span>
                        @if (line.sent) {
                          <span class="sub">Đã báo chuyển {{ money(line.sent.amount) }} · chờ xác nhận</span>
                        } @else if (line.received) {
                          <span class="sub">Báo đã chuyển cho bạn {{ money(line.received.amount) }}</span>
                        } @else if (line.net === 0 && line.paid !== 0) {
                          <span class="sub">{{ line.paid > 0 ? 'Bạn đã trả đủ' : 'Bạn đã nhận đủ' }}</span>
                        } @else {
                          <span class="sub">Bạn nợ {{ money(line.iOwe) }} · được ăn {{ money(line.owedToMe) }}</span>
                        }
                      </div>
                      <span class="amount t-num" [class.plus]="line.net > 0" [class.minus]="line.net < 0">{{ line.net === 0 ? 'Xong ✓' : signed(line.net) }}</span>
                    </div>
                    @if (line.received) {
                      <div class="acts">
                        <button type="button" class="act green" [disabled]="busy()" (click)="answer(line.received, 'confirm')">✓ Đã nhận</button>
                        <button type="button" class="act plain" [disabled]="busy()" (click)="answer(line.received, 'reject')">Chưa thấy</button>
                      </div>
                    }
                    @if (line.sent) {
                      <div class="acts">
                        @if (line.qrCodeUrl) {
                          <button type="button" class="act outline" (click)="qrLineId.set(line.userId)">Xem lại QR</button>
                        }
                        <button type="button" class="act plain" [disabled]="busy()" (click)="answer(line.sent, 'cancel')">Hoàn tác</button>
                      </div>
                    } @else if (line.net < 0) {
                      @if (line.qrCodeUrl) {
                        <div class="acts">
                          <button type="button" class="act gold" (click)="qrLineId.set(line.userId)">▦ QR chuyển cho {{ line.displayName }}</button>
                        </div>
                      } @else {
                        <p class="noqr">{{ line.displayName }} chưa tải mã QR</p>
                        <div class="acts">
                          <button type="button" class="act outline" [disabled]="nudged().has(line.userId)" (click)="remind(line)">
                            {{ nudged().has(line.userId) ? 'Đã nhắc ✓' : 'Nhắc trong chat' }}
                          </button>
                          <button type="button" class="act plain" [disabled]="busy()" (click)="markSent(line)">Tôi đã trả</button>
                        </div>
                      }
                    }
                  </div>
                } @empty {
                  <div class="state"><p>Chưa có dữ liệu thống kê. Hãy chơi một vài ván!</p></div>
                }
                @if (myLines().length > 0) {
                  <p class="note">Dòng đỏ: bạn đưa họ. Dòng xanh: họ đưa bạn.</p>
                  <p class="note">Khoản được trừ khi người nhận bấm "Đã nhận".</p>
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
                    <p class="note">Đã trừ các khoản người nhận xác nhận.</p>
                  }
                </section>
              } @else {
                <div class="state"><p>Chưa có dữ liệu thống kê. Hãy chơi một vài ván!</p></div>
              }
            }
          }
        </div>
      </div>

      @if (qrLine(); as line) {
        <div class="qr-back" (click)="closeQr($event)">
          <div class="qr-sheet" role="dialog" aria-modal="true" aria-label="Mã QR chuyển tiền">
            <h3>Chuyển cho {{ line.displayName }}</h3>
            <span class="qr-amount t-num">{{ money(qrAmount(line)) }}</span>
            <img [src]="line.qrCodeUrl" alt="Mã QR của {{ line.displayName }}" class="qr-img" />
            <p class="note">Lưu ảnh rồi mở app ngân hàng, chọn quét QR từ thư viện ảnh.<br />Nhớ nhập số tiền {{ money(qrAmount(line)) }}.</p>
            <div class="acts">
              <button type="button" class="act gold" (click)="saveQr(line)">Lưu ảnh QR</button>
              <button type="button" class="act outline" (click)="copyAmount(line)">{{ copied() ? 'Đã chép ✓' : 'Chép số tiền' }}</button>
            </div>
            @if (!line.sent) {
              <button type="button" class="act red wide" [disabled]="busy()" (click)="markSent(line)">Tôi đã chuyển</button>
            }
            <button type="button" class="act plain wide" (click)="qrLineId.set(null)">Đóng</button>
          </div>
        </div>
      }
     </div>
    </div>
  `,
  styles: [`
    .page {
      position: fixed; inset: 0; z-index: 1000;
      display: flex; flex-direction: column;
      background: var(--paper); color: var(--ink);
    }
    .popup { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .person { flex-shrink: 0; display: flex; flex-direction: column; }
    .acts { display: flex; gap: 8px; padding: 0 12px 10px; }
    .act { flex: 1; min-height: 44px; border-radius: 22px; font-weight: 700; font-size: 13px; padding: 0 10px; }
    .act:disabled { opacity: 0.55; }
    .act.gold { background: var(--gold); color: var(--ink); }
    .act.red { background: var(--red); color: var(--gold); }
    .act.green { background: var(--green); color: var(--card); }
    .act.outline { background: var(--card); color: var(--red); border: 2px solid var(--red); }
    .act.plain { color: var(--muted); }
    .act.wide { flex: none; width: 100%; }
    .noqr { margin: 0 12px 8px; padding: 8px; border-radius: 10px; background: var(--paper); color: var(--muted); font-size: 12px; text-align: center; }
    .qr-back { position: absolute; inset: 0; z-index: 2; display: flex; flex-direction: column; justify-content: flex-end; background: var(--overlay); }
    .qr-sheet {
      display: flex; flex-direction: column; align-items: center; gap: 8px; max-height: 100%; overflow-y: auto;
      padding: 14px 16px calc(12px + env(safe-area-inset-bottom)); background: var(--card);
      border-top: 4px solid var(--gold); border-radius: 22px 22px 0 0;
    }
    .qr-sheet .acts { width: 100%; padding: 0; }
    .qr-amount { font-size: 36px; line-height: 1.1; color: var(--red); }
    .qr-img { width: min(240px, 70vw); max-height: 34vh; object-fit: contain; border: 1px solid var(--line); border-radius: 10px; background: #fff; }
    .ico-x { display: none; }
    .page-header { flex-shrink: 0; min-height: 64px; }
    .summary-btn { grid-column: 1 / -1; flex-shrink: 0; }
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
    .name { font-weight: 700; font-size: 14px; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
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
      .qr-back { justify-content: center; align-items: center; padding: 16px; }
      .qr-sheet { width: min(360px, 100%); border-radius: 22px; }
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
  roomCode = input.required<string>();
  close = output<void>();
  nudge = output<string>();
  /** A transfer was answered here, so its alert is out of date */
  answered = output<number>();
  summary = output<void>();

  qrLineId = signal<number | null>(null);
  busy = signal(false);
  copied = signal(false);
  actionError = signal('');
  nudged = signal(new Set<number>());

  onBackdrop(event: Event): void {
    if (event.target === event.currentTarget) this.close.emit();
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.qrLineId() !== null) this.qrLineId.set(null);
    else this.close.emit();
  }

  closeQr(event: Event): void {
    if (event.target === event.currentTarget) this.qrLineId.set(null);
  }

  qrAmount(line: LedgerLine): number {
    return line.sent?.amount ?? Math.abs(line.net);
  }

  markSent(line: LedgerLine): void {
    this.act(this.reportService.reportPayment(this.roomCode(), line.userId));
  }

  answer(payment: SettlementPayment, answer: 'confirm' | 'reject' | 'cancel'): void {
    this.answered.emit(payment.id);
    this.act(this.reportService.answerPayment(this.roomCode(), payment.id, answer));
  }

  private act(request: ReturnType<typeof this.reportService.reportPayment>): void {
    this.busy.set(true);
    this.actionError.set('');
    const done = () => {
      this.busy.set(false);
      this.qrLineId.set(null);
      this.reportService.refresh(this.roomCode());
    };
    request.subscribe({
      next: done,
      error: (err) => {
        this.actionError.set(err.error?.message || 'Chưa làm được, bạn thử lại nhé');
        done();
      },
    });
  }

  remind(line: LedgerLine): void {
    this.nudge.emit(`${line.displayName} ơi, tải mã QR lên (Hồ sơ) để mình chuyển ${this.money(line.net)} nhé!`);
    this.nudged.update((set) => new Set(set).add(line.userId));
  }

  /** On a phone the share sheet offers "save image"; elsewhere the file is downloaded. */
  async saveQr(line: LedgerLine): Promise<void> {
    try {
      const blob = await (await fetch(line.qrCodeUrl!)).blob();
      const file = new File([blob], `qr-${line.displayName}.${blob.type.split('/')[1] || 'png'}`, { type: blob.type });
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') window.open(line.qrCodeUrl!, '_blank');
    }
  }

  copyAmount(line: LedgerLine): void {
    navigator.clipboard?.writeText(String(this.qrAmount(line))).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }

  reportService = inject(ReportService);
  private authService = inject(AuthService);
  activeTab = signal<TabType>('personal');

  myId = computed(() => this.authService.user()?.id ?? this.reportService.personalReport()?.userId ?? null);

  myLines = computed<LedgerLine[]>(() => {
    const report = this.reportService.personalReport();
    if (!report) return [];
    const me = report.userId;
    return netByCounterpart(report.owedToMe, report.iOwe).map((line) => {
      const mine = report.payments.filter((p) => p.toUserId === line.userId && p.fromUserId === me);
      const theirs = report.payments.filter((p) => p.fromUserId === line.userId && p.toUserId === me);
      const confirmed = (list: SettlementPayment[]) =>
        list.filter((p) => p.status === 'confirmed').reduce((total, p) => total + p.amount, 0);
      return {
        ...line,
        net: line.net + confirmed(mine) - confirmed(theirs),
        paid: confirmed(mine) - confirmed(theirs),
        qrCodeUrl: report.iOwe.find((d) => d.userId === line.userId)?.qrCodeUrl ?? null,
        sent: mine.find((p) => p.status === 'pending') ?? null,
        received: theirs.find((p) => p.status === 'pending') ?? null,
      };
    });
  });

  outstanding = computed(() => this.myLines().reduce((total, line) => total + line.net, 0));

  qrLine = computed(() => this.myLines().find((l) => l.userId === this.qrLineId() && l.qrCodeUrl) ?? null);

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
