import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, ElementRef, ViewChild, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { iconoirTrophy, iconoirCheck, iconoirCopy, iconoirShareAndroid } from '@ng-icons/iconoir';

export interface PaymentReportItem {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  sheetCount: number;
  amount: number;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  rotationSpeed: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
}
import { PersonalReport, PlayerDebt } from '@loto/shared';
import { ReportService } from '../../../../core/services/report.service';
import { NoticeService } from '../../../../core/services/notice.service';

@Component({
  selector: 'app-winner-overlay',
  standalone: true,
  imports: [CommonModule, NgIcon],
  viewProviders: [provideIcons({ iconoirTrophy, iconoirCheck, iconoirCopy, iconoirShareAndroid })],
  template: `
    <div class="overlay" (click)="dismissed.emit()">
      <!-- Confetti canvas behind the content -->
      <canvas #confettiCanvas class="confetti-canvas"></canvas>

      <div class="popup" role="dialog" aria-modal="true" aria-label="Kết quả ván" [class.wide]="isWinner && paymentReport.length > 0" (click)="$event.stopPropagation()">

      @if (isWinner) {
        <header class="t-header win-header" (click)="$event.stopPropagation()">
          <button type="button" class="back-btn" (click)="dismissed.emit()" aria-label="Đóng">
          <svg class="ico-back" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          <svg class="ico-x" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          <span class="t-title header-title">Kết quả ván</span>
        </header>
      } @else {
        <header class="hero" (click)="$event.stopPropagation()">
          <div class="hero-kinh">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5.5" r="4.2" /><circle cx="18.2" cy="10" r="4.2" /><circle cx="15.8" cy="17.3" r="4.2" /><circle cx="8.2" cy="17.3" r="4.2" /><circle cx="5.8" cy="10" r="4.2" /><circle cx="12" cy="12" r="3" fill="var(--red)" /></svg>
            <h2 class="t-title">KINH!</h2>
            <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5.5" r="4.2" /><circle cx="18.2" cy="10" r="4.2" /><circle cx="15.8" cy="17.3" r="4.2" /><circle cx="8.2" cy="17.3" r="4.2" /><circle cx="5.8" cy="10" r="4.2" /><circle cx="12" cy="12" r="3" fill="var(--red)" /></svg>
          </div>
          <div class="hero-winner">
            <span class="winner-avatar">
              @if (winner.avatarUrl) {
                <img [src]="winner.avatarUrl" alt="" />
              } @else {
                {{ winner.displayName?.charAt(0) || '?' }}
              }
            </span>
            <span class="hero-text">{{ winner.displayName }} thắng{{ winner.winType ? ' · ' + getWinTypeLabel(winner.winType) : '' }}</span>
          </div>
        </header>
      }

      <div class="body" [class.split]="isWinner && paymentReport.length > 0">
        @if (isWinner) {
          <div class="summary" (click)="$event.stopPropagation()">
            <img src="/stickers/tet/kinh.svg" alt="" class="sticker" />
            <h2 class="t-title win-title">Bạn thắng ván này!</h2>
            @if (winner.winType) {
              <span class="win-type">{{ getWinTypeLabel(winner.winType) }}</span>
            }
            @if (paymentReport.length > 0) {
              <span class="win-total t-num">+{{ totalWinAmount.toLocaleString('vi-VN') }}đ</span>
            }
          </div>

          @if (paymentReport.length > 0) {
            <div class="payments" (click)="$event.stopPropagation()">
              <div class="report-header">
                <h4>Tiền ván này</h4>
                <div class="report-actions">
                  <button type="button" class="copy-btn" (click)="copyReport($event)" [disabled]="copySuccess() || copyQrSuccess()">
                    @if (copySuccess()) {
                      <ng-icon name="iconoirCheck"></ng-icon> Đã copy
                    } @else {
                      <ng-icon name="iconoirCopy"></ng-icon> Copy
                    }
                  </button>
                  @if (winner.qrCodeUrl) {
                    <button type="button" class="copy-btn" (click)="copyReportWithQR($event)" [disabled]="copySuccess() || copyQrSuccess() || copyingQr()">
                      @if (copyQrSuccess()) {
                        <ng-icon name="iconoirCheck"></ng-icon> Đã copy
                      } @else if (copyingQr()) {
                        <span class="loading-dot"></span> Đang tạo...
                      } @else {
                        <ng-icon name="iconoirShareAndroid"></ng-icon> Ảnh QR
                      }
                    </button>
                  }
                </div>
              </div>
              @for (item of paymentReport; track item.userId) {
                <div class="report-row t-card">
                  @if (item.avatarUrl) {
                    <img [src]="item.avatarUrl" alt="" class="report-avatar" />
                  } @else {
                    <span class="report-avatar">{{ item.displayName?.charAt(0) || '?' }}</span>
                  }
                  <div class="report-player">
                    <span class="report-name">{{ item.displayName }}</span>
                    <span class="report-sheets">{{ item.sheetCount }} tờ</span>
                  </div>
                  <span class="report-amount t-num">{{ item.amount.toLocaleString('vi-VN') }}đ
                    <small class="payer-state">{{ payerState(item.userId) }}</small>
                  </span>
                </div>
              }
            </div>
          }
        } @else if ((paymentAmount !== null && paymentAmount > 0) || winner.qrCodeUrl) {
          <div class="pay-card t-card" (click)="$event.stopPropagation()">
            @if (paymentAmount !== null && paymentAmount > 0) {
              <span class="pay-label">Bạn cần trả cho {{ winner.displayName }}</span>
              <span class="pay-amount t-num">{{ paymentAmount.toLocaleString('vi-VN') }}đ</span>
            }
            @if (winner.qrCodeUrl) {
              <span class="pay-label">Chuyển khoản cho người thắng</span>
              <img [src]="winner.qrCodeUrl" alt="Mã QR của người thắng" class="qr-code" />
              <button type="button" class="t-btn outline" (click)="saveQr($event)">Lưu mã QR</button>
            }
            @if (settle(); as s) {
              @if (s.waiting) {
                <span class="pay-label">Đã báo chuyển {{ s.waiting.toLocaleString('vi-VN') }}đ, chờ {{ winner.displayName }} xác nhận</span>
              } @else if (s.owed > 0) {
                @if (s.owed !== paymentAmount) {
                  <span class="pay-label">Tính cả các ván trước, bạn đang nợ {{ s.owed.toLocaleString('vi-VN') }}đ</span>
                }
                <button type="button" class="t-btn" [disabled]="sending()" (click)="sentIt()">Tôi đã chuyển {{ s.owed.toLocaleString('vi-VN') }}đ</button>
              }
            }
            @if (settleError()) {
              <span class="pay-label settle-error">{{ settleError() }}</span>
            }
          </div>
        }

        <div class="actions" (click)="$event.stopPropagation()">
          @if (isWinner && paymentReport.length > 0) {
            <button type="button" class="t-btn gold" (click)="giveLixi.emit()">Phát lì xì</button>
          }
          <button type="button" class="t-btn dismiss-btn" (click)="dismissed.emit()">
            {{ isWinner && paymentReport.length > 0 ? 'Để cuối buổi tất toán' : 'Đã hiểu' }}
          </button>
        </div>
      </div>

      </div>

      <!-- Image Preview Modal -->
      @if (generatedImageUrl()) {
        <div class="image-modal" (click)="closeImageModal($event)">
          <div class="image-modal-content" (click)="$event.stopPropagation()">
            <div class="image-modal-header">
              <span>Nhấn giữ ảnh để copy/lưu</span>
              <button type="button" class="close-modal-btn" (click)="closeImageModal($event)" aria-label="Đóng ảnh">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            <img [src]="generatedImageUrl()" alt="Kết quả Lô Tô" class="generated-image" />
            <button type="button" class="t-btn download-btn" (click)="downloadGeneratedImage($event)">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14" /></svg>
              Tải xuống
            </button>
            <p class="image-hint">PC: Click phải → Copy image<br/>Mobile: Nhấn giữ → Chia sẻ</p>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .payer-state { display: block; font-family: var(--font-body); font-size: 11px; font-weight: 400; color: var(--muted); text-align: right; }
    .settle-error { color: var(--red); }
    .overlay {
      position: fixed; inset: 0; z-index: 1000;
      display: flex; flex-direction: column;
      overflow-y: auto; overflow-x: hidden;
      background: var(--paper); color: var(--ink);
      animation: fadeIn 0.3s ease-out;
    }
    @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
    .confetti-canvas { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2; }

    .popup { flex: 1 0 auto; display: flex; flex-direction: column; }
    .ico-x { display: none; }
    .win-header { flex-shrink: 0; min-height: 64px; }
    .header-title { font-size: 20px; }
    .back-btn { width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; color: var(--card); }

    .hero {
      flex-shrink: 0; display: flex; flex-direction: column; align-items: center; gap: 8px;
      padding: 20px 16px; background: var(--red); color: var(--card); text-align: center;
    }
    .hero-kinh { display: flex; align-items: center; gap: 10px; color: var(--gold); }
    .hero-kinh h2 { font-size: 40px; line-height: 1.15; }
    .hero-winner { display: flex; align-items: center; justify-content: center; gap: 10px; max-width: 100%; }
    .hero-text { font-weight: 700; font-size: 16px; min-width: 0; overflow-wrap: anywhere; }
    .winner-avatar {
      width: 40px; height: 40px; flex-shrink: 0; border-radius: 50%; overflow: hidden;
      display: flex; align-items: center; justify-content: center;
      background: var(--card); color: var(--red); border: 2px solid var(--gold); font-weight: 700;
    }
    .winner-avatar img { width: 100%; height: 100%; object-fit: cover; }

    .body {
      flex: 1 0 auto; display: flex; flex-direction: column; align-items: stretch; gap: 14px;
      width: 100%; max-width: 440px; margin: 0 auto;
      padding: 14px 12px calc(14px + env(safe-area-inset-bottom));
    }
    .summary { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 2px; }
    .sticker { width: 140px; height: 140px; object-fit: contain; }
    .win-title { font-size: 28px; color: var(--red); line-height: 1.25; }
    .win-type { font-size: 13px; color: var(--muted); }
    .win-total { font-size: 46px; line-height: 1.15; color: var(--green); }

    .payments { display: flex; flex-direction: column; gap: 8px; }
    .report-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
    .report-header h4 { font-size: 15px; }
    .report-actions { display: flex; gap: 8px; }
    .copy-btn {
      display: flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px;
      border-radius: 22px; border: 2px solid var(--red); background: var(--card); color: var(--red);
      font-size: 13px; white-space: nowrap;
    }
    .loading-dot {
      width: 12px; height: 12px; border-radius: 50%;
      border: 2px solid var(--line); border-top-color: var(--red);
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .report-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; }
    .report-avatar {
      width: 38px; height: 38px; flex-shrink: 0; border-radius: 50%; object-fit: cover;
      display: flex; align-items: center; justify-content: center;
      background: var(--red); color: #fff; font-size: 13px; font-weight: 700;
    }
    .report-player { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .report-name { font-weight: 700; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .report-sheets { font-size: 12px; color: var(--muted); }
    .report-amount { font-size: 20px; white-space: nowrap; }

    .pay-card { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 16px; text-align: center; }
    .pay-label { font-size: 14px; color: var(--muted); }
    .pay-amount { font-size: 42px; line-height: 1.1; color: var(--red); }
    .qr-code { width: 100%; max-width: 240px; border-radius: 10px; border: 1px solid var(--line); background: #fff; }

    .actions { margin-top: auto; padding-top: 4px; display: flex; flex-direction: column; gap: 8px; }
    .dismiss-btn { width: 100%; }

    /* Image Preview Modal */
    .image-modal {
      position: fixed; inset: 0; z-index: 2000; padding: 16px;
      display: flex; align-items: center; justify-content: center;
      background: var(--overlay);
    }
    .image-modal-content {
      width: 100%; max-width: 400px; max-height: 92dvh; overflow-y: auto;
      display: flex; flex-direction: column; gap: 10px; padding: 14px;
      background: var(--card); border-top: 4px solid var(--gold); border-radius: 22px;
    }
    .image-modal-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; color: var(--muted); }
    .close-modal-btn { width: 44px; height: 44px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: var(--paper); }
    .generated-image { width: 100%; border-radius: 8px; display: block; }
    .download-btn { flex-shrink: 0; }
    .image-hint { font-size: 12px; color: var(--muted); text-align: center; line-height: 1.5; }

    @media (min-width: 768px) {
      .overlay { align-items: center; justify-content: center; padding: 24px; background: var(--overlay); overflow: hidden; }
      .popup {
        flex: 0 1 auto; width: min(480px, 100%); max-height: 100%; overflow-y: auto;
        border-radius: 22px; background: var(--paper); box-shadow: 0 24px 60px rgba(42, 26, 18, 0.35);
      }
      .popup.wide { width: min(800px, 100%); }
      .win-header { min-height: 56px; }
      .back-btn { order: 3; margin-left: auto; }
      .ico-back { display: none; }
      .ico-x { display: block; }
      .hero { padding: 28px 16px; }
      .body { padding-top: 24px; }
      .actions { margin-top: 8px; }
      .body.split {
        display: grid; max-width: 800px; column-gap: 32px; align-content: start; align-items: start;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
        grid-template-rows: auto 1fr;
      }
      .split .summary { grid-column: 1; grid-row: 1; }
      .split .actions { grid-column: 1; grid-row: 2; }
      .split .payments { grid-column: 2; grid-row: 1 / span 2; }
    }
    @media (max-width: 767px) { .hero { padding-top: calc(20px + env(safe-area-inset-top, 0px)); } }
    @media (max-height: 700px) {
      .sticker { width: 96px; height: 96px; }
      .win-title { font-size: 22px; }
      .win-total { font-size: 36px; }
      .hero { padding: 12px 16px; }
      .hero-kinh h2 { font-size: 32px; }
      .qr-code { max-width: 190px; }
    }
  `],
})
export class WinnerOverlayComponent implements OnInit, OnDestroy {
  private notices = inject(NoticeService);
  @ViewChild('confettiCanvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input() winner: {
    displayName: string;
    avatarUrl: string | null;
    qrCodeUrl: string | null;
    winType?: string;
  } = { displayName: '', avatarUrl: null, qrCodeUrl: null };

