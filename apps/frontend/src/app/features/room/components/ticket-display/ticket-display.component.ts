import { Component, Input, Output, EventEmitter, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

interface TicketData {
  id: number;
  ticketNumber: number;
  colorGroup: string;
  rows: (number | null)[][];
}

interface MarkedCellKey {
  ticketId: number;
  rowIndex: number;
  colIndex: number;
}

const COLOR_HEX: Record<string, string> = {
  orange: '#c75b12',
  yellow: '#8a6d00',
  purple: '#6a4c93',
  pink: '#b83273',
  blue: '#2b55b5',
  green: '#1f5d3a',
  lime: '#4f6b14',
  red: '#9e1b16',
};

@Component({
  selector: 'app-ticket-display',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="ticket" [style.--c]="color">
      <div class="ticket-header">
        <span>LÔ TÔ TẾT</span>
        <span>VÉ {{ ticket.ticketNumber }}</span>
      </div>
      <table class="ticket-grid">
        @for (row of ticket.rows; track rowIdx; let rowIdx = $index) {
          <tr>
            @for (cell of row; track colIdx; let colIdx = $index) {
              <td class="ticket-cell"
                  [class.empty]="cell === null"
                  [class.has-number]="cell !== null"
                  [class.marked]="isCellMarked(rowIdx, colIdx)"
                  [class.called]="cell !== null && isNumberCalled(cell)"
                  [class.highlight-win]="isCellInWinLine(rowIdx, colIdx)"
                  (click)="onCellClick(rowIdx, colIdx, cell)">
                @if (cell !== null) {
                  <span class="cell-number">{{ cell }}</span>
                }
              </td>
            }
          </tr>
        }
      </table>
    </div>
  `,
  styles: [`
    .ticket {
      margin-bottom: 12px;
      overflow: hidden;
      background: var(--card);
      border: 3px solid var(--c);
      border-radius: 10px;
    }
    .ticket-header {
      display: flex;
      justify-content: space-between;
      padding: 4px 10px;
      background: var(--c);
      color: var(--card);
      font-family: var(--font-num);
      font-size: 16px;
      font-weight: 700;
    }
    .ticket-grid { width: 100%; table-layout: fixed; border-collapse: collapse; }
    .ticket-cell {
      height: 44px;
      padding: 0;
      text-align: center;
      vertical-align: middle;
      border: 1px solid var(--line);
      cursor: pointer;
      user-select: none;
    }
    .ticket-cell.empty { background: color-mix(in srgb, var(--c) 14%, var(--card)); cursor: default; }
    .cell-number {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      max-width: 34px;
      aspect-ratio: 1;
      border-radius: 50%;
      font-family: var(--font-num);
      font-size: 20px;
      font-weight: 700;
      color: var(--ink);
    }
    .ticket-cell.called { background: var(--gold-soft); }
    .ticket-cell.marked .cell-number { background: var(--red); color: var(--card); }
    .ticket-cell.highlight-win { background: var(--gold); animation: winPulse 0.8s infinite alternate; }
    @keyframes winPulse {
      from { box-shadow: inset 0 0 0 1px var(--red); }
      to { box-shadow: inset 0 0 0 3px var(--red); }
    }
  `],
})
export class TicketDisplayComponent {
  @Input() ticket!: TicketData;
  @Input() calledNumbers: number[] = [];
  @Input() markedCells: Set<string> = new Set();
  @Input() interactive = true;
  @Input() winHighlightCells: Set<string> = new Set();

  @Output() cellClicked = new EventEmitter<{ ticketId: number; rowIndex: number; colIndex: number; number: number }>();
  @Output() numberLookup = new EventEmitter<number>();

  get color() {
    return COLOR_HEX[this.ticket.colorGroup] || COLOR_HEX['blue'];
  }

  isNumberCalled(num: number): boolean {
    return this.calledNumbers.includes(num);
  }

  isCellMarked(rowIdx: number, colIdx: number): boolean {
    return this.markedCells.has(`${this.ticket.id}:${rowIdx}:${colIdx}`);
  }

  isCellInWinLine(rowIdx: number, colIdx: number): boolean {
    return this.winHighlightCells.has(`${this.ticket.id}:${rowIdx}:${colIdx}`);
  }

  onCellClick(rowIdx: number, colIdx: number, cellValue: number | null) {
    if (cellValue === null) return;

    // Always emit numberLookup for lookup/scroll in header
    this.numberLookup.emit(cellValue);

    if (!this.interactive) return;
    if (!this.isNumberCalled(cellValue)) return;

    this.cellClicked.emit({
      ticketId: this.ticket.id,
      rowIndex: rowIdx,
      colIndex: colIdx,
      number: cellValue,
    });
  }
}
