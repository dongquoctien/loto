import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

interface TicketData {
  id: number;
  ticketNumber: number;
  colorGroup: string;
  rows: (number | null)[][];
}

interface SheetData {
  id: number;
  sheetNumber: number;
  colorGroup: string;
  tickets: TicketData[];
}

const COLOR_HEX: Record<string, { main: string; tint: string }> = {
  orange: { main: '#c75b12', tint: '#ffe0b8' },
  yellow: { main: '#8f6a00', tint: '#ffedb0' },
  purple: { main: '#5b4a94', tint: '#e6def7' },
  pink: { main: '#b03a6e', tint: '#fbdcea' },
  blue: { main: '#1f4f7a', tint: '#d8e6f6' },
  green: { main: '#1f6b43', tint: '#d7ecda' },
  lime: { main: '#566f14', tint: '#e8f0c6' },
  red: { main: '#9e1b16', tint: '#f9d8d0' },
};

@Component({
  selector: 'app-sheet-display',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="sheet" [style.--c]="colorInfo.main" [style.--tint]="colorInfo.tint">
      <div class="sheet-header">
        <span class="sheet-title">LÔ TÔ {{ ownerName.toUpperCase() }}</span>
        <span class="sheet-number">TỜ {{ sheet.sheetNumber }}</span>
      </div>

      <!-- 3 Tickets stacked -->
      <div class="sheet-body">
        @for (ticket of sheet.tickets; track ticket.id) {
          <div class="ticket-section">
            <span class="ticket-number-badge">{{ ticket.ticketNumber }}</span>
            <table class="ticket-grid">
              @for (row of ticket.rows; track rowIdx; let rowIdx = $index) {
                <tr>
                  @for (cell of row; track colIdx; let colIdx = $index) {
                    <td class="cell"
                        [class.has-number]="cell !== null"
                        [class.empty]="cell === null"
                        [class.called]="cell !== null && isNumberCalled(cell)"
                        [class.marked]="isCellMarked(ticket.id, rowIdx, colIdx)"
                        [class.highlight-win]="isCellInWinLine(ticket.id, rowIdx, colIdx)"
                        [class.hint]="interactive && showHints && cell !== null && isNumberCalled(cell) && !isCellMarked(ticket.id, rowIdx, colIdx)"
                        [class.waiting]="cell !== null && waitingNumbers.includes(cell)"
                        (click)="onCellClick(ticket.id, rowIdx, colIdx, cell)">
                      @if (cell !== null) {
                        <span class="cell-num">{{ cell }}</span>
                      }
                    </td>
                  }
                </tr>
              }
            </table>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .sheet {
      --h: 39px;
      background: var(--c);
      border: 4px solid var(--c);
      border-radius: 10px;
      overflow: hidden;
    }
    .sheet-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 2px 8px 5px;
      color: #fff;
      font: 700 18px var(--font-num);
      letter-spacing: 1px;
    }
    .sheet-title { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sheet-number { flex-shrink: 0; }
    .sheet-body { display: flex; flex-direction: column; gap: 6px; background: var(--card); }
    .ticket-section { position: relative; }
    .ticket-number-badge { display: none; }
    .ticket-grid { width: 100%; border-collapse: collapse; table-layout: fixed; }
    .cell {
      height: var(--cell-h, var(--h));
      padding: 0;
      text-align: center;
      vertical-align: middle;
      border: 1px solid #e8b877;
      user-select: none;
    }
    .cell.has-number { background: var(--tint); cursor: pointer; }
    .cell.empty { background: var(--card); }
    .cell.called { box-shadow: inset 0 0 0 2px var(--c); }
    .cell-num {
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto;
      font: 700 var(--cell-fs, 22px) / 1 var(--font-num);
      color: var(--ink);
    }
    .cell.hint {
      box-shadow: inset 0 0 0 3px var(--red);
      animation: hintBlink 1s ease-in-out infinite;
    }
    @keyframes hintBlink { 50% { box-shadow: inset 0 0 0 1px var(--red); } }
    .cell.waiting { background: var(--gold); box-shadow: inset 0 0 0 2px var(--red); }
    .cell.marked { box-shadow: none; }
    .cell.marked .cell-num {
      width: min(calc(var(--cell-h, var(--h)) - 5px), calc(100% - 2px));
      aspect-ratio: 1;
      border-radius: 50%;
      background: var(--red);
      color: var(--card);
    }
    .cell.highlight-win { background: var(--gold); animation: winPulse 0.8s infinite alternate; }
    @keyframes winPulse {
      from { box-shadow: inset 0 0 0 2px var(--red); }
      to { box-shadow: inset 0 0 0 5px var(--red); }
    }
    @media (min-width: 768px) {
      .sheet { --h: 42px; }
      .ticket-section { padding-left: 22px; }
      .ticket-number-badge {
        display: flex;
        position: absolute;
        inset: 0 auto 0 0;
        width: 22px;
        align-items: center;
        justify-content: center;
        color: var(--c);
        font: 700 14px var(--font-num);
      }
    }
    @media (min-width: 768px) and (max-width: 1023px) {
      .sheet { --h: 48px; }
    }
  `]
})
export class SheetDisplayComponent {
  @Input() sheet!: SheetData;
  @Input() ownerName: string = '';
  @Input() calledNumbers: number[] = [];
  @Input() markedCells: Set<string> = new Set();
  @Input() interactive = true;
  @Input() winHighlightCells: Set<string> = new Set();
  @Input() showHints = false;
  @Input() waitingNumbers: number[] = [];

  @Output() cellClicked = new EventEmitter<{ ticketId: number; rowIndex: number; colIndex: number; number: number }>();

  get colorInfo() {
    return COLOR_HEX[this.sheet.colorGroup] || COLOR_HEX['orange'];
  }

  isNumberCalled(num: number): boolean {
    return this.calledNumbers.includes(num);
  }

  isCellMarked(ticketId: number, rowIdx: number, colIdx: number): boolean {
    return this.markedCells.has(`${ticketId}:${rowIdx}:${colIdx}`);
  }

  isCellInWinLine(ticketId: number, rowIdx: number, colIdx: number): boolean {
    return this.winHighlightCells.has(`${ticketId}:${rowIdx}:${colIdx}`);
  }

  onCellClick(ticketId: number, rowIdx: number, colIdx: number, cellValue: number | null) {
    if (cellValue === null) return;
    if (!this.interactive) return;
    if (!this.isNumberCalled(cellValue)) return;

    this.cellClicked.emit({
      ticketId,
      rowIndex: rowIdx,
      colIndex: colIdx,
      number: cellValue,
    });
  }
}
