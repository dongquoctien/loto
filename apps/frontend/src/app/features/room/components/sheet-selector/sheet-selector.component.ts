import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { iconoirCart, iconoirUndo } from '@ng-icons/iconoir';
import { avatarColor, initials } from '../player-list/avatar.util';

interface SheetInfo {
  id: number;
  sheetNumber: number;
  colorGroup: string;
  tickets: { id: number; ticketNumber: number; colorGroup: string; rows: (number | null)[][] }[];
}

interface Player {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  isOnline: boolean;
}

const COLOR_HEX: Record<string, { bg: string; nameVi: string }> = {
  orange: { bg: '#c75b12', nameVi: 'Cam' },
  yellow: { bg: '#8a6d00', nameVi: 'Vàng' },
  purple: { bg: '#6a4c93', nameVi: 'Tím' },
  pink: { bg: '#b83273', nameVi: 'Hồng' },
  blue: { bg: '#2b55b5', nameVi: 'Xanh dương' },
  green: { bg: '#1f5d3a', nameVi: 'Xanh lá' },
  lime: { bg: '#4f6b14', nameVi: 'Xanh non' },
  red: { bg: '#9e1b16', nameVi: 'Đỏ' },
};

@Component({
  selector: 'app-sheet-selector',
  standalone: true,
  imports: [CommonModule, NgIcon],
  viewProviders: [provideIcons({ iconoirCart, iconoirUndo })],
  template: `
    <div class="sheet-selector">
      <p class="summary">
        <strong>{{ sheets.length }} tờ · còn {{ freeCount }}</strong>
        <span>· chạm một tờ để xem đủ số</span>
      </p>
      <div class="sheets-grid">
        @for (sheet of sheets; track sheet.id) {
          @let color = getColor(sheet.colorGroup);
          @let taken = isTaken(sheet.id);
          @let mine = isMine(sheet.id);
          @let expanded = previewSheetId === sheet.id;
          <div class="sheet-card"
               [style.--c]="color.bg"
               [class.taken]="taken && !mine"
               [class.mine]="mine"
               [class.expanded]="expanded">
            <button type="button" class="sheet-face"
                    [attr.aria-expanded]="expanded"
                    (click)="togglePreview(sheet.id)">
              <span class="sheet-header">
                <span class="sheet-number">TỜ {{ sheet.sheetNumber }}</span>
                <span class="sheet-color">{{ color.nameVi }}</span>
              </span>
              <span class="sheet-nums">
                @for (n of previewNumbers(sheet); track $index) {
                  <span>{{ n }}</span>
                }
              </span>
              <span class="sheet-owner">
                @if (taken) {
                  @let buyer = getBuyer(sheet.id);
                  <span class="buyer-avatar" [style.background-color]="avatarColor(buyer?.userId)">
                    @if (buyer?.avatarUrl) {
                      <img [src]="buyer?.avatarUrl" alt="" />
                    } @else {
                      {{ initials(buyer?.displayName) }}
                    }
                  </span>
                  @if (mine) {
                    <strong class="buyer-name">Của bạn</strong>
                  } @else {
                    <strong class="buyer-name">{{ buyer?.displayName || 'Có người' }}</strong>
                    <span class="buyer-note">lấy rồi</span>
                  }
                } @else {
                  <span class="free">Còn trống</span>
                }
              </span>
            </button>

            @if (expanded && sheet.tickets?.length) {
              <div class="ticket-preview">
                @for (ticket of sheet.tickets; track ticket.id) {
                  <div class="ticket-mini">
                    <div class="ticket-label">Vé #{{ ticket.ticketNumber }}</div>
                    <table class="ticket-grid">
                      @for (row of ticket.rows; track $index) {
                        <tr>
                          @for (cell of row; track $index) {
                            <td [class.has-number]="cell !== null && cell !== 0"
                                [class.empty-cell]="cell === null || cell === 0">
                              {{ (cell !== null && cell !== 0) ? cell : '' }}
                            </td>
                          }
                        </tr>
                      }
                    </table>
                  </div>
                }
                @if (!taken && canPurchase) {
                  <button type="button" class="t-btn btn-buy"
                          (click)="onSelect(sheet); $event.stopPropagation()">
                    <ng-icon name="iconoirCart"></ng-icon> Lấy tờ {{ sheet.sheetNumber }}
                  </button>
                }
                @if (mine && canPurchase) {
                  <button type="button" class="t-btn outline btn-return"
                          (click)="onReturn(sheet); $event.stopPropagation()">
                    <ng-icon name="iconoirUndo"></ng-icon> Trả tờ {{ sheet.sheetNumber }}
                  </button>
                }
              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .sheet-selector {
      container-type: inline-size;
      max-width: 880px;
      margin: 0 auto 16px;
      color: var(--ink);
    }
    .summary { margin-bottom: 8px; font-size: 12px; color: var(--muted); }
    .summary strong { font-size: 14px; color: var(--ink); }
    .sheets-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-auto-flow: row dense;
      align-items: start;
      gap: 6px;
    }
    @container (min-width: 600px) {
      .sheets-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
      .sheet-nums { min-height: 40px; }
      .sheet-face .sheet-header { min-height: 28px; }
      .sheet-owner { min-height: 30px; }
    }
    .sheet-card {
      --face: var(--card);
      min-width: 0;
      overflow: hidden;
      background: var(--card);
      border: 1px solid var(--c);
      border-radius: 10px;
    }
    .sheet-card.mine { --face: var(--gold-soft); border: 2px solid var(--gold); background: var(--gold-soft); }
    .sheet-card.expanded { grid-column: 1 / -1; }
    .sheet-face {
      display: flex;
      flex-direction: column;
      width: 100%;
      padding: 0;
      border-radius: 0;
      background: var(--face);
      color: var(--ink);
    }
    .sheet-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      min-height: 22px;
      padding: 0 8px;
      background: var(--c);
      color: var(--card);
    }
    .sheet-number { font-family: var(--font-num); font-size: 15px; font-weight: 700; white-space: nowrap; }
    .sheet-color { font-size: 11px; font-weight: 600; white-space: nowrap; }
    .sheet-nums {
      display: flex;
      align-items: center;
      justify-content: space-around;
      min-height: 26px;
      padding: 0 4px;
      font-family: var(--font-num);
      font-size: 17px;
      font-weight: 700;
      border-bottom: 1px solid var(--line);
    }
    .sheet-owner {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      min-height: 26px;
      min-width: 0;
      padding: 2px 6px;
      font-size: 12px;
    }
    .free, .buyer-note { color: var(--muted); font-weight: 400; }
    .buyer-note { font-size: 11px; white-space: nowrap; }
    .buyer-avatar {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      overflow: hidden;
      border-radius: 50%;
      color: var(--card);
      font-size: 8px;
      font-weight: 700;
    }
    .buyer-avatar img { width: 100%; height: 100%; object-fit: cover; }
    .buyer-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .taken .sheet-header { background: color-mix(in srgb, var(--c) 45%, var(--card)); }
    .taken .sheet-nums { color: #aea196; }

    /* Full sheet preview */
    .ticket-preview {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      padding: 8px;
      background: var(--paper);
      border-top: 1px solid var(--line);
    }
    .ticket-mini { flex: 1 1 260px; max-width: 360px; }
    .ticket-label { margin-bottom: 4px; font-size: 12px; font-weight: 600; color: var(--muted); }
    .ticket-grid { width: 100%; table-layout: fixed; border-collapse: collapse; background: var(--card); }
    .ticket-grid td {
      height: 30px;
      text-align: center;
      font-family: var(--font-num);
      font-size: 17px;
      font-weight: 700;
      border: 1px solid var(--line);
    }
    .ticket-grid td.empty-cell { background: color-mix(in srgb, var(--c) 14%, var(--card)); }
    .btn-buy, .btn-return { flex: 1 1 100%; max-width: 360px; }
  `],
})
export class SheetSelectorComponent {
  @Input() sheets: SheetInfo[] = [];
  @Input() takenSheets: Map<number, number> = new Map(); // sheetId -> userId
  @Input() players: Player[] = [];
  @Input() currentUserId: number | null = null;
  @Input() canPurchase = true;