  @Input() paymentAmount: number | null = null;
  @Input() isWinner = false;
  @Input() winnerId = 0;
  @Input() roomCode = '';
  @Input() myId = 0;

  private reportService = inject(ReportService);
  sending = signal(false);
  settleError = signal('');

  /** What I still owe the winner across this room, and whether I already said I sent it. */
  settle(): { owed: number; waiting: number } | null {
    const report = this.reportService.personalReport();
    if (!report || this.isWinner) return null;
    const pending = report.payments.find((p) => p.status === 'pending' && p.fromUserId === this.myId && p.toUserId === this.winnerId);
    return { owed: this.netBetween(report, this.winnerId), waiting: pending?.amount ?? 0 };
  }

  /** For the winner: where each loser stands. */
  payerState(userId: number): string {
    const report = this.reportService.personalReport();
    if (!report) return '';
    if (report.payments.some((p) => p.status === 'pending' && p.fromUserId === userId)) return 'Báo đã chuyển';
    if (-this.netBetween(report, userId) > 0) return 'Chưa trả';
    return report.payments.some((p) => p.status === 'confirmed' && p.fromUserId === userId) ? 'Đã nhận' : 'Đã cấn trừ';
  }

  /** Positive: I owe them. Negative: they owe me. Confirmed transfers are already taken off. */
  private netBetween(report: PersonalReport, other: number): number {
    const sum = (debts: PlayerDebt[]) => debts.filter((d) => d.userId === other).reduce((total, d) => total + d.amount, 0);
    let net = sum(report.iOwe) - sum(report.owedToMe);
    for (const p of report.payments) {
      if (p.status !== 'confirmed') continue;
      if (p.fromUserId === this.myId && p.toUserId === other) net -= p.amount;
      if (p.fromUserId === other && p.toUserId === this.myId) net += p.amount;
    }
    return net;
  }

