import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { KinhClaimOverlayItem } from '@loto/shared';

@Component({
  selector: 'app-kinh-claim-overlay',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="t-overlay kinh-backdrop">
      <div class="t-dialog kinh-card" role="alertdialog" aria-live="assertive">
        <img src="/stickers/tet/cang.svg" alt="" class="sticker" />

        @if (claims.length === 1) {
          <!-- Single claim -->
          <h2 class="t-title kinh-title">{{ claims[0].displayName }} hô KINH!</h2>
          <p class="hint">{{ getWinTypeLabel(claims[0].winType) }}</p>
          <div class="winning-numbers">
            @for (num of claims[0].winningNumbers; track num) {
              <span class="win-num t-num">{{ num }}</span>
            }
          </div>
        } @else {
          <!-- Multiple claims -->
          <h2 class="t-title kinh-title">{{ claims.length }} người hô KINH!</h2>
          <div class="multi-claims">
            @for (claim of claims; track claim.userId) {
              <div class="claim-entry">
                <div class="claim-top">
                  <span class="claim-avatar">
                    @if (claim.avatarUrl) {
                      <img [src]="claim.avatarUrl" alt="" />
                    } @else {
                      {{ claim.displayName?.charAt(0)?.toUpperCase() || '?' }}
                    }
                  </span>
                  <span class="claim-info">
                    <span class="claim-name">{{ claim.displayName }}</span>
                    <span class="claim-type">{{ getWinTypeLabel(claim.winType) }}</span>
                  </span>
                  <span class="claim-order t-num">#{{ claim.claimOrder }}</span>
                </div>
                <div class="winning-numbers">
                  @for (num of claim.winningNumbers; track num) {
                    <span class="win-num small t-num">{{ num }}</span>
                  }
                </div>
              </div>
            }
          </div>
        }

        @if (canClaim) {
          <div class="late">
            <p><b>Bạn cũng trúng?</b> Hô ngay trước khi chủ phòng duyệt.</p>
            <ng-content></ng-content>
            <button type="button" class="t-btn outline peek" (click)="peek.emit()">Xem tờ của tôi</button>
          </div>
        }

        <div class="waiting">
          <span class="spinner"></span>
          Chủ phòng đang dò vé. Tạm ngưng kêu số.
        </div>
      </div>
    </div>
  `,
  styles: [`
    .late { display: flex; flex-direction: column; gap: 8px; width: 100%; margin: 8px 0; font-size: 13px; text-align: center; }
    .peek { min-height: 44px; }
    .kinh-backdrop { z-index: 2000; justify-content: center; align-items: center; padding: 20px; animation: fadeIn 0.3s ease-out; }
    .kinh-card {
      width: 100%; max-width: 380px; max-height: 88dvh; border-radius: 22px;
      align-items: center; text-align: center; padding: 18px 16px;
      animation: scaleIn 0.3s ease-out;
    }
    .kinh-card > * { flex-shrink: 0; }
    .sticker { width: 120px; height: 120px; object-fit: contain; }
    .kinh-title { font-size: 27px; line-height: 1.25; color: var(--red); max-width: 100%; overflow-wrap: anywhere; }
    .hint { font-size: 13px; color: var(--muted); }
    .winning-numbers { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
    .win-num {
      width: 44px; height: 44px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      background: var(--gold); color: var(--ink); font-size: 22px;
    }
    .win-num.small { width: 34px; height: 34px; font-size: 17px; }

    .multi-claims { width: 100%; display: flex; flex-direction: column; gap: 8px; }
    .claim-entry {
      display: flex; flex-direction: column; gap: 8px; padding: 10px;
      background: var(--paper); border: 1px solid var(--line); border-radius: var(--radius-card);
    }
    .claim-top { display: flex; align-items: center; gap: 10px; text-align: left; }
    .claim-avatar {
      width: 38px; height: 38px; flex-shrink: 0; border-radius: 50%; overflow: hidden;
      display: flex; align-items: center; justify-content: center;
      background: var(--red); color: #fff; font-weight: 700;
    }
    .claim-avatar img { width: 100%; height: 100%; object-fit: cover; }
    .claim-info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .claim-name { font-weight: 700; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .claim-type { font-size: 12px; color: var(--muted); }
    .claim-order { font-size: 18px; color: var(--red); }

    .waiting { display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 13px; color: var(--muted); }
    .spinner {
      width: 16px; height: 16px; flex-shrink: 0; border-radius: 50%;
      border: 2px solid var(--line); border-top-color: var(--red);
      animation: spin 0.8s linear infinite;
    }
    @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes scaleIn { from { opacity: 0; transform: scale(0.85); } to { opacity: 1; transform: scale(1); } }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class KinhClaimOverlayComponent {
  /** I hold tickets and have not claimed yet */
  @Input() canClaim = false;
  @Output() peek = new EventEmitter<void>();
  @Input() claims: KinhClaimOverlayItem[] = [];

  getWinTypeLabel(type: string): string {
    switch (type) {
      case 'horizontal': return 'Kinh hàng ngang';
      case 'vertical': return 'Kinh hàng dọc';
      case 'diagonal': return 'Kinh đường chéo';
      default: return 'Kinh';
    }
  }
}
