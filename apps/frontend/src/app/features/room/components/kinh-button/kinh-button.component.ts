import { Component, ElementRef, EventEmitter, HostListener, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { checkAllWins, TicketData as SharedTicketData, WinType, LineDetails } from '@loto/shared';

interface OwnedTicket {
  id: number;
  ticketNumber: number;
  colorGroup: string;
  rows: (number | null)[][];
}

interface DetectedWin {
  ticketId: number;
  ticketNumber: number;
  winType: WinType;
  lineDetails: LineDetails;
}

@Component({
  selector: 'app-kinh-button',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="kinh-wrapper">
      @if (getDetectedWins().length > 0) {
        <div class="win-detected-info">
          {{ getWinLabel(getDetectedWins()[0]) }}
        </div>
      }
      <button class="kinh-main-btn"
              [disabled]="disabled || getDetectedWins().length === 0"
              [class.has-win]="getDetectedWins().length > 0"
              (click)="onKinh()">
        KINH!
      </button>
      @if (getDetectedWins().length > 0 && !disabled) {
        <div class="key-hint">Phím cách để hô Kinh</div>
      }
      @if (getDetectedWins().length === 0 && !disabled) {
        <div class="no-win-hint">Chưa đủ điều kiện thắng</div>
      }
    </div>
  `,
  styles: [`
    .kinh-wrapper { text-align: center; }
    .key-hint { display: none; margin-top: 4px; font-size: 12px; color: var(--muted); }
    @media (min-width: 1024px) and (hover: hover) { .key-hint { display: block; } }
    .win-detected-info {
      background: var(--card);
      border: 2px solid var(--green);
      border-radius: 10px;
      padding: 6px 12px;
      color: var(--green);
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 8px;
    }
    .kinh-main-btn {
      width: 100%;
      height: var(--kinh-h, 64px);
      background: var(--red);
      color: var(--gold);
      font: 400 var(--kinh-fs, 32px) var(--font-head);
      letter-spacing: 4px;
      border-radius: 999px;
      box-shadow: 0 4px 0 var(--red-deep);
    }
    .kinh-main-btn.has-win { animation: glow 1s ease-in-out infinite; }
    @keyframes glow {
      0%, 100% { box-shadow: 0 4px 0 var(--red-deep), 0 0 0 2px var(--gold); }
      50% { box-shadow: 0 4px 0 var(--red-deep), 0 0 0 7px var(--gold); }
    }
    @media (prefers-reduced-motion: reduce) {
      .kinh-main-btn.has-win { animation: none; box-shadow: 0 4px 0 var(--red-deep), 0 0 0 4px var(--gold); }
    }
    .kinh-main-btn:active:not(:disabled) { transform: translateY(3px); box-shadow: 0 1px 0 var(--red-deep); }
    .kinh-main-btn:disabled { opacity: 0.55; }
    .no-win-hint { color: var(--muted); font-size: 12px; margin-top: 8px; }
  `],
})
export class KinhButtonComponent {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Space claims the win, unless the player is typing or on a control, or this copy is not on screen. */
  @HostListener('document:keydown.space', ['$event'])
  onSpace(event: Event) {
    const key = event as KeyboardEvent;
    const target = key.target as HTMLElement | null;
    if (key.repeat || target?.closest('input, textarea, select, button, a, [contenteditable]')) return;
    if (!this.host.nativeElement.getClientRects().length || !this.host.nativeElement.firstElementChild?.getClientRects().length) return;
    if (this.disabled || !this.getDetectedWins().length) return;
    key.preventDefault();
    this.onKinh();
  }

  @Input() disabled = false;
  @Input() ownedTickets: OwnedTicket[] = [];
  @Input() calledNumbers: number[] = [];
  @Input() markedCells: Set<string> = new Set();
  @Input() winHorizontal = true;
  @Input() winVertical = false;
  @Input() winDiagonal = false;

  @Output() kinhClaimed = new EventEmitter<{
    ticketId: number;
    winType: string;
    lineDetails: { rowIndex?: number; colIndex?: number; direction?: string; startCol?: number };
  }>();

  /**
   * Build a set of numbers that are both called AND marked by the player for a specific ticket.
   * markedCells keys format: "ticketId:rowIndex:colIndex"
   */
  private getCalledAndMarkedNumbers(ticket: OwnedTicket): Set<number> {
    const calledSet = new Set(this.calledNumbers);
    const effectiveSet = new Set<number>();

    for (let r = 0; r < ticket.rows.length; r++) {
      for (let c = 0; c < ticket.rows[r].length; c++) {
        const num = ticket.rows[r][c];
        if (num === null || num === 0) continue;

        const key = `${ticket.id}:${r}:${c}`;
        if (calledSet.has(num) && this.markedCells.has(key)) {
          effectiveSet.add(num);
        }
      }
    }

    return effectiveSet;
  }

  getDetectedWins(): DetectedWin[] {
    if (!this.calledNumbers.length || !this.ownedTickets.length) return [];

    const enabledTypes = {
      horizontal: this.winHorizontal,
      vertical: this.winVertical,
      diagonal: this.winDiagonal,
    };

    const wins: DetectedWin[] = [];

    for (const ticket of this.ownedTickets) {
      const sharedTicket: SharedTicketData = {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        colorGroup: ticket.colorGroup as SharedTicketData['colorGroup'],
        rows: ticket.rows as SharedTicketData['rows'],
      };

      // Use intersection of called + marked numbers instead of just called
      const effectiveNumbers = this.getCalledAndMarkedNumbers(ticket);
      const result = checkAllWins(sharedTicket, effectiveNumbers, enabledTypes);
      if (result.hasWin) {
        for (const win of result.wins) {
          wins.push({
            ticketId: ticket.id,
            ticketNumber: ticket.ticketNumber,
            winType: win.winType,
            lineDetails: win.lineDetails,
          });
        }
      }
    }

    return wins;
  }

  getWinLabel(win: DetectedWin): string {
    const typeLabels: Record<string, string> = {
      horizontal: 'Hàng ngang',
      vertical: 'Hàng dọc',
      diagonal: 'Đường chéo',
    };
    return `Vé #${win.ticketNumber} - ${typeLabels[win.winType] || win.winType}`;
  }

  onKinh() {
    const wins = this.getDetectedWins();
    if (wins.length === 0) return;

    const firstWin = wins[0];
    this.kinhClaimed.emit({
      ticketId: firstWin.ticketId,
      winType: firstWin.winType,
      lineDetails: firstWin.lineDetails,
    });
  }
}
