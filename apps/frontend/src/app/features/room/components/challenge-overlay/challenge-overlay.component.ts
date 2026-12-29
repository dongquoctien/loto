import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChallengeParticipant, ChallengeResultPayload } from '@loto/shared';

interface CardState {
  picked: boolean;
  pickedBy: string | null;
  pickedByAvatar: string | null;
}

@Component({
  selector: 'app-challenge-overlay',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="t-overlay challenge-backdrop">
      <div class="t-dialog challenge-card" role="dialog" aria-label="Thử thách bốc bài">
        <h2 class="t-title challenge-header">{{ participants.length }} người cùng Kinh!</h2>
        <p class="challenge-rule">Mỗi người bốc 1 lá. Lá lớn hơn thắng.</p>

        <!-- Participants -->
        <div class="participants-row">
          @for (p of participants; track p.userId) {
            <div class="participant" [class.picked]="hasParticipantPicked(p.userId)" [class.winner]="result && result.winnerId === p.userId">
              <div class="participant-avatar">
                @if (p.avatarUrl) {
                  <img [src]="p.avatarUrl" [alt]="p.displayName" />
                } @else {
                  <span>{{ p.displayName?.charAt(0)?.toUpperCase() || '?' }}</span>
                }
                @if (hasParticipantPicked(p.userId)) {
                  <span class="pick-check">
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
                  </span>
                }
              </div>
              <span class="participant-name">{{ p.displayName }}</span>
              @if (result) {
                <span class="participant-value">{{ getParticipantValue(p.userId) }}</span>
              }
            </div>
          }
        </div>

        <!-- Countdown -->
        @if (!result) {
          <div class="countdown-bar">
            <div class="countdown-fill" [style.width.%]="countdownPercent()"></div>
          </div>
          <div class="countdown-text t-num">Còn {{ countdownSeconds() }} giây</div>
        }

        <!-- Cards Grid -->
        <div class="cards-grid">
          @for (card of cards; track $index; let i = $index) {
            <button
              class="card-slot"
              [class.picked]="card.picked"
              [class.my-pick]="myPick?.cardIndex === i"
              [class.revealed]="!!result"
              [class.winner-card]="result && isWinnerCard(i)"
              [disabled]="card.picked || !isParticipant || !!myPick || !!result"
              (click)="onCardClick(i)">
              @if (result) {
                <!-- Revealed: show value -->
                <span class="card-value">{{ getCardValue(i) }}</span>
                @if (getCardPickerName(i)) {
                  <div class="card-picker-info">
                    <span class="card-picker-avatar">
                      @if (getCardPickerAvatar(i)) {
                        <img [src]="getCardPickerAvatar(i)" alt="" />
                      } @else {
                        <span>{{ getCardPickerName(i)?.charAt(0)?.toUpperCase() }}</span>
                      }
                    </span>
                    <span class="card-picker">{{ getCardPickerName(i) }}</span>
                  </div>
                }
              } @else if (myPick?.cardIndex === i) {
                <!-- My pick: show my value -->
                <span class="card-value my-value">{{ myPick?.value }}</span>
              } @else if (card.picked) {
                <!-- Someone else picked: avatar + name -->
                <div class="card-picked-info">
                  <span class="card-picked-avatar">
                    @if (card.pickedByAvatar) {
                      <img [src]="card.pickedByAvatar" alt="" />
                    } @else {
                      <span>{{ card.pickedBy?.charAt(0)?.toUpperCase() }}</span>
                    }
                  </span>
                  <span class="card-picked-by">{{ card.pickedBy }}</span>
                </div>
              } @else {
                <!-- Unpicked: card back -->
                <svg class="card-back" viewBox="0 0 24 24" fill="currentColor" aria-label="Lá úp"><circle cx="12" cy="5.5" r="4.2" /><circle cx="18.2" cy="10" r="4.2" /><circle cx="15.8" cy="17.3" r="4.2" /><circle cx="8.2" cy="17.3" r="4.2" /><circle cx="5.8" cy="10" r="4.2" /><circle cx="12" cy="12" r="3" fill="var(--red)" /></svg>
              }
            </button>
          }
        </div>

        <!-- Result -->
        @if (result) {
          <div class="result-section">
            <div class="result-winner">{{ result.winnerDisplayName }} thắng!</div>
          </div>
        }

        @if (!isParticipant && !result) {
          <div class="spectator-text">Đang xem thử thách...</div>
        }
      </div>
    </div>
  `,
  styles: [`
    .challenge-backdrop { z-index: 2500; justify-content: center; align-items: center; padding: 16px; animation: fadeIn 0.3s ease-out; }
    .challenge-card {
      width: 100%; max-width: 420px; border-radius: 22px; padding: 18px 14px; gap: 10px;
      text-align: center; animation: scaleIn 0.3s ease-out;
    }
    .challenge-card > * { flex-shrink: 0; }
    .challenge-header { font-size: 25px; line-height: 1.25; color: var(--red); }
    .challenge-rule { font-size: 13px; color: var(--muted); }

    /* Participants */
    .participants-row { display: flex; justify-content: center; flex-wrap: wrap; gap: 14px; }
    .participant { display: flex; flex-direction: column; align-items: center; gap: 2px; opacity: 0.7; transition: opacity 0.3s; }
    .participant.picked, .participant.winner { opacity: 1; }
    .participant-avatar {
      width: 40px; height: 40px; border-radius: 50%; position: relative;
      display: flex; align-items: center; justify-content: center;
      background: var(--red); color: #fff; font-weight: 700; border: 2px solid var(--line);
    }
    .participant.picked .participant-avatar { border-color: var(--red); }
    .participant.winner .participant-avatar { border: 3px solid var(--gold); }
    .participant-avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
    .pick-check {
      position: absolute; bottom: -4px; right: -4px; width: 18px; height: 18px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center; background: var(--green); color: #fff;
    }
    .participant-name { max-width: 80px; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .participant-value { font-family: var(--font-num); font-weight: 700; font-size: 18px; color: var(--red); }

    /* Countdown */
    .countdown-bar { height: 6px; background: var(--line); border-radius: 3px; overflow: hidden; }
    .countdown-fill { height: 100%; background: var(--red); transition: width 1s linear; }
    .countdown-text { font-size: 20px; }

    /* Cards */
    .cards-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
    .card-slot {
      aspect-ratio: 3 / 4; min-width: 0; padding: 2px;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
      border: 3px solid var(--gold); border-radius: 10px; background: var(--red); color: var(--gold);
      font-family: inherit; transition: transform 0.2s;
    }
    .card-slot:not(:disabled):hover { transform: translateY(-2px); }
    .card-slot:disabled { opacity: 1; cursor: default; }
    .card-slot.picked, .card-slot.my-pick { background: var(--card); color: var(--red); }
    .card-slot.my-pick { box-shadow: 0 0 0 3px var(--green); }
    .card-slot.revealed { background: var(--card); color: var(--ink); border-color: var(--line); animation: cardFlip 0.5s ease-out; }
    .card-slot.winner-card { background: var(--gold-soft); border-color: var(--gold); box-shadow: 0 0 0 3px var(--red); }
    .card-back { width: 56%; max-width: 36px; }
    .card-value { font-family: var(--font-num); font-weight: 700; font-size: 26px; color: var(--red); }
    .card-picked-info, .card-picker-info { display: flex; flex-direction: column; align-items: center; gap: 2px; max-width: 100%; overflow: hidden; }
    .card-picked-avatar, .card-picker-avatar {
      width: 22px; height: 22px; flex-shrink: 0; border-radius: 50%; overflow: hidden;
      display: flex; align-items: center; justify-content: center;
      background: var(--red); color: #fff; font-size: 10px; font-weight: 700;
    }
    .card-picked-avatar img, .card-picker-avatar img { width: 100%; height: 100%; object-fit: cover; }
    .card-picked-by, .card-picker {
      max-width: 100%; font-size: 9px; color: var(--muted);
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }

    .result-winner { font-family: var(--font-head); font-size: 20px; color: var(--green); }
    .spectator-text { font-size: 13px; color: var(--muted); }

    @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes scaleIn { from { opacity: 0; transform: scale(0.85); } to { opacity: 1; transform: scale(1); } }
    @keyframes cardFlip { 0%, 100% { transform: rotateY(0deg); } 50% { transform: rotateY(90deg); } }
  `],
})
export class ChallengeOverlayComponent implements OnInit, OnDestroy {
  @Input() cards: CardState[] = [];
  @Input() participants: ChallengeParticipant[] = [];
  @Input() myPick: { cardIndex: number; value: number } | null = null;
  @Input() result: ChallengeResultPayload | null = null;
  @Input() isParticipant = false;
  @Input() timeoutSeconds = 30;

  @Output() cardPicked = new EventEmitter<number>();

  countdownSeconds = signal(30);
  countdownPercent = signal(100);
  private countdownInterval: ReturnType<typeof setInterval> | null = null;

  ngOnInit() {
    this.countdownSeconds.set(this.timeoutSeconds);
    this.countdownPercent.set(100);
    this.startCountdown();
  }

  ngOnDestroy() {
    this.clearCountdown();
  }

  private startCountdown() {
    this.countdownInterval = setInterval(() => {
      const sec = this.countdownSeconds();
      if (sec <= 0 || this.result) {
        this.clearCountdown();
        return;
      }
      this.countdownSeconds.set(sec - 1);
      this.countdownPercent.set(((sec - 1) / this.timeoutSeconds) * 100);
    }, 1000);
  }

  private clearCountdown() {
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
  }

  onCardClick(index: number) {
    if (!this.isParticipant || this.myPick || this.result) return;
    if (this.cards[index]?.picked) return;
    this.cardPicked.emit(index);
  }

  hasParticipantPicked(userId: number): boolean {
    if (this.result) {
      return this.result.picks.some(p => p.userId === userId);
    }
    // Check by pickedBy name matching
    return false;
  }

  getParticipantValue(userId: number): string {
    if (!this.result) return '';
    const pick = this.result.picks.find(p => p.userId === userId);
    if (!pick) return 'X';
    return pick.value === -1 ? 'X' : String(pick.value);
  }

  getCardValue(index: number): string {
    if (!this.result) return '?';
    return String(this.result.allCardValues[index] ?? '?');
  }

  getCardPickerName(index: number): string | null {
    if (!this.result) return null;
    const pick = this.result.picks.find(p => p.cardIndex === index);
    return pick?.displayName ?? null;
  }

  getCardPickerAvatar(index: number): string | null {
    if (!this.result) return null;
    const pick = this.result.picks.find(p => p.cardIndex === index);
    if (!pick) return null;
    const participant = this.participants.find(p => p.userId === pick.userId);
    return participant?.avatarUrl ?? null;
  }

  isWinnerCard(index: number): boolean {
    if (!this.result) return false;
    const winnerPick = this.result.picks.find(p => p.userId === this.result!.winnerId);
    return winnerPick?.cardIndex === index;
  }
}
