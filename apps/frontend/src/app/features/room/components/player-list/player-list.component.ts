import { Component, Input, Output, EventEmitter, signal, inject, OnInit, OnDestroy, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { iconoirGroup, iconoirChatBubble } from '@ng-icons/iconoir';
import { ChatPanelComponent } from '../chat-panel/chat-panel.component';
import { ChatService } from '@app/core/services/chat.service';
import { avatarColor, initials } from './avatar.util';

interface Player {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  isOnline: boolean;
  isReady: boolean;
  winCount: number;
  sheetCount?: number;
}

type TabType = 'players' | 'chat';

@Component({
  selector: 'app-player-list',
  standalone: true,
  imports: [CommonModule, ChatPanelComponent, NgIcon],
  viewProviders: [provideIcons({ iconoirGroup, iconoirChatBubble })],
  template: `
    <aside class="player-sidebar">
      <!-- Tab Headers: on tablet and desktop the chat has its own floating window instead -->
      @if (showChat) {
      <div class="tab-headers">
        <button
          type="button"
          class="tab-btn"
          [class.active]="activeTab() === 'players'"
          (click)="switchTab('players')"
        >
          <ng-icon name="iconoirGroup" class="tab-icon"></ng-icon>
          <span class="tab-label">Người chơi</span>
          <span class="tab-count">({{ players.length }})</span>
        </button>
        <button
          type="button"
          class="tab-btn"
          [class.active]="activeTab() === 'chat'"
          (click)="switchTab('chat')"
        >
          <ng-icon name="iconoirChatBubble" class="tab-icon"></ng-icon>
          <span class="tab-label">Chat</span>
          @if (chatService.hasUnread() && activeTab() !== 'chat') {
            <span class="unread-badge">{{ chatService.unreadCount() > 99 ? '99+' : chatService.unreadCount() }}</span>
          }
        </button>
      </div>

      }

      <!-- Tab Content -->
      <div class="tab-content">
        @if (activeTab() === 'players' || !showChat) {
          <div class="players-content">
            <h3 class="list-title">Trong phòng · {{ players.length }} người</h3>
            <!-- Current user (me) at top -->
            @if (mePlayer) {
              <ng-container *ngTemplateOutlet="row; context: { $implicit: mePlayer, me: true }"></ng-container>
            }
            @for (player of otherPlayers; track player.userId) {
              <ng-container *ngTemplateOutlet="row; context: { $implicit: player, me: false }"></ng-container>
            }
          </div>
        } @else {
          <app-chat-panel></app-chat-panel>
        }
      </div>
    </aside>

    <ng-template #row let-player let-me="me">
      <button type="button" class="player-item" [class.is-me]="me" [class.offline]="!player.isOnline" (click)="openProfile(player.userId)">
        <span class="player-avatar" [style.background-color]="avatarColor(player.userId)">
          @if (player.avatarUrl) {
            <img [src]="player.avatarUrl" alt="" />
          } @else {
            <span class="initials">{{ initials(player.displayName) }}</span>
          }
          <span class="status-dot" [class.online]="player.isOnline" [title]="player.isOnline ? 'Đang online' : 'Mất kết nối'"></span>
        </span>
        <span class="player-info">
          <span class="player-line">
            <span class="player-name">{{ player.displayName }}{{ me ? ' (Bạn)' : '' }}</span>
          </span>
          <span class="player-badges">
            @if (player.winCount > 0) {
              <span class="win-count-badge" [ngClass]="'rank-' + getRank(player.winCount)" title="Số ván thắng">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h4v3a4 4 0 0 1-4.3 4A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 7.3 12 4 4 0 0 1 3 8V5h4V3Zm-2 4v1a2 2 0 0 0 2 2V7H5Zm12 0v3a2 2 0 0 0 2-2V7h-2Z"/></svg>
                {{ player.winCount }}
              </span>
            }
            @if (player.userId === ownerId) {
              <span class="owner-badge">Chủ phòng</span>
            }
            @if (player.sheetCount && player.sheetCount > 0) {
              <span>{{ player.sheetCount }} tờ</span>
            } @else if (roomStatus === 'waiting') {
              <span>Đang chọn tờ</span>
            }
            @if (penalizedPlayers.has(player.userId)) {
              <span class="penalty-badge">Phạt</span>
            }
            @if (kinhClaimantIds.includes(player.userId)) {
              <span class="kinh-claim-badge">KINH - Đang soát vé</span>
            } @else if (nearWinPlayers.has(player.userId)) {
              <span class="near-win-badge">Đang đợi x{{ nearWinPlayers.get(player.userId) }}</span>
            }
          </span>
        </span>
        @if (roomStatus === 'waiting' && player.userId !== ownerId) {
          <span class="ready-state" [class.ready]="player.isReady">{{ player.isReady ? 'Sẵn sàng' : 'Chưa' }}</span>
        }
      </button>
    </ng-template>
  `,
  styles: [`
    .tab-label { white-space: nowrap; }
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
    }
    .player-sidebar {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      overflow: hidden;
      background: var(--paper);
      color: var(--ink);
    }

    /* Tab Headers */
    .tab-headers { display: flex; gap: 4px; background: var(--card); border-bottom: 1px solid var(--line); }
    .tab-btn {
      position: relative;
      display: flex;
      flex: 1;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 44px;
      padding: 8px;
      border-radius: 0;
      color: var(--muted);
      font-size: 13px;
    }
    .tab-btn.active { color: var(--red); box-shadow: inset 0 -3px 0 var(--red); }
    .tab-icon { display: flex; font-size: 18px; }
    .tab-count { font-size: 12px; }
    .unread-badge {
      min-width: 18px;
      padding: 1px 6px;
      border-radius: 10px;
      background: var(--red);
      color: var(--card);
      font-size: 11px;
      font-weight: 700;
      text-align: center;
    }

    /* Tab Content */
    .tab-content { display: flex; flex: 1; flex-direction: column; min-height: 0; overflow: hidden; }
    .players-content { display: flex; flex: 1; flex-direction: column; gap: 8px; min-height: 0; overflow-y: auto; padding: 12px; }
    .list-title { font-size: 14px; font-weight: 700; }

    /* Player rows */
    .player-item {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      gap: 10px;
      width: 100%;
      min-height: 56px;
      padding: 8px 10px;
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: var(--radius-card);
      color: var(--ink);
      text-align: left;
    }
    .player-item.is-me { border-color: var(--gold); background: var(--gold-soft); }
    .player-item.offline { opacity: 0.55; }
    .player-avatar {
      position: relative;
      display: flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      border-radius: 50%;
    }
    .player-avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
    .initials { color: var(--card); font-size: 13px; font-weight: 700; }
    .status-dot {
      position: absolute;
      right: -1px;
      bottom: -1px;
      width: 11px;
      height: 11px;
      border: 2px solid var(--card);
      border-radius: 50%;
      background: var(--muted);
    }
    .status-dot.online { background: #2e9e4f; }
    .player-info { display: flex; flex: 1; flex-direction: column; min-width: 0; }
    .player-line { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .player-name { min-width: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; font-size: 14px; line-height: 1.3; font-weight: 700; }
    .player-badges { display: flex; flex-wrap: wrap; gap: 2px 8px; font-size: 12px; font-weight: 400; color: var(--muted); }
    .owner-badge { font-weight: 600; }
    .penalty-badge { color: var(--red); font-weight: 700; }
    .near-win-badge { color: #8a5a00; font-weight: 700; }
    .kinh-claim-badge { color: var(--red); font-weight: 700; animation: blink 1s ease-in-out infinite; }
    .ready-state { flex-shrink: 0; font-size: 13px; color: var(--muted); }
    .ready-state.ready { color: var(--green); font-weight: 700; }
    @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }

    .win-count-badge {
      display: inline-flex;
      flex-shrink: 0;
      align-items: center;
      gap: 3px;
      padding: 0 6px;
      border: 1px solid currentColor;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 700;
    }
    .win-count-badge svg { width: 11px; height: 11px; fill: currentColor; }
    .rank-iron { color: #6b6b6b; }
    .rank-bronze { color: #8c5320; }
    .rank-silver { color: #5f6b73; }
    .rank-gold { color: #8a6d00; }
    .rank-diamond { color: #1f6f8b; }

    /* Room for the sidebar expand button placed over the top right corner */
    @media (min-width: 768px) {
      .players-content { padding-bottom: 80px; }
    }
  `],
})
export class PlayerListComponent implements OnInit, OnDestroy, OnChanges {
  @Input() players: Player[] = [];
  @Input() ownerId: number | null = null;
  @Input() currentUserId: number | null = null;
  @Input() penalizedPlayers: Set<number> = new Set();
  @Input() nearWinPlayers: Map<number, number> = new Map();
  @Input() kinhClaimantIds: number[] = [];
  @Input() roomStatus: 'waiting' | 'playing' = 'waiting';
  @Input() isSheetOpen = false;
  @Input() showChat = true;
  @Output() playerClick = new EventEmitter<number>();

  chatService = inject(ChatService);
  readonly avatarColor = avatarColor;
  readonly initials = initials;

  activeTab = signal<TabType>('players');

  ngOnInit(): void {
    // Mark panel as closed initially
    this.chatService.closePanel();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['showChat'] && !this.showChat) {
      this.activeTab.set('players');
    }
    // When sheet opens and chat tab is active, mark panel as open
    if (changes['isSheetOpen'] && this.isSheetOpen && this.activeTab() === 'chat') {
      this.chatService.openPanel();
    }
  }

  ngOnDestroy(): void {
    this.chatService.closePanel();
  }

  switchTab(tab: TabType): void {
    this.activeTab.set(tab);
    if (tab === 'chat') {
      this.chatService.openPanel();
    } else {
      this.chatService.closePanel();
    }
  }

  get mePlayer(): Player | undefined {
    return this.players.find(p => p.userId === this.currentUserId);
  }

  get otherPlayers(): Player[] {
    return this.players.filter(p => p.userId !== this.currentUserId);
  }

  getRank(winCount: number): string {
    if (winCount >= 151) return 'diamond';
    if (winCount >= 61) return 'gold';
    if (winCount >= 26) return 'silver';
    if (winCount >= 11) return 'bronze';
    return 'iron';
  }

  openProfile(userId: number): void {
    this.playerClick.emit(userId);
  }
}