  @Output() sheetSelected = new EventEmitter<SheetInfo>();
  @Output() sheetReturned = new EventEmitter<SheetInfo>();

  previewSheetId: number | null = null;

  readonly avatarColor = avatarColor;
  readonly initials = initials;

  get freeCount(): number {
    return this.sheets.filter((sheet) => !this.isTaken(sheet.id)).length;
  }

  /** First row of the first ticket, shown on the closed card. */
  previewNumbers(sheet: SheetInfo): number[] {
    const row = sheet.tickets?.[0]?.rows?.[0] ?? [];
    return row.filter((n): n is number => n !== null && n !== 0);
  }

  getColor(colorGroup: string) {
    return COLOR_HEX[colorGroup] || COLOR_HEX['blue'];
  }

  isTaken(sheetId: number): boolean {
    return this.takenSheets.has(sheetId);
  }

  isMine(sheetId: number): boolean {
    return this.takenSheets.get(sheetId) === this.currentUserId;
  }

  getBuyer(sheetId: number): Player | undefined {
    const userId = this.takenSheets.get(sheetId);
    if (userId == null) return undefined;
    return this.players.find(p => p.userId === userId);
  }

  togglePreview(sheetId: number) {
    if (this.previewSheetId === sheetId) {
      this.previewSheetId = null;
    } else {
      this.previewSheetId = sheetId;
    }
  }

  onSelect(sheet: SheetInfo) {
    if (this.isTaken(sheet.id) || !this.canPurchase) return;
    this.sheetSelected.emit(sheet);
    this.previewSheetId = null;
  }

  onReturn(sheet: SheetInfo) {
    if (!this.isMine(sheet.id)) return;
    this.sheetReturned.emit(sheet);
    this.previewSheetId = null;
  }
}