  sentIt() {
    this.sending.set(true);
    this.settleError.set('');
    this.reportService.reportPayment(this.roomCode, this.winnerId).subscribe({
      next: () => {
        this.sending.set(false);
        this.reportService.refresh(this.roomCode);
      },
      error: (err) => {
        this.sending.set(false);
        this.settleError.set(err.error?.message || 'Chưa gửi được, thử lại nhé');
      },
    });
  }

  async saveQr(event: Event) {
    event.stopPropagation();
    const url = this.winner.qrCodeUrl;
    if (!url) return;
    try {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], 'ma-qr.' + (blob.type.split('/')[1]?.split('+')[0] || 'png'), { type: blob.type });
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') this.settleError.set('Chưa lưu được ảnh, hãy giữ vào mã QR để lưu');
    }
  }
  @Input() paymentReport: PaymentReportItem[] = [];
  @Input() totalWinAmount = 0;

  @Output() dismissed = new EventEmitter<void>();
  @Output() giveLixi = new EventEmitter<void>();

  copySuccess = signal(false);
  copyQrSuccess = signal(false);
  copyingQr = signal(false);
  generatedImageUrl = signal<string | null>(null);

  private particles: ConfettiParticle[] = [];
  private animFrameId = 0;
  private ctx: CanvasRenderingContext2D | null = null;

  private readonly confettiColors = [
    '#f2b705', '#9e1b16', '#1f5d3a', '#e8590c',
    '#d6336c', '#f08c00',
  ];

  ngOnInit() {
    this.initConfetti();
  }

  ngOnDestroy() {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
    }
  }

  getWinTypeLabel(type: string): string {
    switch (type) {
      case 'horizontal': return 'Hàng ngang';
      case 'vertical': return 'Hàng dọc';
      case 'diagonal': return 'Đường chéo';
      default: return type;
    }
  }

  copyReport(event: Event) {
    event.stopPropagation();
    if (!this.paymentReport.length) return;

    const lines = ['🏆 KẾT QUẢ LÔ TÔ 🏆', ''];
    lines.push(`Người thắng: ${this.winner.displayName}`);
    if (this.winner.winType) {
      lines.push(`Kiểu thắng: ${this.getWinTypeLabel(this.winner.winType)}`);
    }
    lines.push('');
    lines.push('📋 Danh sách thanh toán:');
    lines.push('─────────────────');

    for (const item of this.paymentReport) {
      const amount = item.amount.toLocaleString('vi-VN');
      lines.push(`• ${item.displayName} — ${item.sheetCount} tờ — ${amount}đ`);
    }

    lines.push('─────────────────');
    const total = this.totalWinAmount.toLocaleString('vi-VN');
    lines.push(`💰 Tổng: ${total}đ`);

    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      this.copySuccess.set(true);
      setTimeout(() => this.copySuccess.set(false), 2000);
    });
  }

  async copyReportWithQR(event: Event) {
    event.stopPropagation();
    if (!this.paymentReport.length || !this.winner.qrCodeUrl) return;

    this.copyingQr.set(true);

    try {
      // Try to load QR image (may fail due to CORS)
      let qrImage: HTMLImageElement | null = null;
      try {
        qrImage = await this.loadImage(this.winner.qrCodeUrl);
      } catch {
        console.warn('Failed to load QR image, will render without it');
      }

      // Create canvas
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;

      // Canvas dimensions
      const padding = 24;
      const qrSize = qrImage ? 200 : 0;
      const playerRowHeight = 32;
      const totalRowHeight = 40;
      const winTypeHeight = this.winner.winType ? 20 : 0;

      // Calculate height based on actual drawing sequence
      const contentHeight =
        padding +           // top padding
        36 +                // header text
        24 +                // winner info
        winTypeHeight +     // win type (if exists)
        10 +                // gap before divider
        12 +                // divider + gap
        24 +                // payment list header
        (this.paymentReport.length * playerRowHeight) + // payment rows
        12 +                // divider after rows
        totalRowHeight +    // total row
        (qrImage ? (8 + 20 + qrSize) : 0) + // QR section: gap + text + image
        padding;            // bottom padding

      canvas.width = 360;
      canvas.height = contentHeight;

      // Background
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Border
      ctx.strokeStyle = '#f2b705';
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, canvas.width - 3, canvas.height - 3);

      let y = padding;

      // Header
      ctx.fillStyle = '#9e1b16';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KẾT QUẢ LÔ TÔ', canvas.width / 2, y + 24);
      y += 36;

      // Winner info
      ctx.fillStyle = '#2a1a12';
      ctx.font = '14px Arial, sans-serif';
      ctx.fillText(`Người thắng: ${this.winner.displayName}`, canvas.width / 2, y + 16);
      y += 24;

      if (this.winner.winType) {
        ctx.fillStyle = '#7a6656';
        ctx.font = '12px Arial, sans-serif';
        ctx.fillText(`Kiểu thắng: ${this.getWinTypeLabel(this.winner.winType)}`, canvas.width / 2, y + 12);
        y += 20;
      }

      y += 10;

      // Divider
      ctx.strokeStyle = '#e2d2b4';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padding, y);
      ctx.lineTo(canvas.width - padding, y);
      ctx.stroke();
      y += 12;

      // Payment list header
      ctx.fillStyle = '#9e1b16';
      ctx.font = 'bold 12px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Danh sách thanh toán:', padding, y + 12);
      y += 24;

      // Payment rows
      ctx.font = '13px Arial, sans-serif';
      for (const item of this.paymentReport) {
        const amount = item.amount.toLocaleString('vi-VN');

        ctx.fillStyle = '#2a1a12';
        ctx.textAlign = 'left';
        const nameText = item.displayName.length > 18
          ? item.displayName.substring(0, 16) + '...'
          : item.displayName;
        ctx.fillText(`• ${nameText}`, padding, y + 14);

        ctx.fillStyle = '#1f5d3a';
        ctx.textAlign = 'right';
        ctx.fillText(`${item.sheetCount} tờ - ${amount}đ`, canvas.width - padding, y + 14);

        y += playerRowHeight;
      }

      // Divider
      ctx.strokeStyle = '#e2d2b4';
      ctx.beginPath();
      ctx.moveTo(padding, y);
      ctx.lineTo(canvas.width - padding, y);
      ctx.stroke();
      y += 12;

      // Total
      ctx.fillStyle = '#9e1b16';
      ctx.font = 'bold 16px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Tổng:', padding, y + 20);
      ctx.textAlign = 'right';
      ctx.fillText(`${this.totalWinAmount.toLocaleString('vi-VN')}đ`, canvas.width - padding, y + 20);
      y += totalRowHeight;

      // QR Code section (only if image loaded successfully)
      if (qrImage) {
        y += 8;
        ctx.fillStyle = '#7a6656';
        ctx.font = '12px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Chuyển khoản cho người thắng:', canvas.width / 2, y + 12);
        y += 20;

        // Draw QR code centered
        const qrX = (canvas.width - qrSize) / 2;
        ctx.drawImage(qrImage, qrX, y, qrSize, qrSize);
      }

      // Convert canvas to data URL and show in modal
      const dataUrl = canvas.toDataURL('image/png');
      this.generatedImageUrl.set(dataUrl);

    } catch (error) {
      console.error('Failed to create report image:', error);
      this.notices.show({ title: 'Chưa tạo được ảnh', message: 'Không thể tạo ảnh báo cáo, bạn thử lại sau nhé.', picture: 'xui-qua' });
    } finally {
      this.copyingQr.set(false);
    }
  }

  closeImageModal(event: Event) {
    event.stopPropagation();
    this.generatedImageUrl.set(null);
  }

  downloadGeneratedImage(event: Event) {
    event.stopPropagation();
    const dataUrl = this.generatedImageUrl();
    if (!dataUrl) return;

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `loto-ket-qua-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';

      const timeoutId = setTimeout(() => {
        reject(new Error('Image load timeout'));
      }, 5000);

      img.onload = () => {
        clearTimeout(timeoutId);
        resolve(img);
      };

      img.onerror = () => {
        clearTimeout(timeoutId);
        // Retry without crossOrigin for same-origin images
        const img2 = new Image();
        img2.onload = () => resolve(img2);
        img2.onerror = () => reject(new Error('Failed to load image'));
        img2.src = url;
      };

      img.src = url;
    });
  }

  private initConfetti() {
    const canvas = this.canvasRef.nativeElement;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) return;

    // Spawn initial burst
    this.spawnBurst(150);

    // Continue spawning smaller bursts
    const burstInterval = setInterval(() => this.spawnBurst(30), 800);
    setTimeout(() => clearInterval(burstInterval), 5000);

    this.animate();
  }

  private spawnBurst(count: number) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * window.innerWidth,
        y: -20 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 6,
        vy: Math.random() * 3 + 2,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 10,
        width: Math.random() * 8 + 4,
        height: Math.random() * 6 + 2,
        color: this.confettiColors[Math.floor(Math.random() * this.confettiColors.length)],
        opacity: 1,
      });
    }
  }

  private animate() {
    if (!this.ctx) return;
    const canvas = this.canvasRef.nativeElement;
    this.ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04; // gravity
      p.vx *= 0.99; // air resistance
      p.rotation += p.rotationSpeed;

      // Fade out near bottom
      if (p.y > canvas.height * 0.75) {
        p.opacity -= 0.02;
      }

      if (p.opacity <= 0 || p.y > canvas.height + 20) {
        this.particles.splice(i, 1);
        continue;
      }

      this.ctx.save();
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate((p.rotation * Math.PI) / 180);
      this.ctx.globalAlpha = p.opacity;
      this.ctx.fillStyle = p.color;
      this.ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
      this.ctx.restore();
    }

    this.animFrameId = requestAnimationFrame(() => this.animate());
  }
}
