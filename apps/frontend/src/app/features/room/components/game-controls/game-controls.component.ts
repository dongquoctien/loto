import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { KinhVerifyClaimItem } from '@loto/shared';

@Component({
  selector: 'app-game-controls',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="controls-panel">
      <h3 class="t-title">Điều khiển (chủ phòng)</h3>

      @switch (gameStatus) {
        @case ('preparing') {
          <div class="control-group">
            <p class="hint">Đợi người chơi mua tờ rồi bấm bắt đầu.</p>
            <button type="button" class="t-btn btn-start" (click)="startGame.emit()">
              Bắt đầu ván
            </button>
          </div>
        }
        @case ('active') {
          <div class="control-group">
            @if (callMode === 'manual') {
              <button type="button" class="t-btn gold" (click)="callNumber.emit()">
                Kêu số tiếp
              </button>
            }
            <div class="auto-call-toggle">
              <label>
                <input type="checkbox"
                       [checked]="autoCallEnabled"
                       (change)="toggleAutoCall.emit(!autoCallEnabled)" />
                Tự động kêu số ({{ autoCallInterval }}s)
              </label>
            </div>
            <div class="action-buttons">
              <button type="button" class="t-btn outline grow" (click)="pauseGame.emit()">
                Tạm dừng
              </button>
              <button type="button" class="t-btn ghost grow" (click)="resetGame.emit()">
                Làm mới
              </button>
            </div>
          </div>
        }
        @case ('paused') {
          <div class="control-group">
            <div class="alert-box paused-box">
              Ván đang tạm dừng.
            </div>
            <div class="action-buttons">
              <button type="button" class="t-btn green grow" (click)="resumeGame.emit()">
                Tiếp tục
              </button>
              <button type="button" class="t-btn ghost grow" (click)="resetGame.emit()">
                Làm mới
              </button>
            </div>
          </div>
        }
        @case ('paused_for_kinh') {
          <div class="control-group verify-group">
            <div class="alert-box">
              Có {{ kinhClaims.length }} người hô KINH! Kiểm tra vé và quyết định.
            </div>

            @for (claim of kinhClaims; track claim.userId) {
              <div class="claim-verify-card">
                <div class="claim-verify-header">
                  <span class="claim-verify-name">{{ claim.displayName }}</span>
                  <span class="claim-verify-type">{{ getWinTypeLabel(claim.winType) }}</span>
                  @if (claim.preValidated) {
                    <svg class="pre-validated valid" viewBox="0 0 24 24" role="img" aria-label="Hệ thống: vé đúng"><path d="M4 12.5 9.5 18 20 6"/></svg>
                  } @else {
                    <svg class="pre-validated invalid" viewBox="0 0 24 24" role="img" aria-label="Hệ thống: vé sai"><path d="M6 6l12 12M18 6 6 18"/></svg>
                  }
                </div>
                @if (kinhClaims.length < 2) {
                  <div class="claim-verify-actions">
                    <button type="button" class="t-btn green grow" (click)="approveKinh.emit(claim.userId)">
                      Vé đúng
                    </button>
                    <button type="button" class="t-btn outline grow" (click)="rejectKinh.emit(claim.userId)">
                      Vé sai
                    </button>
                  </div>
                }
              </div>
            }

            @if (kinhClaims.length >= 2) {
              <button type="button" class="t-btn" (click)="startChallenge.emit()">
                Thử thách
              </button>
            }
          </div>
        }
        @case ('finished') {
          <div class="control-group">
            <p class="hint">Ván đã kết thúc. Bắt đầu ván mới?</p>
            <button type="button" class="t-btn" (click)="resetGame.emit()">
              Ván mới
            </button>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .controls-panel {
      padding: 14px;
      background: var(--card);
      color: var(--ink);
      border: 1px solid var(--line);
      border-radius: var(--radius-card);
    }
    .controls-panel h3 { margin-bottom: 10px; font-size: 16px; color: var(--red); }
    .control-group { display: flex; flex-direction: column; gap: 10px; }
    .hint { font-size: 13px; color: var(--muted); }
    .grow { flex: 1; min-width: 0; padding: 0 12px; }
    .action-buttons, .claim-verify-actions { display: flex; gap: 8px; }
    .auto-call-toggle label { display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 14px; cursor: pointer; }
    .alert-box {
      padding: 10px;
      background: var(--gold-soft);
      border: 1px solid var(--gold);
      border-radius: var(--radius-input);
      font-size: 14px;
      font-weight: 600;
    }
    .claim-verify-card { padding: 10px; background: var(--paper); border: 1px solid var(--line); border-radius: var(--radius-input); }
    .claim-verify-header { display: flex; align-items: center; gap: 8px; }
    .claim-verify-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 700; }
    .claim-verify-type { flex-shrink: 0; font-size: 12px; color: var(--muted); }
    .pre-validated { flex-shrink: 0; width: 18px; height: 18px; fill: none; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
    .pre-validated.valid { stroke: var(--green); }
    .pre-validated.invalid { stroke: var(--red); }
    .claim-verify-actions { margin-top: 8px; }
    .claim-verify-actions .t-btn { min-height: 44px; font-size: 14px; }
  `],
})
export class GameControlsComponent {
  @Input() gameStatus = 'preparing';
  @Input() callMode = 'auto';
  @Input() autoCallEnabled = false;
  @Input() autoCallInterval = 5;
  @Input() kinhClaims: KinhVerifyClaimItem[] = [];

  @Output() startGame = new EventEmitter<void>();
  @Output() callNumber = new EventEmitter<void>();
  @Output() toggleAutoCall = new EventEmitter<boolean>();
  @Output() approveKinh = new EventEmitter<number>();
  @Output() rejectKinh = new EventEmitter<number>();
  @Output() startChallenge = new EventEmitter<void>();
  @Output() resetGame = new EventEmitter<void>();
  @Output() pauseGame = new EventEmitter<void>();
  @Output() resumeGame = new EventEmitter<void>();

  getWinTypeLabel(type: string): string {
    switch (type) {
      case 'horizontal': return 'Hàng ngang';
      case 'vertical': return 'Hàng dọc';
      case 'diagonal': return 'Đường chéo';
      default: return type;
    }
  }
}
