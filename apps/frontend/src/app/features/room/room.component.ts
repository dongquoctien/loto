import { Component, OnInit, OnDestroy, signal, computed, effect, inject, HostListener, ViewChild, afterNextRender, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subject, takeUntil, distinctUntilChanged } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  iconoirSoundHigh,
  iconoirSoundOff,
  iconoirAppleImac2021,
  iconoirEditPencil,
  iconoirGroup,
  iconoirGoogleHome,
  iconoirEye,
  iconoirSettings,
  iconoirPause,
  iconoirChatBubble,
} from '@ng-icons/iconoir';
import { SocketService } from '../../core/services/socket.service';
import { AuthService } from '../../core/services/auth.service';
import { AudioService } from '../../core/services/audio.service';
import { YoutubePlayerService } from '../../core/services/youtube-player.service';
import { ChatService } from '../../core/services/chat.service';
import { ReportService } from '../../core/services/report.service';
import { checkAllWins, getWaitingNumbers, TicketData as SharedTicketData } from '@loto/shared';
import { environment } from '../../../environments/environment';

import { KinhClaimOverlayItem, KinhVerifyClaimItem, ChallengeParticipant, ChallengeResultPayload, SettlementPayment } from '@loto/shared';
import { TicketDisplayComponent } from './components/ticket-display/ticket-display.component';
import { SheetDisplayComponent } from './components/sheet-display/sheet-display.component';
import { SheetSelectorComponent } from './components/sheet-selector/sheet-selector.component';
import { CalledNumbersHeaderComponent } from './components/called-numbers-header/called-numbers-header.component';
import { GameControlsComponent } from './components/game-controls/game-controls.component';
import { KinhButtonComponent } from './components/kinh-button/kinh-button.component';
import * as QRCode from 'qrcode';
import { RoomFunComponent } from './components/room-fun/room-fun.component';
import { LeaderboardDialogComponent } from '../../core/components/leaderboard-dialog.component';
import { WinnerOverlayComponent, PaymentReportItem } from './components/winner-overlay/winner-overlay.component';
import { PlayerListComponent } from './components/player-list/player-list.component';
import { PlayerProfilePopupComponent } from './components/player-profile-popup/player-profile-popup.component';
import { KinhClaimOverlayComponent } from './components/kinh-claim-overlay/kinh-claim-overlay.component';
import { ChallengeOverlayComponent } from './components/challenge-overlay/challenge-overlay.component';
import { ReportDialogComponent } from './components/report-dialog/report-dialog.component';

import { avatarColor, initials } from './components/player-list/avatar.util';
import { CallerStageComponent } from './components/caller-stage/caller-stage.component';
import { PlayAssistComponent } from './components/play-assist/play-assist.component';

interface RoomData {
  id: number;
  roomCode: string;
  name: string;
  ownerId: number;
  callMode: string;
  callVoice: string;
  autoCallInterval: number;
  pricePerSheet: number;
  winHorizontal: boolean;
  winVertical: boolean;
  winDiagonal: boolean;
  allowHandsFree: boolean;
  backgroundMusicUrl: string | null;
  status: string;
}

interface Player {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  isOnline: boolean;
  isReady: boolean;
  winCount: number;
}

interface TicketData {
  id: number;
  ticketNumber: number;
  colorGroup: string;
  rows: (number | null)[][];
}

interface SheetInfo {
  id: number;
  sheetNumber: number;
  colorGroup: string;
  tickets: TicketData[];
}
import { ChatFloatsComponent } from './components/chat-floats/chat-floats.component';
import { ChatFabComponent } from './components/chat-fab/chat-fab.component';
import { NoticeService } from '../../core/services/notice.service';

@Component({
  selector: 'app-room',
  standalone: true,
  imports: [
    ChatFloatsComponent,
    ChatFabComponent,
    CommonModule,
    FormsModule,
    NgIcon,
    TicketDisplayComponent,
    SheetDisplayComponent,
    SheetSelectorComponent,
    CalledNumbersHeaderComponent,
    GameControlsComponent,
    KinhButtonComponent,
    WinnerOverlayComponent,
    PlayerListComponent,
    PlayerProfilePopupComponent,
    KinhClaimOverlayComponent,
    ChallengeOverlayComponent,
    ReportDialogComponent,
    CallerStageComponent,
    PlayAssistComponent,
    RoomFunComponent,
    LeaderboardDialogComponent,
  ],
  viewProviders: [
    provideIcons({
      iconoirSoundHigh,
      iconoirSoundOff,
      iconoirAppleImac2021,
      iconoirEditPencil,
      iconoirGroup,
      iconoirGoogleHome,
      iconoirEye,
      iconoirSettings,
      iconoirPause,
      iconoirChatBubble,
    }),
  ],
  template: `
    <div class="room-container" [class.has-bar]="!!room()">
      <!-- Password Dialog -->
      @if (showPasswordDialog()) {
        <div class="t-overlay">
          <div class="t-dialog dlg" role="dialog" aria-modal="true">
            <h3 class="t-title">Phòng Yêu Cầu Mật Khẩu</h3>
            <p>Nhập mật khẩu để vào phòng</p>
            <input
              type="password"
              [(ngModel)]="roomPassword"
              placeholder="Mật khẩu"
              (keyup.enter)="submitPassword()"
              autocomplete="new-password"
              autofocus
            />
            @if (passwordError()) {
              <p class="password-error">{{ passwordError() }}</p>
            }
            <button class="t-btn" (click)="submitPassword()" [disabled]="!roomPassword">Vào Phòng</button>
            <button class="t-btn ghost" (click)="cancelPasswordDialog()">Hủy</button>
          </div>
        </div>
      }

      @if (!room() && !showPasswordDialog()) {
        <div class="loading">
          <div class="spinner"></div>
          <p>Đang kết nối phòng...</p>
          <button type="button" class="t-btn ghost back-lobby" (click)="goLobby()">Về sảnh</button>
        </div>
      } @else if (room()) {
        <!-- Audio Suspended Banner -->
        @if (audioSuspended() && soundEnabled()) {
          <button type="button" class="audio-suspended-banner" (click)="resumeAudio()">
            <ng-icon name="iconoirSoundOff"></ng-icon>
            <span>Chạm để bật tiếng</span>
          </button>
        }

        <!-- Sticky Top Area -->
        <div class="sticky-top">
          <header class="room-header" [class.playing]="showCallerStage()" [class.preparing]="gameStatus() === 'preparing'">
            @if (!isGameInProgress()) {
              <button class="hbtn back" (click)="showLeaveConfirm()" title="Rời phòng" aria-label="Rời phòng">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>
              </button>
            }
            <h2 class="t-title">{{ room()?.name }}</h2>
            <button type="button" class="room-code t-num" (click)="copyRoomCode()" title="Bấm để sao chép">
              {{ room()?.roomCode }}
              @if (copiedRoomCode()) {
                <span class="copied-tooltip">Đã chép</span>
              }
            </button>
            <span class="spacer"></span>
            @if (showCallerStage()) {
              <span class="pill t-num count">
                {{ calledNumbers().length }}/90
                @if (totalKinhPrize() > 0) {
                  <small>{{ totalKinhPrize() | number:'1.0-0' }}đ</small>
                }
              </span>
              @if (totalKinhPrize() > 0) {
                <span class="pill t-num prize">THƯỞNG {{ totalKinhPrize() | number:'1.0-0' }}đ</span>
              }
            } @else {
              <span class="price" [class.with-prize]="totalKinhPrize() > 0">
                @if (isOwner()) { <b>Chủ phòng</b> · }
                {{ room()?.pricePerSheet | number:'1.0-0' }}đ / tờ
              </span>
              @if (totalKinhPrize() > 0) {
                <span class="pill t-num prize">THƯỞNG {{ totalKinhPrize() | number:'1.0-0' }}đ</span>
              }
            }
            @if (room()?.allowHandsFree && myTickets().length > 0 && showCallerStage()) {
              <button class="hbtn hands" [class.on]="handsFreeMode()" [attr.aria-pressed]="handsFreeMode()" (click)="toggleHandsFree()" [title]="handsFreeMode() ? 'Rảnh tay' : 'Thủ công'">
                <ng-icon [name]="handsFreeMode() ? 'iconoirAppleImac2021' : 'iconoirEditPencil'"></ng-icon>
                <span class="btn-text">{{ handsFreeMode() ? 'Rảnh Tay' : 'Thủ Công' }}</span>
              </button>
            }
            @if (room()?.backgroundMusicUrl && youtubePlayerService.isLoaded() && gameStatus() === 'preparing') {
              <button class="hbtn" (click)="toggleBgMusic()" title="Nhạc nền" aria-label="Nhạc nền">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="6" cy="18" r="3"/>
                  <path d="M9 18V5l8-3v13"/>
                  <circle cx="17" cy="15" r="3"/>
                  @if (bgMusicMuted()) {
                    <line x1="2" y1="2" x2="22" y2="22" stroke-width="2.5"/>
                  }
                </svg>
              </button>
            }
            @if (gameStatus() !== 'preparing' && gameStatus() !== 'finished') {
              <button class="hbtn" (click)="toggleSound()" title="Âm thanh game" aria-label="Âm thanh game">
                <ng-icon [name]="soundEnabled() ? 'iconoirSoundHigh' : 'iconoirSoundOff'"></ng-icon>
              </button>
            }
            @if (wideScreen() && chatService.fabHidden()) {
              <button class="hbtn" (click)="chatService.setFabHidden(false)" aria-label="Hiện nút chat">Chat{{ chatService.unreadCount() ? ' · ' + chatService.unreadCount() : '' }}</button>
            }
            <button class="hbtn book" [class.has-due]="hasDue()" (click)="openReportDialog()" title="Báo cáo thống kê">Sổ</button>
          </header>

          <!-- Full call history: after a game, and while the owner checks a claim -->
          @if (showHistoryStrip()) {
            <app-called-numbers-header
              [calledNumbers]="calledNumbers()"
              [lastCalled]="lastCalledNumber()"
              [highlightNumber]="highlightCalledNumber()"
              [showBall]="!showCallerStage()">
            </app-called-numbers-header>
          }
        </div>

        <!-- Main Body -->
        <div class="room-body"
             [class.has-side]="showCallerStage() || gameStatus() === 'preparing'"
             [class.full-stage]="showCallerStage() && myTickets().length === 0">
          @if (showCallerStage()) {
            <div class="people-strip">
              @for (p of playerChips(); track p.userId) {
                <button type="button" class="chip" [class.idle]="!p.waiting" [class.offline]="!p.isOnline" (click)="showWaitingList.set(true)">
                  <span class="ava" [style.background]="avatarColor(p.userId)">
                    @if (p.avatarUrl) { <img [src]="p.avatarUrl" alt="" /> } @else { {{ initials(p.displayName) }} }
                    @if (p.waiting) { <span class="badge t-num">×{{ p.waiting }}</span> }
                  </span>
                  <span class="chip-name">{{ p.me ? 'Bạn' : p.displayName }}</span>
                </button>
              }
            </div>
          }

          @if (showCallerStage()) {
            <div class="side-col stage-col" [class.pinned]="myTickets().length > 0 && !showHistoryStrip()">
              <app-caller-stage
                [calledNumbers]="calledNumbers()"
                [lastCalled]="lastCalledNumber()"
                [openByDefault]="myTickets().length === 0">
                <!-- Host who also plays (phone / portrait tablet): call without opening "Quản lý" -->
                @if (showHostCall()) {
                  <div class="host-call">
                    @if (autoCallEnabled()) {
                      <span class="auto-state">Đang tự kêu {{ room()?.autoCallInterval ?? 5 }}s</span>
                      <button type="button" class="host-call-stop" [disabled]="!synced()" (click)="onToggleAutoCall(false)">Tắt tự kêu</button>
                    } @else {
                      <button type="button" class="host-call-btn" [disabled]="!synced()" (click)="callNumber()">Kêu số</button>
                    }
                  </div>
                }
              </app-caller-stage>
              @if (isOwner() && myTickets().length === 0) {
                <div class="stage-controls">
                  <app-game-controls
                    [gameStatus]="gameStatus()"
                    [callMode]="room()?.callMode ?? 'auto'"
                    [autoCallEnabled]="autoCallEnabled()"
                    [autoCallInterval]="room()?.autoCallInterval ?? 5"
                    [kinhClaims]="verifyClaims()"
                    (startGame)="startGame()"
                    (callNumber)="callNumber()"
                    (toggleAutoCall)="onToggleAutoCall($event)"
                    (approveKinh)="approveKinh($event)"
                    (rejectKinh)="rejectKinh($event)"
                    (startChallenge)="startChallenge()"
                    (resetGame)="resetGame()"
                    (pauseGame)="pauseGame()"
                    (resumeGame)="resumeGame()">
                  </app-game-controls>
                </div>
              }
            </div>
          } @else if (gameStatus() === 'preparing') {
            <div class="side-col lobby-col">
              <div class="invite-card t-card">
                @if (inviteQr()) {
                  <img class="invite-qr" [src]="inviteQr()" alt="Mã QR mời vào phòng" />
                }
                <span class="label">Mã phòng</span>
                <button type="button" class="invite-code t-num" (click)="copyRoomCode()">{{ room()?.roomCode }}</button>
                <button type="button" class="t-btn gold" (click)="copyInviteLink()">Chép link mời</button>
                <span class="invite-price">
                  @if (isOwner()) { <b>Chủ phòng</b> · }
                  {{ room()?.pricePerSheet | number:'1.0-0' }}đ / tờ
                </span>
              </div>
              <div class="roster">
                <h3>
                  Trong phòng · {{ players().length }} người
                  @if (totalKinhPrize() > 0) {
                    · Thưởng {{ totalKinhPrize() | number:'1.0-0' }}đ
                  }
                </h3>
                <div class="roster-list">
                  @for (p of playersWithSheetCounts(); track p.userId) {
                    <button type="button" class="roster-row t-card" [class.offline]="!p.isOnline" (click)="openPlayerProfile(p.userId)">
                      <span class="ava" [style.background]="avatarColor(p.userId)">
                        @if (p.avatarUrl) { <img [src]="p.avatarUrl" alt="" /> } @else { {{ initials(p.displayName) }} }
                      </span>
                      <span class="who">
                        <strong>{{ p.displayName }}</strong>
                        <small>{{ p.sheetCount ? p.sheetCount + ' tờ' : 'Đang chọn tờ' }}</small>
                      </span>
                      <span class="state" [class.ok]="p.isReady">
                        {{ p.userId === room()?.ownerId ? 'Chủ phòng' : p.isReady ? 'Sẵn sàng' : 'Chưa' }}
                      </span>
                    </button>
                  }
                </div>
              </div>
            </div>
          }

          <!-- Game Area -->
          <div class="game-area">
            <app-room-fun [gameStatus]="gameStatus()" [players]="players()" [currentUserId]="currentUserId()" [roomCode]="room()!.roomCode"></app-room-fun>

            @if (gameStatus() === 'preparing') {
              <div class="prep-guide t-card">
                <strong class="t-title">{{ prepTitle() }}</strong>
                <span>{{ prepHint() }}</span>
                @if (sessionId() && freeSheetCount() > 0) {
                  <button type="button" class="t-btn outline" (click)="quickPick()">
                    {{ mySheets().length ? 'Lấy thêm 1 tờ' : 'Chọn tờ cho tôi' }}
                  </button>
                }
              </div>
            }

            @if ((gameStatus() === 'active' || canLateKinh()) && !isPenalized() && myTickets().length > 0) {
              <app-play-assist
                [waiting]="waitingNumbers()"
                [detail]="waitingDetail()"
                [missed]="missedCount()"
                [hint]="hintEnabled()"
                (hintToggle)="toggleHint()">
              </app-play-assist>
            }

            @if (isPenalized()) {
              <div class="notice danger">
                <img src="/stickers/tet/xui-qua.svg" alt="" />
                <span>Bạn đã bị phạt vì hô Kinh sai. Bạn sẽ phải trả tiền khi có người thắng.</span>
              </div>
            }

            @if (gameStatus() === 'paused' && !isOwner()) {
              <div class="notice">
                <ng-icon name="iconoirPause"></ng-icon>
                <span>Game đang tạm dừng. Đợi chủ phòng tiếp tục...</span>
              </div>
            }

            @if (gameStatus() === 'preparing') {
              <app-sheet-selector
                [sheets]="availableSheets()"
                [takenSheets]="takenSheets()"
                [players]="players()"
                [currentUserId]="currentUserId()"
                [canPurchase]="!!sessionId()"
                (sheetSelected)="purchaseSheet($event)"
                (sheetReturned)="returnSheet($event)">
              </app-sheet-selector>
            }

            <!-- My Sheets (grouped tickets) -->
            @if (mySheets().length > 0) {
              <div class="sheets-grid" [class.single]="mySheets().length === 1">
                @for (sheet of mySheets(); track sheet.id) {
                  <app-sheet-display
                    [sheet]="sheet"
                    [ownerName]="ownerDisplayName()"
                    [calledNumbers]="calledNumbers()"
                    [markedCells]="markedCells()"
                    [interactive]="gameStatus() === 'active' || canLateKinh()"
                    [winHighlightCells]="winHighlightCells()"
                    [showHints]="hintEnabled()"
                    [waitingNumbers]="waitingNumbers()"
                    (cellClicked)="onCellClicked($event)">
                  </app-sheet-display>
                }
              </div>
            }

            <!-- Kinh Button (desktop inline) -->
            @if ((gameStatus() === 'active' || canLateKinh()) && !isPenalized() && myTickets().length > 0) {
              <div class="inline-kinh">
                <app-kinh-button
                  [ownedTickets]="myTickets()"
                  [calledNumbers]="calledNumbers()"
                  [markedCells]="markedCells()"
                  [winHorizontal]="room()?.winHorizontal ?? true"
                  [winVertical]="room()?.winVertical ?? false"
                  [winDiagonal]="room()?.winDiagonal ?? false"
                  [disabled]="!synced()"
                  (kinhClaimed)="onKinhClaimed($event)">
                </app-kinh-button>
              </div>
            }

            <!-- Owner: reopen the ticket check after closing it -->
            @if (isOwner() && gameStatus() === 'paused_for_kinh' && verifyClaims().length > 0) {
              <button type="button" class="t-btn verify-open-btn" (click)="showVerifyDialog.set(true)">Xem vé cần dò</button>
            }

            <!-- Idle / status states for non-owners -->
            @if (!isOwner()) {
              @if (!sessionId()) {
                <div class="idle-state">
                  <img src="/stickers/tet/cung-hy.svg" alt="" />
                  <h3 class="t-title">Sẵn Sàng Chơi</h3>
                  <p>Đợi chủ phòng bắt đầu ván mới...</p>
                  <small>Khi ván bắt đầu, bạn sẽ chọn tờ vé và tham gia ngay!</small>
                </div>
              } @else if (gameStatus() === 'finished') {
                @if (myTickets().length === 0) {
                  <div class="idle-state">
                    <img src="/stickers/tet/nam-moi.svg" alt="" />
                    <h3 class="t-title">Ván Đã Kết Thúc</h3>
                    <p>Đợi chủ phòng bắt đầu ván mới...</p>
                    <small>Vui lòng chờ trong giây lát, ván mới sẽ bắt đầu sớm thôi!</small>
                  </div>
                } @else {
                  <div class="notice">
                    <ng-icon name="iconoirGoogleHome"></ng-icon>
                    <span>Ván đã kết thúc. Đợi chủ phòng bắt đầu ván mới...</span>
                  </div>
                }
              } @else if (gameStatus() !== 'preparing' && myTickets().length === 0) {
                <div class="notice">
                  <ng-icon name="iconoirEye"></ng-icon>
                  <span><b>Đang theo dõi.</b> Ván đang diễn ra, bạn chưa có vé. Hãy đợi ván tiếp theo nhé!</span>
                </div>
              }
            }
          </div>

          <!-- Desktop Sidebar (Controls + Ready + Player List) -->
          <div class="desktop-sidebar">
            @if (isOwner()) {
              <div class="inline-controls">
                <app-game-controls
                  [gameStatus]="gameStatus()"
                  [callMode]="room()?.callMode ?? 'auto'"
                  [autoCallEnabled]="autoCallEnabled()"
                  [autoCallInterval]="room()?.autoCallInterval ?? 5"
                  [kinhClaims]="verifyClaims()"
                  (startGame)="startGame()"
                  (callNumber)="callNumber()"
                  (toggleAutoCall)="onToggleAutoCall($event)"
                  (approveKinh)="approveKinh($event)"
                  (rejectKinh)="rejectKinh($event)"
                  (startChallenge)="startChallenge()"
                  (resetGame)="resetGame()"
                  (pauseGame)="pauseGame()"
                  (resumeGame)="resumeGame()">
                </app-game-controls>
              </div>
            }

            @if (gameStatus() === 'preparing' && !isOwner() && myTickets().length > 0) {
              <button class="t-btn ready-btn" [class.gold]="isCurrentUserReady()" (click)="toggleReady()">
                {{ isCurrentUserReady() ? 'Đã sẵn sàng' : 'Sẵn sàng' }}
              </button>
            }

            <div class="desktop-player-list">
              @if (showCallerStage()) {
                <div class="waiting-pills">
                  @for (p of playerChips(); track p.userId) {
                    <button type="button" (click)="showWaitingList.set(true)">
                      {{ p.me ? 'Bạn' : p.displayName }}{{ p.waiting ? ' ×' + p.waiting : ' · ' + p.sheetCount + ' tờ' }}
                    </button>
                  }
                </div>
              }
              <app-player-list
                [players]="playersWithSheetCounts()"
                [ownerId]="room()?.ownerId ?? null"
                [currentUserId]="currentUserId()"
                [penalizedPlayers]="penalizedPlayersSet()"
                [nearWinPlayers]="nearWinPlayers()"
                [kinhClaimantIds]="kinhClaimantUserIds()"
                [roomStatus]="gameStatus() === 'preparing' ? 'waiting' : 'playing'"
                [showChat]="false"
                (playerClick)="openPlayerProfile($event)">
              </app-player-list>
            </div>
          </div>
        </div>

        @if (!synced()) {
          <div class="offline-banner" role="status">
            <strong>Đang kết nối lại...</strong>
            <span>Tạm khóa KINH và chat. Vé và số đã đánh vẫn được giữ.</span>
          </div>
        }

        @if (room(); as r) {
          <app-chat-floats
            [roomCode]="r.roomCode"
            [myId]="currentUserId()"
            [max]="gameStatus() === 'preparing' || gameStatus() === 'finished' ? 3 : 2"
            [colorOf]="floatColor"
            (open)="openPlayerTab('chat')">
          </app-chat-floats>
        }

        @if (wideScreen() && room(); as r) {
          <app-chat-fab
            [roomCode]="r.roomCode"
            [myId]="currentUserId()"
            [blocked]="!!winnerInfo()"
            [layoutKey]="gameStatus() + ':' + mySheets().length + ':' + isOwner()">
          </app-chat-fab>
        }

        <!-- Mobile Bottom Bar -->
        <div class="mobile-bottom-bar">
          <button class="bar-btn bar-chat" (click)="openPlayerTab('chat')">
            <span class="bar-ico">
              <ng-icon name="iconoirChatBubble"></ng-icon>
              @if (chatService.hasUnread()) {
                <span class="unread-badge">{{ chatService.unreadCount() > 99 ? '99+' : chatService.unreadCount() }}</span>
              }
            </span>
            <span>Chat</span>
          </button>
          @if (gameStatus() === 'preparing' && !isOwner() && myTickets().length > 0) {
            <button class="t-btn bar-main" [class.gold]="isCurrentUserReady()" (click)="toggleReady()">
              {{ isCurrentUserReady() ? 'Đã sẵn sàng' : 'Sẵn sàng' }}
            </button>
          }
          @if (gameStatus() === 'preparing' && isOwner()) {
            <button class="t-btn bar-main bar-start" (click)="startGame()">Bắt đầu ván<small>{{ readyCount().ready }}/{{ readyCount().total }} sẵn sàng</small></button>
          }
          @if ((gameStatus() === 'active' || canLateKinh()) && !isPenalized() && myTickets().length > 0) {
            <div class="bar-kinh">
              <app-kinh-button
                [ownedTickets]="myTickets()"
                [calledNumbers]="calledNumbers()"
                [markedCells]="markedCells()"
                [winHorizontal]="room()?.winHorizontal ?? true"
                [winVertical]="room()?.winVertical ?? false"
                [winDiagonal]="room()?.winDiagonal ?? false"
                [disabled]="!synced()"
                (kinhClaimed)="onKinhClaimed($event)">
              </app-kinh-button>
            </div>
          }
          <button class="bar-btn" (click)="openPlayerTab('players')">
            <ng-icon name="iconoirGroup"></ng-icon>
            <span>{{ players().length }} người</span>
          </button>
          @if (isOwner()) {
            <button class="bar-btn" (click)="openSheet('controls')">
              <ng-icon name="iconoirSettings"></ng-icon>
              <span>Quản lý</span>
            </button>
          }
        </div>

        <!-- Player Sheet (mobile) -->
        <div class="sheet-backdrop" [class.open]="showPlayerSheet()" (click)="closePlayerSheet()">
          <div class="sheet-panel tall" (click)="$event.stopPropagation()">
            <div class="sheet-handle"></div>
            <app-player-list
              #sheetList
              [players]="playersWithSheetCounts()"
              [ownerId]="room()?.ownerId ?? null"
              [currentUserId]="currentUserId()"
              [penalizedPlayers]="penalizedPlayersSet()"
              [nearWinPlayers]="nearWinPlayers()"
              [kinhClaimantIds]="kinhClaimantUserIds()"
              [roomStatus]="gameStatus() === 'preparing' ? 'waiting' : 'playing'"
              [isSheetOpen]="showPlayerSheet()"
              [showChat]="!wideScreen()"
              (playerClick)="openPlayerProfile($event)">
            </app-player-list>
          </div>
        </div>

        <!-- Controls Sheet (mobile, owner only) -->
        @if (isOwner()) {
          <div class="sheet-backdrop" [class.open]="showControlsSheet()" (click)="showControlsSheet.set(false)">
            <div class="sheet-panel" (click)="$event.stopPropagation()">
              <div class="sheet-handle"></div>
              <app-game-controls
                [gameStatus]="gameStatus()"
                [callMode]="room()?.callMode ?? 'auto'"
                [autoCallEnabled]="autoCallEnabled()"
                [autoCallInterval]="room()?.autoCallInterval ?? 5"
                [kinhClaims]="verifyClaims()"
                (startGame)="startGame()"
                (callNumber)="callNumber()"
                (toggleAutoCall)="onToggleAutoCall($event)"
                (approveKinh)="approveKinh($event)"
                (rejectKinh)="rejectKinh($event)"
                (startChallenge)="startChallenge()"
                (resetGame)="resetGame()"
                (pauseGame)="pauseGame()"
                (resumeGame)="resumeGame()">
              </app-game-controls>
            </div>
          </div>
        }

        <!-- Who is waiting -->
        @if (showWaitingList()) {
          <div class="t-overlay" (click)="showWaitingList.set(false)">
            <div class="t-dialog" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
              <h3 class="t-title center">Ai đang đợi?</h3>
              @for (p of waitingList(); track p.userId) {
                <div class="wait-row" [class.me]="p.me">
                  <span class="ava" [style.background]="avatarColor(p.userId)">
                    @if (p.avatarUrl) { <img [src]="p.avatarUrl" alt="" /> } @else { {{ initials(p.displayName) }} }
                  </span>
                  <span class="who">
                    <strong>{{ p.me ? 'Bạn' : p.displayName }}</strong>
                    <small>{{ p.waiting ? 'Đang đợi ' + p.waiting + ' số' : 'Chưa đợi' }}</small>
                  </span>
                  @if (p.waiting) { <span class="pill t-num">×{{ p.waiting }}</span> }
                </div>
              }
              @if (odds(); as o) {
                <h4 class="t-title center odds-title">Số kế tiếp, ai dễ Kinh?</h4>
                @for (p of o.players; track p.userId) {
                  <div class="odds-row">
                    <span class="odds-name">{{ p.me ? 'Bạn' : p.displayName }}</span>
                    <span class="odds-bar"><i [style.width.%]="p.share"></i></span>
                    <b class="t-num">{{ p.percent }}%</b>
                  </div>
                }
                <div class="odds-any">Có người Kinh ngay: <b class="t-num">{{ o.anyone }}%</b></div>
                <p class="center muted">Tính trên {{ o.remaining }} số còn lại. Số nào cũng có cơ hội ra như nhau.</p>
              }
              <p class="center muted">Số của người khác được giấu, chỉ thấy đợi mấy số</p>
              <button class="t-btn ghost" (click)="showWaitingList.set(false)">Đóng</button>
            </div>
          </div>
        }
      }

      @if (paymentNotices().length > 0) {
        <div class="pay-stack">
          @for (notice of paymentNotices().slice(0, 3); track notice.id + notice.status) {
            <div class="pay-notice" role="alert">
              <img src="/stickers/tet/li-xi.svg" alt="" />
              <div class="pay-text">
                <strong>{{ noticeTitle(notice) }}</strong>
                <span>{{ noticeText(notice) }}</span>
              </div>
              <div class="pay-acts">
                @if (notice.status === 'pending') {
                  <button type="button" class="pay-yes" (click)="answerNotice(notice, 'confirm')">Đã nhận</button>
                }
                <button type="button" class="pay-close" aria-label="Ẩn thông báo" (click)="dropNotice(notice.id)">✕</button>
              </div>
              <i class="pay-timer" [class.long]="notice.status === 'pending'" (animationend)="dropNotice(notice.id)"></i>
            </div>
          }
          @if (paymentNotices().length > 3) {
            <button type="button" class="pay-more" (click)="openLedgerFromNotice()">
              Còn {{ paymentNotices().length - 3 }} thông báo nữa · Xem sổ
            </button>
          }
        </div>
      }

      @if (toastMessage()) {
        <div class="app-toast" role="alert">{{ toastMessage() }}</div>
      }

      @if (showResetDialog()) {
        <div class="t-overlay" (click)="showResetDialog.set(false)">
          <div class="t-dialog dlg" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
            <img src="/stickers/tet/tuc.svg" alt="" />
            <h3 class="t-title">Hủy ván đang chơi?</h3>
            <p>Mọi số đã kêu và tờ đã mua của ván này sẽ bị xóa.</p>
            <button class="t-btn" (click)="showResetDialog.set(false)">Chơi tiếp</button>
            <button class="t-btn ghost danger-text" (click)="confirmReset()">Hủy ván</button>
          </div>
        </div>
      }

      <!-- Someone is waiting: loud, short, and never blocks taps -->
      @if (nearWinToasts()[0]; as toast) {
        @for (id of [toast.id]; track id) {
          <div class="wait-dim" aria-hidden="true">
            <svg viewBox="-50 -50 100 100" preserveAspectRatio="xMidYMid slice">
              <g>
                @for (a of rayAngles; track a) {
                  <path d="M0 0L-9 -100H9Z" [attr.transform]="'rotate(' + a + ')'"/>
                }
              </g>
            </svg>
          </div>
          <div class="wait-alert" role="status" aria-live="assertive">
            <span class="ava" [style.background]="avatarColor(toast.userId)">
              @if (toast.avatarUrl) { <img [src]="toast.avatarUrl" alt="" /> } @else { {{ initials(toast.displayName) }} }
            </span>
            <strong class="t-title name">{{ toast.displayName }}</strong>
            <strong class="t-title shout">ĐANG ĐỢI!</strong>
            <span class="t-num times">×{{ toast.nearWinCount }}</span>
            <span>Cả phòng nín thở...</span>
          </div>
        }
      }

      <!-- Kinh Claim Overlay (non-owner players) -->
      @if (kinhClaims().length > 0 && !isOwner() && !challengeActive()) {
        @if (!claimPeek()) {
          <app-kinh-claim-overlay [claims]="kinhClaims()" [canClaim]="canLateKinh()" (peek)="claimPeek.set(true)">
            @if (canLateKinh()) {
              <app-kinh-button
                [ownedTickets]="myTickets()"
                [calledNumbers]="calledNumbers()"
                [markedCells]="markedCells()"
                [winHorizontal]="room()?.winHorizontal ?? true"
                [winVertical]="room()?.winVertical ?? false"
                [winDiagonal]="room()?.winDiagonal ?? false"
                [disabled]="!synced()"
                (kinhClaimed)="onKinhClaimed($event)">
              </app-kinh-button>
            }
          </app-kinh-claim-overlay>
        } @else {
          <button type="button" class="peek-bar" (click)="claimPeek.set(false)">
            {{ kinhClaims()[0].displayName }} đang chờ dò · bạn trúng thì bấm KINH · Xem lại
          </button>
        }
      }

      <!-- Challenge Overlay -->
      @if (challengeActive()) {
        <app-challenge-overlay
          [cards]="challengeCards()"
          [participants]="challengeParticipants()"
          [myPick]="challengeMyPick()"
          [result]="challengeResult()"
          [isParticipant]="isChallengeParticipant()"
          [timeoutSeconds]="challengeTimeoutSeconds()"
          (cardPicked)="onChallengeCardPicked($event)">
        </app-challenge-overlay>
      }

      <!-- Ticket check (owner only): claimed tickets with the verdict buttons always in view -->
      @if (showVerifyDialog() && isOwner() && gameStatus() === 'paused_for_kinh' && verifyClaims().length > 0 && !challengeActive()) {
        <div class="t-overlay">
          <div class="t-dialog verify-dialog" role="dialog" aria-modal="true" aria-labelledby="verify-title">
            <h3 id="verify-title" class="t-title">Có người Hô KINH!</h3>
            <div class="verify-body">
              @for (vc of verifyClaims(); track vc.userId) {
                <div class="verify-ticket-section">
                  <h4>{{ vc.displayName }} · {{ getWinTypeLabel(vc.winType) }}</h4>
                  <p class="verdict" [class.bad]="!vc.preValidated">Hệ thống: {{ vc.preValidated ? 'vé đúng' : 'vé sai' }}</p>
                  <app-ticket-display
                    [ticket]="vc.ticket"
                    [calledNumbers]="calledNumbers()"
                    [markedCells]="buildVerifyMarkedCells(vc)"
                    [interactive]="false"
                    [winHighlightCells]="buildVerifyWinCells(vc)"
                    (numberLookup)="onNumberLookup($event)">
                  </app-ticket-display>
                </div>
              }
              <app-called-numbers-header
                [calledNumbers]="calledNumbers()"
                [lastCalled]="lastCalledNumber()"
                [highlightNumber]="highlightCalledNumber()">
              </app-called-numbers-header>
            </div>
            @if (canLateKinh()) {
              <app-kinh-button
                class="owner-kinh"
                [ownedTickets]="myTickets()"
                [calledNumbers]="calledNumbers()"
                [markedCells]="markedCells()"
                [winHorizontal]="room()?.winHorizontal ?? true"
                [winVertical]="room()?.winVertical ?? false"
                [winDiagonal]="room()?.winDiagonal ?? false"
                [disabled]="!synced()"
                (kinhClaimed)="onKinhClaimed($event)">
              </app-kinh-button>
            }
            <div class="verify-actions">
              @if (verifyClaims().length === 1) {
                <button type="button" class="t-btn green verify-approve" [disabled]="!synced() || approveWait() > 0" (click)="approveKinh(verifyClaims()[0].userId)">Vé đúng{{ approveWait() > 0 ? ' (' + approveWait() + ')' : '' }}</button>
                <button type="button" class="t-btn outline verify-reject" [disabled]="!synced()" (click)="rejectKinh(verifyClaims()[0].userId)">Vé sai</button>
              } @else {
                <button type="button" class="t-btn verify-challenge" [disabled]="!synced()" (click)="startChallenge()">Thử thách</button>
              }
              <button type="button" class="t-btn ghost verify-close" (click)="showVerifyDialog.set(false)">Đóng</button>
            </div>
          </div>
        </div>
      }

      <!-- Winner Overlay -->
      @if (winnerInfo()) {
        <app-winner-overlay
          [winner]="winnerInfo()!"
          [winnerId]="winnerUserId()"
          [roomCode]="room()!.roomCode"
          [myId]="currentUserId() ?? 0"
          [paymentAmount]="paymentAmount()"
          [isWinner]="isCurrentUserWinner()"
          [paymentReport]="paymentReport()"
          [totalWinAmount]="totalWinAmount()"
          (dismissed)="dismissWinner()"
          (giveLixi)="giveLixiFromResult()">
        </app-winner-overlay>
      }

      @if (showSummary()) {
        <app-leaderboard-dialog [roomCode]="room()!.roomCode" (send)="sendNudge($event)" (closed)="showSummary.set(false)"></app-leaderboard-dialog>
      }

      <!-- Report Dialog -->
      @if (showReportDialog()) {
        <app-report-dialog [roomCode]="room()!.roomCode" (nudge)="sendNudge($event)" (answered)="dropNotice($event)" (summary)="openSummary()" (close)="closeReportDialog()"></app-report-dialog>
      }

      <!-- Room Not Found Popup -->
      @if (showRoomNotFoundPopup()) {
        <div class="t-overlay">
          <div class="t-dialog dlg" role="alertdialog" aria-modal="true">
            <img src="/stickers/tet/xiu.svg" alt="" />
            <h3 class="t-title">Phòng Không Tồn Tại</h3>
            <p>Phòng này đã bị xóa hoặc không tồn tại.</p>
            <button class="t-btn" (click)="onRoomNotFoundOk()">OK</button>
          </div>
        </div>
      }

      <!-- Room Error Popup (e.g., room closed) -->
      @if (showRoomErrorPopup()) {
        <div class="t-overlay">
          <div class="t-dialog dlg" role="alertdialog" aria-modal="true">
            <img src="/stickers/tet/xiu.svg" alt="" />
            <h3 class="t-title">Không Thể Vào Phòng</h3>
            <p>{{ roomErrorMessage() }}</p>
            <button class="t-btn" (click)="onRoomErrorOk()">OK</button>
          </div>
        </div>
      }

      <!-- Leave Confirmation Dialog -->
      @if (showLeaveDialog()) {
        <div class="t-overlay" (click)="cancelLeaveDialog()">
          <div class="t-dialog dlg" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
            <img src="/stickers/tet/xiu.svg" alt="" />
            <h3 class="t-title">{{ showCallerStage() ? 'Rời phòng giữa ván?' : 'Rời phòng?' }}</h3>
            <p>{{ isOwner() ? 'Bạn là chủ phòng: rời đi thì phòng đóng và mọi người bị đưa về sảnh.' : showCallerStage() ? 'Cả phòng còn đang chơi vui đó nha.' : 'Bạn có chắc chắn muốn rời khỏi phòng này không?' }}</p>
            <button class="t-btn" (click)="cancelLeaveDialog()">Ở lại</button>
            <button class="t-btn ghost danger-text" (click)="confirmLeaveRoom()">Rời phòng</button>
          </div>
        </div>
      }

      <!-- Player Profile Popup -->
      @if (selectedPlayerId()) {
        <app-player-profile-popup
          [playerId]="selectedPlayerId()!"
          (close)="closePlayerProfile()"
        />
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .room-container { min-height: 100vh; min-height: 100dvh; background: var(--paper); color: var(--ink); display: flex; flex-direction: column; }
    .center { text-align: center; }
    .muted { color: var(--muted); font-size: 13px; }

    .loading { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; gap: 16px; color: var(--muted); }
    .spinner { width: 40px; height: 40px; border: 3px solid var(--line); border-top-color: var(--red); border-radius: 50%; animation: spin .8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }

    .dlg { text-align: center; align-items: stretch; }
    .dlg h3 { font-size: 22px; }
    .dlg p { color: var(--muted); font-size: 14px; }
    .dlg img { width: 104px; height: 104px; align-self: center; }
    .dlg input { text-align: center; }
    .dlg .password-error { color: var(--red); }
    .t-btn { flex-shrink: 0; }
    .t-btn.danger-text { color: var(--red); }

    .audio-suspended-banner { position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(88px + env(safe-area-inset-bottom, 0px)); z-index: 270; width: max-content; min-height: 44px; padding: 0 20px; display: flex; align-items: center; justify-content: center; gap: 8px; background: var(--gold); color: var(--ink); border-radius: 22px; box-shadow: 0 6px 18px rgba(42, 26, 18, 0.3); font-size: 14px; }

    .sticky-top { position: sticky; top: 0; z-index: 100; }
    .room-header { display: flex; align-items: center; gap: 6px; height: calc(60px + env(safe-area-inset-top, 0px)); padding: env(safe-area-inset-top, 0px) 8px 0; background: var(--red); color: var(--card); }
    .room-header h2 { font-size: 18px; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-left: 4px; }
    .spacer { flex: 1; }
    .hbtn { flex-shrink: 0; min-width: 44px; height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; color: var(--card); font-size: 20px; border-radius: 10px; }
    .hbtn svg { width: 22px; height: 22px; }
    .hbtn.hands { font-size: 18px; }
    .hbtn.hands.on { background: var(--gold); color: var(--ink); }
    .hbtn.book { border: 2px solid var(--gold); color: var(--gold); font-size: 14px; }
    .btn-text { display: none; font-size: 13px; }
    .room-code { display: none; position: relative; min-height: 44px; padding: 0 8px; color: var(--gold-soft); font-size: 18px; letter-spacing: 2px; }
    .copied-tooltip { position: absolute; top: 100%; left: 50%; transform: translateX(-50%); background: var(--green); color: var(--card); padding: 2px 8px; border-radius: 6px; font: 600 12px var(--font-body); letter-spacing: 0; white-space: nowrap; }
    .price { font-size: 11px; line-height: 1.25; text-align: right; max-width: 88px; }
    /* A small phone has no room for both the price and the prize */
    @media (max-width: 767px) { .price.with-prize { display: none; } }
    .count { text-align: center; line-height: 1.1; }
    .count small { display: block; font-size: 11px; }
    .pill { flex-shrink: 0; display: inline-block; background: var(--gold); color: var(--ink); border-radius: 12px; padding: 3px 10px; font-size: 16px; white-space: nowrap; }
    .prize { display: none; }

    .room-body { display: flex; flex-direction: column; gap: 10px; padding: 10px; width: 100%; max-width: 1600px; margin: 0 auto; }
    .room-body > * { min-width: 0; }
    .game-area { display: flex; flex-direction: column; gap: 10px; }
    .invite-qr { width: 132px; height: 132px; border-radius: 10px; }
    .odds-title { margin-top: 8px; }
    .odds-row { display: flex; align-items: center; gap: 8px; font-size: 13px; }
    .odds-name { width: 84px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .odds-bar { flex: 1; height: 10px; border-radius: 5px; background: var(--paper); overflow: hidden; }
    .odds-bar i { display: block; height: 100%; background: var(--red); border-radius: 5px; }
    .odds-row b { width: 40px; text-align: right; }
    .odds-any { padding: 8px; border-radius: 12px; background: var(--red-deep); color: var(--card); text-align: center; font-size: 13px; }
    .odds-any b { color: var(--gold); font-size: 22px; }

    .ava { position: relative; flex-shrink: 0; width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 700; font-size: 14px; }
    .ava img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
    .who { flex: 1; min-width: 0; display: flex; flex-direction: column; text-align: left; }
    .who small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .who strong { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; line-height: 1.3; }
    .who strong { font-size: 14px; }
    .who small { font-size: 12px; font-weight: 400; color: var(--muted); }

    .people-strip { display: flex; gap: 4px; overflow-x: auto; margin: -10px -10px 0; padding: 8px 8px 4px; background: var(--card); border-bottom: 1px solid var(--line); scrollbar-width: none; }
    .chip { flex: 1 0 62px; max-width: 84px; display: flex; flex-direction: column; align-items: center; gap: 2px; }
    .chip.idle .ava, .chip.idle .chip-name { opacity: .5; }
    .chip.offline { filter: grayscale(1); }
    .chip-name { max-width: 100%; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .badge { position: absolute; top: -5px; right: -9px; background: var(--gold); color: var(--ink); border: 2px solid var(--card); border-radius: 10px; padding: 0 5px; font-size: 14px; line-height: 16px; }

    .stage-col.pinned { position: sticky; top: calc(60px + env(safe-area-inset-top, 0px)); z-index: 90; background: var(--paper); padding: 4px 0; }
    .stage-controls { margin-top: 10px; }

    .lobby-col { display: flex; flex-direction: column; gap: 10px; }
    .invite-card { padding: 12px; display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .invite-card .label { font-size: 12px; color: var(--muted); }
    .invite-code { min-height: 44px; font-size: 34px; letter-spacing: 4px; }
    .invite-card .t-btn { width: 100%; }
    .roster h3 { font-size: 14px; margin-bottom: 6px; }
    .roster-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 6px; }
    .roster-row { display: flex; align-items: center; gap: 8px; padding: 6px 8px; min-height: 52px; }
    .roster-row.offline { opacity: .5; }
    .roster-row .ava { width: 32px; height: 32px; font-size: 12px; }
    .state { font-size: 12px; color: var(--muted); }
    .state.ok { color: var(--green); }

    .prep-guide { padding: 14px 12px; display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; }
    .prep-guide strong { font-size: 20px; color: var(--red); }
    .prep-guide span { font-size: 13px; color: var(--muted); }

    .notice { display: flex; align-items: center; gap: 10px; background: var(--gold-soft); border: 1px solid var(--gold); border-radius: var(--radius-card); padding: 10px 14px; font-size: 14px; }
    .notice ng-icon { font-size: 24px; flex-shrink: 0; }
    .notice img { width: 56px; height: 56px; flex-shrink: 0; }
    .notice.danger { background: var(--card); border: 2px solid var(--red); color: var(--red-deep); }
    .idle-state { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; padding: 32px 16px; }
    .idle-state img { width: 112px; height: 112px; }
    .idle-state h3 { font-size: 22px; color: var(--red); }
    .idle-state small { color: var(--muted); max-width: 280px; }

    .sheets-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-items: start; }
    .sheets-grid app-sheet-display { display: block; width: 100%; max-width: 720px; margin: 0 auto; }

    .back-lobby { min-height: 44px; font-size: 14px; }

    .verify-dialog { overflow: hidden; gap: 8px; }
    .verify-dialog > h3 { color: var(--red); font-size: 20px; text-align: center; flex-shrink: 0; }
    .verify-body { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
    .verify-body > * { flex-shrink: 0; }
    .verify-ticket-section { background: var(--gold-soft); border: 2px solid var(--gold); border-radius: var(--radius-card); padding: 8px; }
    .verify-ticket-section h4 { color: var(--red); font-size: 16px; overflow-wrap: anywhere; }
    .verify-ticket-section app-ticket-display { display: block; margin-bottom: -12px; }
    .verdict { margin-bottom: 6px; font-size: 13px; font-weight: 700; color: var(--green); }
    .verdict.bad { color: var(--red); }
    .verify-actions { display: flex; flex-wrap: wrap; gap: 8px; flex-shrink: 0; }
    .verify-actions .t-btn { flex: 1 1 40%; }
    .verify-actions .verify-close { flex-basis: 100%; min-height: 44px; }

    .host-call { flex-shrink: 0; display: flex; flex-direction: column; align-items: center; gap: 2px; }
    .host-call-btn, .host-call-stop { min-width: 72px; min-height: 48px; padding: 0 8px; border-radius: 12px; background: var(--gold); color: var(--ink); font-size: 15px; font-weight: 700; white-space: nowrap; }
    .host-call-stop { min-height: 44px; background: var(--paper); color: var(--red); font-size: 12px; }
    .auto-state { font-size: 11px; color: var(--muted); white-space: nowrap; }
    .invite-price { font-size: 13px; color: var(--muted); }

    .peek-bar { position: fixed; left: 8px; right: 8px; top: calc(68px + env(safe-area-inset-top, 0px)); z-index: 1900; min-height: 48px; padding: 6px 12px; border-radius: 14px; background: var(--red); color: var(--gold); border: 2px solid var(--gold); font-weight: 700; font-size: 13px; }
    .owner-kinh { display: block; padding: 0 0 8px; }
    .pay-stack { position: fixed; left: 8px; right: 8px; top: calc(8px + env(safe-area-inset-top, 0px)); z-index: 2100; max-width: 440px; margin: 0 auto; display: flex; flex-direction: column; gap: 6px; pointer-events: none; }
    .pay-stack > * { pointer-events: auto; }
    .pay-notice {
      position: relative; overflow: hidden; flex-shrink: 0; display: flex; align-items: center; gap: 8px; padding: 8px 6px 10px 8px;
      background: var(--card); color: var(--ink); border: 2px solid var(--gold); border-radius: 14px;
      box-shadow: 0 10px 24px rgba(42, 26, 18, 0.3); animation: pay-in 0.35s ease-out;
    }
    .pay-notice img { width: 36px; height: 36px; flex-shrink: 0; }
    .pay-text { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 12px; line-height: 16px; }
    .pay-text strong { font-size: 13px; color: var(--red); }
    .pay-acts { display: flex; align-items: center; gap: 2px; flex-shrink: 0; }
    .pay-acts button { min-width: 36px; min-height: 40px; border-radius: 20px; font-weight: 700; font-size: 13px; color: var(--muted); }
    .pay-acts .pay-yes { padding: 0 12px; background: var(--green); color: var(--card); white-space: nowrap; }
    .pay-timer { position: absolute; left: 0; bottom: 0; height: 3px; width: 100%; background: var(--gold); transform-origin: left; animation: pay-out 6s linear forwards; }
    .pay-timer.long { animation-duration: 8s; }
    .pay-notice:active .pay-timer { animation-play-state: paused; }
    .pay-more { align-self: center; padding: 6px 14px; border-radius: 16px; background: var(--ink); color: var(--card); font-size: 12px; font-weight: 700; }
    @keyframes pay-in { from { transform: translateY(-120%); } }
    @keyframes pay-out { to { transform: scaleX(0); } }
    .has-due { position: relative; }
    .has-due::after { content: ''; position: absolute; top: -4px; right: -4px; width: 14px; height: 14px; border-radius: 50%; background: #e8321f; border: 2px solid var(--card); }
    .app-toast { position: fixed; left: 50%; bottom: 96px; transform: translateX(-50%); z-index: 1500; max-width: 90%; width: max-content; background: var(--ink); color: var(--card); border-radius: 12px; padding: 10px 16px; font-size: 14px; font-weight: 600; }
    .offline-banner { position: fixed; left: 0; right: 0; bottom: calc(76px + env(safe-area-inset-bottom, 0px)); z-index: 260; display: flex; flex-direction: column; align-items: center; padding: 8px 12px; background: var(--ink); color: var(--card); font-size: 13px; }

    /* "Someone is waiting": dim (below the bar and Kinh) + band (above), both click-through */
    .wait-dim, .wait-alert { position: fixed; pointer-events: none; }
    .wait-dim { inset: 0; z-index: 240; background: var(--overlay); animation: fadeIn .15s ease-out; }
    .wait-dim svg { width: 100%; height: 100%; fill: var(--gold); opacity: .22; }
    .wait-dim g { animation: spin 9s linear infinite; }
    .wait-alert { z-index: 600; top: 46%; left: 0; right: 0; transform: translateY(-50%); display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 18px 16px; background: var(--red); color: var(--card); border-block: 8px solid var(--gold); text-align: center; animation: slam .3s cubic-bezier(.34, 1.56, .64, 1); }
    .wait-alert .ava { width: 80px; height: 80px; font-size: 28px; }
    .wait-alert .name { font-size: 28px; text-transform: uppercase; overflow-wrap: anywhere; }
    .wait-alert .shout { font-size: 40px; color: var(--gold); }
    .wait-alert .times { font-size: 110px; line-height: 1; color: var(--gold); text-shadow: 0 6px 0 var(--red-deep); animation: waitShake .5s ease-in-out .3s infinite; }
    @keyframes fadeIn { from { opacity: 0; } }
    @keyframes slam { from { transform: translateY(-50%) scale(.7); opacity: 0; } }
    /* Tablet and desktop: a centred card that shakes, over a plain dim */
    @media (min-width: 768px) {
      .wait-dim svg { display: none; }
      .wait-alert { top: 50%; left: 50%; right: auto; width: 640px; max-width: calc(100vw - 32px); transform: translate(-50%, -50%); padding: 18px 0 20px; gap: 6px; animation: popIn .3s cubic-bezier(.34, 1.56, .64, 1); }
      .wait-alert .ava { width: 84px; height: 84px; }
      .wait-alert .name { font-size: 30px; }
          }
    @keyframes popIn { from { scale: .7; opacity: 0; } }
    @keyframes waitShake { 25% { rotate: -5deg; } 75% { rotate: 5deg; } }
    @media (prefers-reduced-motion: reduce) {
      .wait-dim, .wait-dim g, .wait-alert, .wait-alert .times { animation: none; }
    }

    .wait-row { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; background: var(--paper); }
    .wait-row.me { background: var(--gold-soft); }
    .wait-row .pill { font-size: 22px; }

    /* Bottom sheets (phone and portrait tablet) */
    .sheet-backdrop { position: fixed; inset: 0; z-index: 200; background: var(--overlay); opacity: 0; visibility: hidden; transition: opacity .3s, visibility .3s; }
    .sheet-backdrop.open { opacity: 1; visibility: visible; }
    .sheet-panel { position: absolute; bottom: 0; left: 0; right: 0; max-width: 640px; margin: 0 auto; max-height: 82dvh; display: flex; flex-direction: column; background: var(--card); border-top: 4px solid var(--gold); border-radius: 22px 22px 0 0; padding: 10px 12px calc(84px + env(safe-area-inset-bottom, 0px)); transform: translateY(100%); transition: transform .3s ease-out; overflow-y: auto; }
    .sheet-panel.tall { height: 82dvh; overflow: hidden; }
    .sheet-panel app-player-list { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .sheet-backdrop.open .sheet-panel { transform: none; }
    .sheet-handle { flex-shrink: 0; width: 40px; height: 4px; background: var(--line); border-radius: 2px; margin: 0 auto 10px; }

    .mobile-bottom-bar { position: fixed; bottom: 0; left: 0; right: 0; z-index: 250; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 8px 8px max(8px, env(safe-area-inset-bottom)); background: var(--card); border-top: 1px solid var(--line); }
    .bar-btn { flex: 1 0 56px; position: relative; min-height: 52px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-size: 11px; white-space: nowrap; border-radius: 16px; }
    .bar-btn ng-icon { font-size: 22px; }
    .bar-ico { position: relative; display: inline-flex; }
    .unread-badge { position: absolute; top: -6px; left: 14px; min-width: 18px; height: 18px; padding: 0 5px; background: var(--red); color: var(--card); font-size: 10px; border-radius: 9px; display: flex; align-items: center; justify-content: center; }
    .bar-main { flex: 100 1 0; min-width: 0; padding: 4px 10px; font-size: 15px; line-height: 1.25; }
    .bar-start { flex-direction: column; gap: 0; white-space: nowrap; }
    .bar-start small { font: 500 11px/1.3 var(--font-body); }
    .bar-kinh { flex: 100 1 0; min-width: 0; --kinh-h: 56px; --kinh-fs: 28px; }
    .bar-kinh app-kinh-button { display: block; }
    .bar-kinh ::ng-deep .win-detected-info, .bar-kinh ::ng-deep .no-win-hint { display: none; }

    .room-container.has-bar { padding-bottom: calc(88px + env(safe-area-inset-bottom, 0px)); }
    .inline-kinh, .desktop-sidebar { display: none; }

    @media (max-width: 767px) {
      .room-header.preparing .price { display: none; }
      .room-header h2 { flex: 0 1 auto; }
      /* The call button shares the row with the ball: smaller words so they still fit */
      .stage-col:has(.host-call) ::ng-deep .reading { font-size: 15px; line-height: 20px; }
    }

    @media (min-width: 768px) {
      .invite-price { display: none; }
      .room-header { gap: 10px; padding: env(safe-area-inset-top, 0px) 16px 0; }
      .room-header h2 { font-size: 22px; }
      .room-code, .btn-text { display: inline-block; }
      .prize { display: inline-block; }
      .price { font-size: 13px; max-width: none; white-space: nowrap; }
      .count { display: none; }
      .hbtn.hands { padding: 0 12px; }
      .room-body { padding: 12px; gap: 12px; }
      .people-strip { margin: -12px -12px 0; justify-content: center; }
      .lobby-col { display: grid; grid-template-columns: 260px minmax(0, 1fr); align-items: start; }
      .bar-btn { flex-direction: row; gap: 8px; font-size: 14px; flex-basis: 110px; background: var(--paper); }
      .bar-chat { display: none; }
    }

    /* A lane on each side of the sheets for the chat button */
    @media (min-width: 768px) and (max-width: 1023px) {
      .sheets-grid { padding: 0 64px; }
    }

    @media (min-width: 1024px) {
      .room-body { display: grid; grid-template-columns: minmax(0, 1fr) 260px; align-items: start; }
      .room-body.has-side { grid-template-columns: 236px minmax(0, 1fr) 248px; }
      .side-col { grid-column: 1; grid-row: 1; }
      .lobby-col { display: flex; }
      .lobby-col .roster { display: none; }
      .stage-col.pinned { top: calc(72px + env(safe-area-inset-top, 0px)); padding: 0; max-height: calc(100dvh - 84px - env(safe-area-inset-top, 0px)); overflow-y: auto; }
      .room-body.has-side.full-stage { grid-template-columns: minmax(0, 1fr) 264px; }
      .full-stage .side-col, .full-stage .game-area { grid-column: 1; }
      .full-stage .desktop-sidebar { grid-column: 2; grid-row: 1 / span 2; }
      .stage-controls, .people-strip, .mobile-bottom-bar, .sheet-backdrop { display: none; }
      .room-container.has-bar { padding-bottom: 0; }
      .offline-banner { top: 60px; bottom: auto; }
      .host-call { display: none; }
      .app-toast { bottom: 24px; }
      .audio-suspended-banner { bottom: 24px; }
      .inline-kinh { display: block; position: sticky; bottom: 0; z-index: 245; width: 100%; max-width: 340px; margin: 0 auto; padding: 4px 0 8px; background: var(--paper); --kinh-h: 64px; --kinh-fs: 32px; }
      .desktop-sidebar { display: flex; flex-direction: column; gap: 10px; position: sticky; top: calc(72px + env(safe-area-inset-top, 0px)); height: calc(100dvh - 84px - env(safe-area-inset-top, 0px)); }
      .inline-controls { flex-shrink: 0; max-height: 55%; overflow-y: auto; }
      .desktop-player-list { flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; position: relative; background: var(--card); border: 1px solid var(--line); border-radius: var(--radius-card); }
      .waiting-pills { display: flex; flex-wrap: wrap; gap: 4px; padding: 8px; max-height: 104px; overflow-y: auto; border-bottom: 1px solid var(--line); }
      .waiting-pills button { min-height: 44px; padding: 0 12px; border: 1px solid var(--line); border-radius: 22px; font-size: 12px; }
      .desktop-player-list app-player-list { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    }

    @media (min-width: 1280px) {
      .room-body { grid-template-columns: minmax(0, 1fr) 300px; }
      .room-body.has-side { grid-template-columns: 264px minmax(0, 1fr) 288px; }
      .room-body.has-side.full-stage { grid-template-columns: minmax(0, 1fr) 300px; }
      .sheets-grid:not(.single) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .sheets-grid.single { --cell-h: 52px; --cell-fs: 28px; }
    }

    /* Small laptop (1024x640): a whole sheet and the KINH button fit without scrolling */
    @media (min-width: 1024px) and (max-height: 720px) {
      .sheets-grid, .sheets-grid.single { --cell-h: 32px; --cell-fs: 20px; }
      .inline-kinh { --kinh-h: 52px; --kinh-fs: 28px; }
      .inline-kinh ::ng-deep .no-win-hint { margin-top: 4px; }
      .inline-kinh ::ng-deep .win-detected-info { margin-bottom: 4px; padding: 2px 8px; }
    }

    /* Short phone (360x640): keep all three tickets of a sheet on screen while playing */
    @media (max-width: 767px) and (max-height: 700px) {
      .room-header.playing { height: calc(48px + env(safe-area-inset-top, 0px)); }
      .room-body:has(.stage-col) { gap: 6px; padding: 6px; }
      .room-body:has(.stage-col) .game-area { gap: 6px; }
      .people-strip { margin: -6px -6px 0; padding: 6px 8px 4px; }
      .chip-name { display: none; }
      .chip .ava { width: 32px; height: 32px; font-size: 12px; }
      .stage-col.pinned { top: calc(48px + env(safe-area-inset-top, 0px)); padding: 0; }
      .stage-col ::ng-deep .now { padding: 6px; gap: 6px; }
      .room-body:not(.full-stage) .stage-col ::ng-deep .ball { width: 48px; height: 48px; font-size: 28px; }
      .stage-col ::ng-deep .reading { font-size: 15px; }
      .stage-col ::ng-deep .recent span { width: 24px; height: 24px; font-size: 14px; }
      .stage-col ::ng-deep .board-toggle { width: 48px; min-height: 48px; }
      .game-area ::ng-deep .assist { min-height: 46px; padding-block: 0; }
      .sheets-grid { --cell-h: 31px; --cell-fs: 20px; }
      .sheets-grid ::ng-deep .sheet-header { padding: 0 8px 2px; font-size: 15px; }
      .sheets-grid ::ng-deep .sheet-body { gap: 4px; }
    }
  `],
})
export class RoomComponent implements OnInit, OnDestroy {
  private notices = inject(NoticeService);
  private destroy$ = new Subject<void>();
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private http = inject(HttpClient);
  private socketService = inject(SocketService);
  private authService = inject(AuthService);
  private audioService = inject(AudioService);
  youtubePlayerService = inject(YoutubePlayerService);
  chatService = inject(ChatService);
  private reportService = inject(ReportService);

  // Report dialog state
  showReportDialog = signal(false);
  /** Alerts wait in line: several people can pay at the same moment */
  paymentNotices = signal<SettlementPayment[]>([]);

  /** A newer state of the same transfer takes its place in the line. */
  private queueNotice(payment: SettlementPayment): void {
    this.paymentNotices.update((list) =>
      list.some((n) => n.id === payment.id)
        ? list.map((n) => (n.id === payment.id ? payment : n))
        : [...list, payment],
    );
  }

  dropNotice(id: number): void {
    this.paymentNotices.update((list) => list.filter((n) => n.id !== id));
  }

  /** The ledger lists every transfer with its own buttons, so the alerts can go. */
  openLedgerFromNotice(): void {
    this.paymentNotices.set([]);
    this.openReportDialog();
  }
  /** A transfer to me is waiting for my answer: dot on the ledger button */
  hasDue = computed(() => {
    const report = this.reportService.personalReport();
    return !!report?.payments.some((p) => p.status === 'pending' && p.toUserId === report.userId);
  });

  noticeTitle(p: SettlementPayment): string {
    if (p.status === 'pending') return `${p.fromName} chuyển cho bạn!`;
    if (p.status === 'confirmed') return `${p.toName} đã nhận tiền ✓`;
    if (p.status === 'rejected') return `${p.toName} chưa thấy tiền`;
    return `${p.fromName} đã hoàn tác`;
  }

  noticeText(p: SettlementPayment): string {
    const amount = p.amount.toLocaleString('vi-VN') + 'đ';
    if (p.status === 'pending') return `${amount} · kiểm tra tài khoản nhé`;
    if (p.status === 'confirmed') return `${amount} đã trừ khỏi sổ`;
    if (p.status === 'rejected') return `${amount} vẫn còn trong sổ`;
    return `${amount} không còn chờ xác nhận`;
  }

  answerNotice(p: SettlementPayment, answer: 'confirm'): void {
    const code = this.room()?.roomCode;
    if (!code) return;
    this.dropNotice(p.id);
    this.reportService.answerPayment(code, p.id, answer).subscribe({
      next: () => this.reportService.refresh(code),
      error: (err) => this.showToast(err.error?.message || 'Chưa xác nhận được'),
    });
  }

  sendNudge(content: string): void {
    const code = this.room()?.roomCode;
    if (code) this.socketService.emit('chat:send', { roomCode: code, content });
  }

  // Leave confirmation dialog state
  showLeaveDialog = signal(false);
  /** Set once the player has confirmed (or the room is gone), so the route guard lets go. */
  private leaving = false;
  /** Pending answer to a navigation started by the browser's Back button. */
  private leaveResolver: ((leave: boolean) => void) | null = null;

  // Password dialog state
  showPasswordDialog = signal(false);
  passwordError = signal<string | null>(null);
  roomPassword = '';
  private pendingRoomCode: string | null = null;

  // Room not found popup state
  showRoomNotFoundPopup = signal(false);

  // Generic room error popup state
  showRoomErrorPopup = signal(false);
  roomErrorMessage = signal('');

  // Player profile popup state
  selectedPlayerId = signal<number | null>(null);

  // UI state (mobile)
  copiedRoomCode = signal(false);
  showPlayerSheet = signal(false);
  readonly floatColor = (userId: number) => this.avatarColor(userId);
  showControlsSheet = signal(false);

  // Sidebar expanded state (desktop/tablet)
  /** Tablet and desktop: chat lives in a floating window instead of a tab. */
  private wideQuery = window.matchMedia('(min-width: 768px)');
  wideScreen = signal(this.wideQuery.matches);
  private stopWatchingWidth = (() => {
    const onChange = () => this.wideScreen.set(this.wideQuery.matches);
    this.wideQuery.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => this.wideQuery.removeEventListener('change', onChange));
  })();

  showWaitingList = signal(false);
  /** False from a disconnect until the server has answered with room:joined again. */
  synced = signal(false);
  private wakeLock: { released: boolean; release(): Promise<void> } | null = null;
  private wakeLockPending = false;
  private destroyed = false;
  @ViewChild('sheetList') private sheetList?: PlayerListComponent;
  @ViewChild(RoomFunComponent) private fun?: RoomFunComponent;
  nearWinUnion = signal(0);
  winnerUserId = signal(0);
  readonly avatarColor = avatarColor;
  readonly initials = initials;
  readonly rayAngles = Array.from({ length: 12 }, (_, i) => i * 30);

  // Play aids
  private readonly HINT_KEY = 'loto_hint';
  hintEnabled = signal(localStorage.getItem('loto_hint') !== 'false');
  toastMessage = signal<string | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  showResetDialog = signal(false);

  // Ticket check dialog for owner
  showVerifyDialog = signal(false);

  // Room state
  room = signal<RoomData | null>(null);
  players = signal<Player[]>([]);
  availableSheets = signal<SheetInfo[]>([]);
  takenSheets = signal<Map<number, number>>(new Map());
  sessionId = signal<number | null>(null);

  // Game state
  calledNumbers = signal<number[]>([]);
  lastCalledNumber = signal<number | null>(null);
  gameStatus = signal<string>('preparing');
  autoCallEnabled = signal(false);
  isPenalized = signal(false);
  penalizedPlayersSet = signal<Set<number>>(new Set());
  markedCells = signal<Set<string>>(new Set());
  winHighlightCells = signal<Set<string>>(new Set());
  soundEnabled = signal(this.audioService.isEnabled());
  bgMusicMuted = this.youtubePlayerService.muted;
  handsFreeMode = signal(false);
  audioSuspended = this.audioService.blocked;
  private readonly HANDS_FREE_KEY = 'loto_hands_free_mode';

  // Near-win (đang đợi) state: userId -> nearWinCount
  nearWinPlayers = signal<Map<number, number>>(new Map());
  nearWinToasts = signal<{ id: number; userId: number; displayName: string; avatarUrl: string | null; nearWinCount: number }[]>([]);
  private nearWinToastId = 0;
  private nearWinTimer: ReturnType<typeof setTimeout> | null = null;

  /** Popups play one after another, two seconds each, so none hides another. */
  private queueNearWin(toast: ReturnType<typeof this.nearWinToasts>[number]) {
    this.nearWinToasts.update(([shown, ...waiting]) => {
      if (!shown) return [toast];
      // One pending popup per player, and never a long backlog behind the game
      return [shown, ...[...waiting.filter((t) => t.userId !== toast.userId), toast].slice(-3)];
    });
    this.playNearWin();
  }

  private clearNearWins() {
    if (this.nearWinTimer) clearTimeout(this.nearWinTimer);
    this.nearWinTimer = null;
    this.nearWinToasts.set([]);
  }

  private playNearWin() {
    if (this.nearWinTimer || !this.nearWinToasts().length) return;
    this.nearWinTimer = setTimeout(() => {
      this.nearWinTimer = null;
      this.nearWinToasts.update((arr) => arr.slice(1));
      this.playNearWin();
    }, 2000);
  }

  // Kinh / Winner state (multi-claim)
  kinhClaimantUserIds = signal<number[]>([]);
  kinhClaims = signal<KinhClaimOverlayItem[]>([]);
  verifyClaims = signal<KinhVerifyClaimItem[]>([]);
  /** The claim popup is folded away so the player can check their own sheet */
  claimPeek = signal(false);
  /** Seconds the owner waits after the first claim, so a second winner can still claim */
  approveWait = signal(0);
  private approveTimer: ReturnType<typeof setInterval> | null = null;
  /** Someone else has claimed, the check is not finished, and I have not claimed yet */
  canLateKinh = computed(() => {
    const me = this.authService.user()?.id;
    return (
      this.gameStatus() === 'paused_for_kinh' &&
      !this.challengeActive() &&
      !this.isPenalized() &&
      this.myTickets().length > 0 &&
      !!me &&
      this.kinhClaimantUserIds().length > 0 &&
      !this.kinhClaimantUserIds().includes(me)
    );
  });

  private trackClaims(count: number): void {
    if (count === 0) {
      this.claimPeek.set(false);
      this.approveWait.set(0);
    }
    if (count !== 1 || this.approveTimer || this.approveWait() > 0) return;
    this.approveWait.set(5);
    this.approveTimer = setInterval(() => {
      this.approveWait.update((v) => Math.max(0, v - 1));
      if (this.approveWait() === 0 && this.approveTimer) {
        clearInterval(this.approveTimer);
        this.approveTimer = null;
      }
    }, 1000);
  }
  highlightCalledNumber = signal<number | null>(null);

  // Challenge state
  challengeActive = signal(false);
  challengeCards = signal<{ picked: boolean; pickedBy: string | null; pickedByAvatar: string | null }[]>([]);
  challengeParticipants = signal<ChallengeParticipant[]>([]);
  challengeMyPick = signal<{ cardIndex: number; value: number } | null>(null);
  challengeResult = signal<ChallengeResultPayload | null>(null);
  challengeTimeoutSeconds = signal(30);
  isChallengeParticipant = computed(() => {
    return this.challengeParticipants().some(p => p.userId === this.currentUserId());
  });

  // Players with sheet counts
  playersWithSheetCounts = computed(() => {
    const players = this.players();
    const takenMap = this.takenSheets();
    // Count sheets per user
    const sheetCountByUser = new Map<number, number>();
    for (const userId of takenMap.values()) {
      sheetCountByUser.set(userId, (sheetCountByUser.get(userId) || 0) + 1);
    }
    return players.map(p => ({
      ...p,
      sheetCount: sheetCountByUser.get(p.userId) || 0,
    }));
  });

  // Total prize for KINH (total sheets * price per sheet)
  totalKinhPrize = computed(() => {
    const takenMap = this.takenSheets();
    const pricePerSheet = this.room()?.pricePerSheet || 0;
    return takenMap.size * pricePerSheet;
  });
  winnerInfo = signal<{
    displayName: string;
    avatarUrl: string | null;
    qrCodeUrl: string | null;
    winType?: string;
  } | null>(null);
  paymentAmount = signal<number | null>(null);
  isCurrentUserWinner = signal(false);
  paymentReport = signal<PaymentReportItem[]>([]);
  totalWinAmount = signal(0);

  // My purchased tickets
  myTickets = signal<TicketData[]>([]);

  // Ticket grid columns
  ticketColumns = signal(2);
  maxColumns = signal(1);
  columnOptions = computed(() => {
    const max = this.maxColumns();
    return Array.from({ length: max }, (_, i) => i + 1);
  });

  currentUserId = computed(() => this.authService.user()?.id ?? null);
  isOwner = computed(() => {
    const user = this.authService.user();
    const room = this.room();
    return user && room ? user.id === room.ownerId : false;
  });
  isGameInProgress = computed(() => {
    const status = this.gameStatus();
    const playing = status === 'active' || status === 'paused' || status === 'paused_for_kinh';
    // Only block leaving if user has purchased tickets (is actually playing)
    return playing && this.myTickets().length > 0;
  });
  isCurrentUserReady = computed(() => {
    const userId = this.currentUserId();
    const player = this.players().find(p => p.userId === userId);
    return player?.isReady ?? false;
  });

  showCallerStage = computed(() => {
    const status = this.gameStatus();
    return !!this.sessionId() && status !== 'preparing' && status !== 'finished';
  });

  /** Everyone in the room with how many numbers they are waiting for. */
  playerChips = computed(() => {
    const waiting = this.nearWinPlayers();
    const me = this.currentUserId();
    return this.playersWithSheetCounts().map((p) => ({
      ...p,
      me: p.userId === me,
      waiting: waiting.get(p.userId) ?? 0,
    }));
  });

  waitingList = computed(() => [...this.playerChips()].sort((a, b) => b.waiting - a.waiting));

  /** How likely the very next number completes someone's line. Null when nobody is waiting. */
  odds = computed(() => {
    const remaining = 90 - this.calledNumbers().length;
    const players = this.waitingList().filter((p) => p.waiting > 0);
    if (this.gameStatus() !== 'active' || !players.length || remaining <= 0) return null;
    const percent = (count: number) => Math.min(100, Math.round((count / remaining) * 100));
    const best = players[0].waiting;
    return {
      remaining,
      anyone: percent(this.nearWinUnion()),
      players: players.map((p) => ({ ...p, percent: percent(p.waiting), share: Math.round((p.waiting / best) * 100) })),
    };
  });

  showSummary = signal(false);

  inviteQr = signal('');
  private readonly drawInviteQr = effect(() => {
    const code = this.room()?.roomCode;
    if (!code) return;
    void QRCode.toDataURL(`${location.origin}/room/${code}`, { margin: 1, width: 264 }).then((url) => this.inviteQr.set(url));
  });

  /** The newest thing somebody said, for the line under the sheets */

  openSummary() {
    this.closeReportDialog();
    this.showSummary.set(true);
  }

  giveLixiFromResult() {
    this.dismissWinner();
    this.fun?.openGive();
  }

  readyCount = computed(() => {
    const others = this.players().filter((p) => p.userId !== this.room()?.ownerId);
    return { ready: others.filter((p) => p.isReady).length, total: others.length };
  });

  /** Where each number I am waiting for sits, e.g. "59 ở tờ 1 · 84 ở tờ 3". */
  waitingDetail = computed(() =>
    this.waitingNumbers()
      .map((n) => {
        const sheets = this.mySheets()
          .filter((s) => s.tickets.some((t) => t.rows.some((row) => row.includes(n))))
          .map((s) => s.sheetNumber);
        return sheets.length ? `${n} ở tờ ${sheets.join(', ')}` : '';
      })
      .filter(Boolean)
      .join(' · '),
  );

  showHistoryStrip = computed(
    () => !!this.sessionId() && !this.showCallerStage() && this.calledNumbers().length > 0,
  );

  showHostCall = computed(
    () =>
      this.isOwner() &&
      this.myTickets().length > 0 &&
      this.gameStatus() === 'active' &&
      this.room()?.callMode === 'manual',
  );

  /** Numbers not yet called that would complete one of my lines, given what I have ticked. */
  waitingNumbers = computed(() => {
    const room = this.room();
    if (!room || this.isPenalized() || this.gameStatus() === 'preparing') return [];
    const marked = this.markedCells();
    const tickets = this.myTickets() as SharedTicketData[];
    const markedByTicket = new Map<number, Set<number>>();
    for (const ticket of tickets) {
      const numbers = new Set<number>();
      ticket.rows.forEach((row, r) =>
        row.forEach((num, c) => {
          if (num && marked.has(`${ticket.id}:${r}:${c}`)) numbers.add(num);
        }),
      );
      markedByTicket.set(ticket.id, numbers);
    }
    return getWaitingNumbers(tickets, new Set(this.calledNumbers()), markedByTicket, {
      horizontal: room.winHorizontal,
      vertical: room.winVertical,
      diagonal: room.winDiagonal,
    });
  });

  /** Called numbers on my tickets that I have not ticked yet. */
  missedCount = computed(() => {
    const called = new Set(this.calledNumbers());
    const marked = this.markedCells();
    let missed = 0;
    for (const ticket of this.myTickets()) {
      ticket.rows.forEach((row, r) =>
        row.forEach((num, c) => {
          if (num && called.has(num) && !marked.has(`${ticket.id}:${r}:${c}`)) missed++;
        }),
      );
    }
    return missed;
  });

  freeSheetCount = computed(
    () => this.availableSheets().filter((s) => !this.takenSheets().has(s.id)).length,
  );

  prepTitle = computed(() => {
    if (this.mySheets().length === 0) return 'Chọn tờ để vào ván';
    if (this.isOwner()) return 'Đủ người thì bấm Bắt Đầu';
    return this.isCurrentUserReady() ? 'Đã sẵn sàng!' : 'Có vé rồi, bấm Sẵn Sàng';
  });

  prepHint = computed(() => {
    if (this.mySheets().length === 0) return 'Bấm một tờ để xem số, hoặc để máy chọn giúp.';
    if (this.isOwner()) return `${this.takenSheets().size} tờ đã có người mua.`;
    return 'Đợi chủ phòng bắt đầu ván.';
  });

  // Group my tickets into sheets for display
  mySheets = computed(() => {
    const tickets = this.myTickets();
    const sheets = this.availableSheets();
    const userId = this.currentUserId();
    const takenMap = this.takenSheets();

    // Find sheets that belong to current user
    const mySheetsList: SheetInfo[] = [];
    for (const sheet of sheets) {
      if (takenMap.get(sheet.id) === userId) {
        mySheetsList.push(sheet);
      }
    }
    return mySheetsList;
  });

  // Get owner display name
  ownerDisplayName = computed(() => {
    const room = this.room();
    if (!room) return 'Lô Tô';
    const owner = this.players().find(p => p.userId === room.ownerId);
    return owner?.displayName || 'Lô Tô';
  });

  constructor() {
    afterNextRender(() => this.updateMaxColumns());
    // Keep the screen on during a round
    effect(() => {
      if (this.showCallerStage()) this.acquireWakeLock();
      else this.releaseWakeLock();
    });
  }

  private async acquireWakeLock(): Promise<void> {
    if (this.wakeLockPending || (this.wakeLock && !this.wakeLock.released)) return;
    const api = (navigator as any).wakeLock;
    if (!api) return;
    this.wakeLockPending = true;
    try {
      const lock = await api.request('screen');
      if (this.destroyed || !this.showCallerStage()) await lock.release();
      else this.wakeLock = lock;
    } catch {
      // Refused (battery saver, hidden tab): the game works without it
    } finally {
      this.wakeLockPending = false;
    }
  }

  private releaseWakeLock(): void {
    this.wakeLock?.release().catch(() => {});
    this.wakeLock = null;
  }

  ngOnInit() {
    this.socketService.connect();
    this.setupSocketListeners();

    const roomCode = this.route.snapshot.paramMap.get('code');

    // One join per connection: covers the first connect and every reconnect
    this.socketService.connectionState
      .pipe(distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe((state) => {
        if (state !== 'connected') {
          this.setSynced(false);
          return;
        }
        this.setSynced(false);
        const code = this.room()?.roomCode || roomCode;
        if (code) this.checkAndJoinRoom(code);
      });

    // The browser drops the wake lock when the page is hidden
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  private onVisibilityChange = () => {
    if (document.visibilityState === 'visible' && this.showCallerStage()) {
      this.acquireWakeLock();
    }
  };

  private setSynced(synced: boolean) {
    this.synced.set(synced);
    this.chatService.ready.set(synced);
  }

  /** Route guard: browser Back asks first, and only a confirmed leave tells the server. */
  canLeave(): boolean | Promise<boolean> {
    if (
      this.leaving ||
      !this.room() ||
      !this.authService.isLoggedIn() ||
      this.showRoomNotFoundPopup() ||
      this.showRoomErrorPopup()
    ) {
      return true;
    }
    this.answerLeave(false);
    if (this.isGameInProgress()) {
      this.showToast('Đang giữa ván, chưa rời phòng được.');
      return false;
    }
    this.showLeaveDialog.set(true);
    return new Promise((resolve) => (this.leaveResolver = resolve));
  }

  private answerLeave(leave: boolean) {
    this.leaveResolver?.(leave);
    this.leaveResolver = null;
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.destroy$.next();
    this.destroy$.complete();
    this.releaseWakeLock();
    this.stopBackgroundMusic();
    this.chatService.leaveRoom();
    // Clean up visibility listener
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  private startBackgroundMusic(url: string): void {
    // Create hidden container for YouTube player
    let container = document.getElementById('yt-music-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'yt-music-container';
      container.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;overflow:hidden;';
      document.body.appendChild(container);
    }
    this.youtubePlayerService.play(url, container);
  }

  private stopBackgroundMusic(): void {
    this.youtubePlayerService.destroyPlayer();
  }

  getWinTypeLabel(type: string): string {
    switch (type) {
      case 'horizontal': return 'Hàng ngang';
      case 'vertical': return 'Hàng dọc';
      case 'diagonal': return 'Đường chéo';
      default: return type;
    }
  }

  goLobby() {
    this.leaving = true;
    this.router.navigate(['/lobby']);
  }

  private checkAndJoinRoom(roomCode: string) {
    // Try to join directly - backend will check if password is needed
    // If user is owner, they'll be allowed in without password
    // If password is required and user is not owner, socket will return error
    // and we'll show the password dialog then
    this.pendingRoomCode = roomCode;
    this.socketService.emit('room:join', { roomCode });
  }

  submitPassword() {
    if (!this.pendingRoomCode || !this.roomPassword) return;
    this.passwordError.set(null);
    this.socketService.emit('room:join', {
      roomCode: this.pendingRoomCode,
      password: this.roomPassword,
    });
  }

  cancelPasswordDialog() {
    this.showPasswordDialog.set(false);
    this.pendingRoomCode = null;
    this.roomPassword = '';
    this.passwordError.set(null);
    this.goLobby();
  }

  private setupSocketListeners() {
    // Room joined
    this.socketService
      .on<{ room: RoomData; players: Player[]; sheets: SheetInfo[]; session?: { id: number; status: string; calledNumbers: number[]; penalizedUserIds?: number[]; autoCallEnabled?: boolean }; purchasedSheets?: Record<string, number>; markedCells?: string[]; nearWins?: Record<string, number>; nearWinUnion?: number; chatHistory?: Array<{ id: string; senderId: number; senderName: string; senderAvatar: string | null; content: string; timestamp: Date; type: 'text' | 'system' }> }>('room:joined')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        // Close password dialog on successful join
        this.showPasswordDialog.set(false);
        this.pendingRoomCode = null;
        this.roomPassword = '';
        this.passwordError.set(null);

        this.room.set(data.room);
        this.players.set(data.players);
        this.availableSheets.set(data.sheets);

        // Join chat for this room and load history
        this.chatService.joinRoom(data.room.roomCode);
        if (data.chatHistory && data.chatHistory.length > 0) {
          this.chatService.loadHistory(data.chatHistory);
        }

        // Drop results left over from before a disconnect (keep them only for the same finished game)
        if (!(data.session?.status === 'finished' && data.session.id === this.sessionId())) {
          this.dismissWinner();
          this.paymentAmount.set(null);
        }
        this.winHighlightCells.set(new Set());
        this.highlightCalledNumber.set(null);

        // So the ledger button can show a transfer waiting for me
        this.reportService.refresh(data.room.roomCode);

        // Restore hands-free mode preference if room allows it
        if (data.room.allowHandsFree) {
          this.handsFreeMode.set(this.getHandsFreePreference());
        } else {
          // Room doesn't allow hands-free, force manual mode
          this.handsFreeMode.set(false);
        }

        // Preload voice pack audio files
        if (data.room.callVoice && data.room.callVoice !== 'default') {
          this.audioService.preloadVoicePack(data.room.callVoice as any);
        }

        const map = new Map<number, number>();
        for (const [k, v] of Object.entries(data.purchasedSheets ?? {})) {
          map.set(Number(k), v);
        }
        this.takenSheets.set(map);
        this.extractMyTickets(data.sheets, map);

        // Who is already waiting; they were announced before this (re)join
        const nearWins = new Map(
          Object.entries(data.nearWins ?? {})
            .map(([id, count]) => [Number(id), count] as [number, number])
            .filter(([, count]) => count > 0),
        );
        this.nearWinPlayers.set(nearWins);
        this.nearWinUnion.set(data.nearWinUnion ?? 0);

        // Clear stale kinh/challenge state on (re)join
        this.kinhClaimantUserIds.set([]);
        this.kinhClaims.set([]);
        this.verifyClaims.set([]);
        this.showVerifyDialog.set(false);
        this.challengeActive.set(false);
        this.challengeCards.set([]);
        this.challengeParticipants.set([]);
        this.challengeMyPick.set(null);
        this.challengeResult.set(null);

        this.lastCalledNumber.set(data.session?.calledNumbers?.at(-1) ?? null);
        if (!data.session) {
          this.sessionId.set(null);
          this.gameStatus.set('preparing');
          this.calledNumbers.set([]);
          this.autoCallEnabled.set(false);
          this.isPenalized.set(false);
          this.penalizedPlayersSet.set(new Set());
        } else {
          this.sessionId.set(data.session.id);
          this.gameStatus.set(data.session.status);
          const penalized = data.session.penalizedUserIds ?? [];
          this.penalizedPlayersSet.set(new Set(penalized));
          this.isPenalized.set(penalized.includes(this.currentUserId()!));
          this.calledNumbers.set(data.session.calledNumbers || []);
          // Sync auto-call checkbox when rejoining active game
          this.autoCallEnabled.set(
            data.session.autoCallEnabled ??
              (data.session.status === 'active' && data.room.callMode === 'auto'),
          );
        }

        // Restore marked cells from server (for reconnection after sleep/refresh)
        if (data.markedCells && data.markedCells.length > 0) {
          this.markedCells.set(new Set(data.markedCells));
          console.log(`Restored ${data.markedCells.length} marked cells from server`);
        } else {
          this.markedCells.set(new Set());
        }

        this.setSynced(true);
        this.catchUpHandsFree();

        this.audioService.play('join');

        // Play background music if available and game not started
        console.log('[Room] backgroundMusicUrl:', data.room.backgroundMusicUrl, 'session status:', data.session?.status);
        if (data.room.backgroundMusicUrl && data.session?.status !== 'active') {
          console.log('[Room] Starting background music');
          this.startBackgroundMusic(data.room.backgroundMusicUrl);
        }
      });

    // Player joined
    this.socketService
      .on<{ userId: number; displayName: string; avatarUrl: string | null; winCount?: number }>('room:player-joined')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.players.update((p) => [
          ...p.filter(x => x.userId !== data.userId),
          // Someone coming back keeps their "ready" state
          { userId: data.userId, displayName: data.displayName, avatarUrl: data.avatarUrl, isOnline: true, isReady: p.find(x => x.userId === data.userId)?.isReady ?? false, winCount: data.winCount ?? 0 },
        ]);
        this.audioService.play('join');
      });

    // Player ready status changed
    this.socketService
      .on<{ userId: number; isReady: boolean }>('player:ready-changed')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.players.update((p) =>
          p.map(player =>
            player.userId === data.userId
              ? { ...player, isReady: data.isReady }
              : player
          )
        );
      });

    // Player left the room — remove from player list
    this.socketService
      .on<{ userId: number }>('room:player-left')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.players.update((p) => p.filter(x => x.userId !== data.userId));
      });

    // Sheets released (when a player leaves, their purchased sheets become available)
    this.socketService
      .on<{ sheetIds: number[]; userId: number }>('sheet:released')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.takenSheets.update((m) => {
          const newMap = new Map(m);
          for (const sheetId of data.sheetIds) {
            newMap.delete(sheetId);
          }
          return newMap;
        });

        // Remove returned tickets from myTickets
        if (data.userId === this.currentUserId()) {
          const releasedSheetIds = new Set(data.sheetIds);
          const sheets = this.availableSheets();
          const releasedTicketIds = new Set<number>();
          for (const sheet of sheets) {
            if (releasedSheetIds.has(sheet.id)) {
              for (const t of sheet.tickets) {
                releasedTicketIds.add(t.id);
              }
            }
          }
          this.myTickets.update((tickets) =>
            tickets.filter((t) => !releasedTicketIds.has(t.id)),
          );
        }
      });

    // Sheet taken
    this.socketService
      .on<{ sheetId: number; userId: number; tickets: TicketData[] }>('sheet:taken')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.takenSheets.update((m) => {
          const newMap = new Map(m);
          newMap.set(data.sheetId, data.userId);
          return newMap;
        });

        if (data.userId === this.currentUserId()) {
          this.myTickets.update((t) => [...t, ...data.tickets]);
        }
      });

    // Game started
    this.socketService
      .on<{ sessionId: number; sessionNumber: number }>('game:started')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.sessionId.set(data.sessionId);
        this.gameStatus.set('active');
        this.calledNumbers.set([]);
        this.lastCalledNumber.set(null);
        this.markedCells.set(new Set());
        this.nearWinPlayers.set(new Map());
        this.clearNearWins();
        this.kinhClaimantUserIds.set([]);
        this.kinhClaims.set([]);
        this.verifyClaims.set([]);
        this.challengeActive.set(false);
        // Reset all players' ready status
        this.players.update((p) => p.map(player => ({ ...player, isReady: false })));
        // Sync auto-call checkbox with room's callMode
        this.autoCallEnabled.set(this.room()?.callMode === 'auto');
        // Stop background music when game starts
        this.stopBackgroundMusic();
        this.audioService.play('start');
      });

    // Number called
    this.socketService
      .on<{ number: number; calledNumbers: number[] }>('game:number-called')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.calledNumbers.set(data.calledNumbers);
        this.lastCalledNumber.set(data.number);
        const voice = (this.room()?.callVoice as any) || 'default';
        this.audioService.playNumberCalled(data.number, voice);

        // Hands-free mode: auto-mark + auto-KINH (only if room allows it)
        if (this.handsFreeMode() && this.room()?.allowHandsFree) {
          this.autoMarkNumber(data.number);
        }
      });

    // All numbers called (all 90 numbers exhausted)
    this.socketService
      .on<void>('game:all-numbers-called')
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.gameStatus.set('finished');
      });

    // A transfer to or from me was reported or answered
    this.socketService
      .on<{ roomCode: string; payment: SettlementPayment }>('payment:settlement')
      .pipe(takeUntil(this.destroy$))
      .subscribe(({ roomCode, payment }) => {
        if (roomCode !== this.room()?.roomCode) return;
        this.queueNotice(payment);
        this.reportService.refresh(roomCode);
        this.audioService.play('mark');
      });

    // Game paused (kinh claim or owner manual pause)
    this.socketService
      .on<{ reason?: string }>('game:paused')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        if (data?.reason === 'owner') {
          this.gameStatus.set('paused');
        } else {
          this.gameStatus.set('paused_for_kinh');
        }
      });

    // Game resumed (kinh rejected or owner manual resume)
    this.socketService
      .on<{ reason?: string }>('game:resumed')
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.gameStatus.set('active');
        this.trackClaims(0);
        this.kinhClaimantUserIds.set([]);
        this.kinhClaims.set([]);
        this.verifyClaims.set([]);
        this.highlightCalledNumber.set(null);
        this.showVerifyDialog.set(false);
        this.challengeActive.set(false);
        this.challengeCards.set([]);
        this.challengeParticipants.set([]);
        this.challengeMyPick.set(null);
        this.challengeResult.set(null);
        this.catchUpHandsFree();
      });

    // Kinh claims updated (multi-claim)
    this.socketService
      .on<{ claims: KinhClaimOverlayItem[] }>('kinh:claims-updated')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        if (this.kinhClaims().length === 0) this.trackClaims(data.claims.length);
        this.kinhClaims.set(data.claims);
        this.kinhClaimantUserIds.set(data.claims.map(c => c.userId));

        // Ensure gameStatus is paused_for_kinh when we receive claims
        // (fixes race condition when owner claims KINH themselves - events may arrive out of order)
        if (data.claims.length > 0 && this.gameStatus() !== 'paused_for_kinh') {
          this.gameStatus.set('paused_for_kinh');
        }

        this.audioService.play('kinh');
      });

    // Kinh verify request (owner only) — array of claims
    this.socketService
      .on<{ claims: KinhVerifyClaimItem[] }>('kinh:verify-request')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        if (this.verifyClaims().length === 0) this.trackClaims(data.claims.length);
        this.verifyClaims.set(data.claims);
        this.kinhClaimantUserIds.set(data.claims.map((c) => c.userId));

        // Ensure gameStatus is paused_for_kinh when we receive verify request
        // (fixes race condition when owner claims KINH themselves - events may arrive out of order)
        if (data.claims.length > 0 && this.gameStatus() !== 'paused_for_kinh') {
          this.gameStatus.set('paused_for_kinh');
        }

        // Open the ticket check for the owner
        if (this.isOwner() && data.claims.length > 0) {
          this.showControlsSheet.set(false);
          this.showVerifyDialog.set(true);
          this.audioService.play('kinh');
        }
      });

    // Winner announcement
    this.socketService
      .on<{
        winnerId: number;
        displayName: string;
        avatarUrl: string | null;
        qrCodeUrl: string | null;
        winType?: string;
        paymentReport?: PaymentReportItem[];
        totalWinAmount?: number;
      }>('kinh:winner-announcement')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.gameStatus.set('finished');
        this.kinhClaims.set([]);
        this.kinhClaimantUserIds.set([]);
        this.showVerifyDialog.set(false);
        this.challengeActive.set(false);
        this.challengeResult.set(null);
        this.winnerInfo.set({
          displayName: data.displayName,
          avatarUrl: data.avatarUrl,
          qrCodeUrl: data.qrCodeUrl,
          winType: data.winType,
        });
        this.isCurrentUserWinner.set(data.winnerId === this.currentUserId());
        this.winnerUserId.set(data.winnerId);
        const code = this.room()?.roomCode;
        if (code) this.reportService.refresh(code);
        this.paymentReport.set(data.paymentReport || []);
        this.totalWinAmount.set(data.totalWinAmount || 0);
        this.audioService.play('winner');
      });

    // You won
    this.socketService
      .on<{ message: string }>('kinh:you-won')
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.gameStatus.set('finished');
        this.audioService.play('winner');
      });

    // Payment required
    this.socketService
      .on<{ amount: number }>('payment:required')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.paymentAmount.set(data.amount);
      });

    // Rejected
    this.socketService
      .on<{ reason: string }>('kinh:rejected-you')
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.isPenalized.set(true);
        this.penalizedPlayersSet.update((s) => {
          const newSet = new Set(s);
          newSet.add(this.currentUserId()!);
          return newSet;
        });
        this.audioService.play('error');
      });

    // Kinh rejected (others)
    this.socketService
      .on<{ userId: number }>('kinh:rejected')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.penalizedPlayersSet.update((s) => {
          const newSet = new Set(s);
          newSet.add(data.userId);
          return newSet;
        });
      });

    // Player near-win (đang đợi KINH)
    this.socketService
      .on<{ userId: number; displayName: string; avatarUrl: string | null; nearWinCount: number; newLine?: boolean; union?: number }>('player:near-win')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        const newCount = data.nearWinCount;
        if (data.union !== undefined) this.nearWinUnion.set(data.union);

        // Update nearWinPlayers map (userId -> count)
        this.nearWinPlayers.update((m) => {
          const newMap = new Map(m);
          if (newCount > 0) newMap.set(data.userId, newCount);
          else newMap.delete(data.userId);
          return newMap;
        });

        // Every line that newly starts waiting is announced, the same player's next one too
        if (newCount > 0 && data.newLine) {
          this.audioService.play('near-win');
          // My own waiting banner already says it, so no full-screen alert over my sheet.
          if (data.userId === this.currentUserId() && this.waitingNumbers().length > 0) return;
          this.queueNearWin({ id: ++this.nearWinToastId, userId: data.userId, displayName: data.displayName, avatarUrl: data.avatarUrl, nearWinCount: newCount });
        }
      });

    // Game reset
    this.socketService
      .on<{ sessionId: number; sessionNumber: number }>('game:reset')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.sessionId.set(data.sessionId);
        this.gameStatus.set('preparing');
        this.calledNumbers.set([]);
        this.lastCalledNumber.set(null);
        this.isPenalized.set(false);
        this.penalizedPlayersSet.set(new Set());
        this.nearWinPlayers.set(new Map());
        this.clearNearWins();
        this.winnerInfo.set(null);
        this.paymentAmount.set(null);
        this.markedCells.set(new Set());
        this.winHighlightCells.set(new Set());
        this.myTickets.set([]);
        this.takenSheets.set(new Map());
        this.kinhClaimantUserIds.set([]);
        this.kinhClaims.set([]);
        this.verifyClaims.set([]);
        this.showVerifyDialog.set(false);
        this.showResetDialog.set(false);
        this.highlightCalledNumber.set(null);
        this.autoCallEnabled.set(false);
        this.challengeActive.set(false);
        this.challengeCards.set([]);
        this.challengeParticipants.set([]);
        this.challengeMyPick.set(null);
        this.challengeResult.set(null);
        // Reset all players' ready status
        this.players.update((p) => p.map(player => ({ ...player, isReady: false })));
        // Resume background music when game resets
        const bgMusic = this.room()?.backgroundMusicUrl;
        if (bgMusic) {
          this.startBackgroundMusic(bgMusic);
        }
      });

    // Challenge started
    this.socketService
      .on<{ participants: ChallengeParticipant[]; cardCount: number; timeoutSeconds: number }>('challenge:started')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.challengeActive.set(true);
        this.challengeParticipants.set(data.participants);
        this.challengeTimeoutSeconds.set(data.timeoutSeconds);
        this.challengeMyPick.set(null);
        this.challengeResult.set(null);
        this.challengeCards.set(
          Array.from({ length: data.cardCount }, () => ({ picked: false, pickedBy: null, pickedByAvatar: null }))
        );
        // Hide kinh overlay when challenge starts
        this.kinhClaims.set([]);
      });

    // Challenge card picked by someone
    this.socketService
      .on<{ cardIndex: number; userId: number; displayName: string }>('challenge:card-picked')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        const participant = this.challengeParticipants().find(p => p.userId === data.userId);
        this.challengeCards.update((cards) => {
          const updated = [...cards];
          updated[data.cardIndex] = { picked: true, pickedBy: data.displayName, pickedByAvatar: participant?.avatarUrl ?? null };
          return updated;
        });
      });

    // Challenge your pick (value revealed to you)
    this.socketService
      .on<{ cardIndex: number; value: number }>('challenge:your-pick')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.challengeMyPick.set({ cardIndex: data.cardIndex, value: data.value });
      });

    // Challenge result
    this.socketService
      .on<ChallengeResultPayload>('challenge:result')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.challengeResult.set(data);
      });

    // Room dissolved (owner left)
    this.socketService
      .on<{ reason: string }>('room:dissolved')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.leaving = true;
        this.answerLeave(false);
        this.notices.show({ title: 'Bạn đã rời phòng', message: data.reason, picture: 'xui-qua' });
        this.router.navigate(['/lobby']);
      });

    // Error
    this.socketService
      .on<{ message: string }>('error')
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        console.error('Socket error:', data.message);

        // Handle room not found error ("Game session not found" is not a missing room)
        if (data.message.toLowerCase().includes('room not found')) {
          this.showRoomNotFoundPopup.set(true);
          return;
        }

        // Handle room closed error
        if (data.message.toLowerCase().includes('phòng đã đóng') ||
            data.message.toLowerCase().includes('room closed') ||
            data.message.toLowerCase().includes('closed')) {
          this.roomErrorMessage.set('Phòng đã đóng');
          this.showRoomErrorPopup.set(true);
          return;
        }

        // Handle password errors
        if (data.message === 'Password required' || data.message === 'Invalid password') {
          this.passwordError.set(data.message === 'Password required'
            ? 'Phòng này yêu cầu mật khẩu'
            : 'Mật khẩu không đúng');
          // If dialog was not shown (e.g., direct join attempt), show it now
          if (!this.showPasswordDialog()) {
            const roomCode = this.route.snapshot.paramMap.get('code');
            if (roomCode) {
              this.pendingRoomCode = roomCode;
              this.showPasswordDialog.set(true);
            }
          }
          return;
        }

        this.audioService.play('error');
        // A failed join would otherwise leave the spinner up for good
        if (!this.room()) {
          this.showPasswordDialog.set(false);
          this.roomErrorMessage.set(this.translateError(data.message));
          this.showRoomErrorPopup.set(true);
          return;
        }
        this.showToast(this.translateError(data.message));
      });
  }

  private translateError(message: string): string {
    const known: Record<string, string> = {
      'Sheet already purchased': 'Tờ này vừa có người mua, chọn tờ khác nhé.',
      'Game is not active': 'Ván chưa chạy hoặc đã kết thúc.',
      'You have already claimed': 'Bạn đã hô Kinh rồi, đợi chủ phòng soát vé.',
      'You have been penalized and cannot claim': 'Bạn đang bị phạt, không hô Kinh được.',
      'Room is full': 'Phòng đã đủ người.',
      'Game session not found': 'Không tìm thấy ván chơi, chờ ván mới nhé.',
    };
    return known[message] ?? message;
  }

  private showToast(message: string) {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastMessage.set(message);
    this.toastTimer = setTimeout(() => this.toastMessage.set(null), 3000);
  }

  toggleHint() {
    this.hintEnabled.update((v) => !v);
    localStorage.setItem(this.HINT_KEY, String(this.hintEnabled()));
  }

  quickPick() {
    const free = this.availableSheets().filter((s) => !this.takenSheets().has(s.id));
    if (free.length === 0) return;
    this.audioService.resumeFromUserInteraction();
    this.purchaseSheet(free[Math.floor(Math.random() * free.length)]);
  }

  async copyInviteLink() {
    const code = this.room()?.roomCode;
    if (!code) return;
    const link = `${location.origin}/room/${code}`;
    try {
      await navigator.clipboard.writeText(link);
      this.showToast('Đã chép link mời, dán cho bạn bè nhé!');
    } catch {
      // Clipboard is unavailable on plain http (LAN play): show the link to copy by hand.
      this.notices.show({ title: 'Mời bạn bè', message: 'Chép link này gửi cho bạn bè nhé.', picture: 'li-xi', copy: link });
    }
  }

  private extractMyTickets(sheets: SheetInfo[], takenMap: Map<number, number>) {
    const userId = this.currentUserId();
    if (!userId) return;

    const myTicketsList: TicketData[] = [];
    for (const sheet of sheets) {
      if (takenMap.get(sheet.id) === userId) {
        myTicketsList.push(...sheet.tickets);
      }
    }
    this.myTickets.set(myTicketsList);
  }

  // Actions
  purchaseSheet(sheet: SheetInfo) {
    const sid = this.sessionId();
    if (!sid) return;
    this.socketService.emit('sheet:purchase', { sessionId: sid, sheetId: sheet.id });
  }

  returnSheet(sheet: SheetInfo) {
    const sid = this.sessionId();
    if (!sid) return;
    this.socketService.emit('sheet:return', { sessionId: sid, sheetId: sheet.id });
  }

  onNumberLookup(num: number) {
    this.highlightCalledNumber.set(num);
  }

  onCellClicked(event: { ticketId: number; rowIndex: number; colIndex: number; number: number }) {
    // Resume AudioContext on user interaction (required after sleep/background)
    this.audioService.resumeFromUserInteraction();

    const sid = this.sessionId();
    if (!sid) return;

    const key = `${event.ticketId}:${event.rowIndex}:${event.colIndex}`;
    const isMarked = this.markedCells().has(key);

    if (isMarked) {
      this.socketService.emit('ticket:unmark-cell', {
        sessionId: sid,
        ticketId: event.ticketId,
        row: event.rowIndex,
        col: event.colIndex,
      });
      this.markedCells.update((s) => {
        const newSet = new Set(s);
        newSet.delete(key);
        return newSet;
      });
    } else {
      this.socketService.emit('ticket:mark-cell', {
        sessionId: sid,
        ticketId: event.ticketId,
        row: event.rowIndex,
        col: event.colIndex,
        number: event.number,
      });
      this.markedCells.update((s) => {
        const newSet = new Set(s);
        newSet.add(key);
        return newSet;
      });
      this.audioService.play('mark');
    }
  }

  onKinhClaimed(event: { ticketId: number; winType: string; lineDetails: any }) {
    const sid = this.sessionId();
    // While disconnected the claim would be sent before we are back in the room and be dropped
    if (!sid || !this.synced()) return;
    this.socketService.emit('kinh:claim', {
      sessionId: sid,
      ticketId: event.ticketId,
      winType: event.winType,
      lineDetails: event.lineDetails,
    });
  }

  startGame() {
    const room = this.room();
    if (room) {
      this.socketService.emit('game:start', { roomId: room.id });
    }
  }

  callNumber() {
    const sid = this.sessionId();
    if (sid && this.synced()) {
      this.socketService.emit('game:call-number', { sessionId: sid });
    }
  }

  onToggleAutoCall(enabled: boolean) {
    const sid = this.sessionId();
    if (sid) {
      this.autoCallEnabled.set(enabled);
      this.socketService.emit('game:toggle-auto-call', { sessionId: sid, enabled });
    }
  }

  approveKinh(userId: number) {
    if (this.approveWait() > 0) {
      this.showToast(`Đợi ${this.approveWait()} giây cho người khác kịp hô`);
      return;
    }
    const sid = this.sessionId();
    if (sid) {
      this.socketService.emit('kinh:approve', { sessionId: sid, userId });
    }
  }

  rejectKinh(userId: number) {
    const sid = this.sessionId();
    if (sid) {
      this.socketService.emit('kinh:reject', { sessionId: sid, userId });
    }
  }

  startChallenge() {
    const sid = this.sessionId();
    if (sid) {
      this.socketService.emit('kinh:start-challenge', { sessionId: sid });
    }
  }

  onChallengeCardPicked(cardIndex: number) {
    const sid = this.sessionId();
    if (sid) {
      this.socketService.emit('challenge:pick-card', { sessionId: sid, cardIndex });
    }
  }

  pauseGame() {
    const sid = this.sessionId();
    if (sid) {
      this.socketService.emit('game:pause', { sessionId: sid });
    }
  }

  resumeGame() {
    const sid = this.sessionId();
    if (sid) {
      this.socketService.emit('game:resume', { sessionId: sid });
    }
  }

  resetGame() {
    // Resetting mid-game throws the round away, so ask first.
    if (this.showCallerStage()) {
      this.showControlsSheet.set(false);
      this.showResetDialog.set(true);
      return;
    }
    this.confirmReset();
  }

  confirmReset() {
    this.showResetDialog.set(false);
    const room = this.room();
    if (room) {
      this.socketService.emit('game:reset', { roomId: room.id });
    }
  }

  toggleHandsFree() {
    this.handsFreeMode.update((v) => !v);
    // Save preference to localStorage
    localStorage.setItem(this.HANDS_FREE_KEY, String(this.handsFreeMode()));
  }

  private getHandsFreePreference(): boolean {
    const saved = localStorage.getItem(this.HANDS_FREE_KEY);
    // Default to false (manual mode) if no preference saved
    return saved === 'true';
  }

  toggleReady() {
    // Resume AudioContext on user interaction (required after sleep/background)
    this.audioService.resumeFromUserInteraction();
    const newReady = !this.isCurrentUserReady();
    this.socketService.emit('player:set-ready', { ready: newReady });
  }

  copyRoomCode() {
    const code = this.room()?.roomCode;
    if (code) {
      navigator.clipboard.writeText(code);
      this.copiedRoomCode.set(true);
      setTimeout(() => this.copiedRoomCode.set(false), 1500);
    }
  }

  openSheet(sheet: 'players' | 'controls') {
    if (sheet === 'players') {
      this.showControlsSheet.set(false);
      const isOpening = !this.showPlayerSheet();
      this.showPlayerSheet.set(isOpening);
      // When closing player sheet, close chat panel to enable unread counting
      if (!isOpening) {
        this.chatService.closePanel();
      }
    } else {
      // Close player sheet and chat panel
      if (this.showPlayerSheet()) {
        this.chatService.closePanel();
      }
      this.showPlayerSheet.set(false);
      this.showControlsSheet.set(!this.showControlsSheet());
    }
  }

  /** Open the bottom sheet on the given tab; tapping the same button again closes it. */
  openPlayerTab(tab: 'players' | 'chat') {
    if (this.showPlayerSheet() && this.sheetList?.activeTab() === tab) {
      this.closePlayerSheet();
      return;
    }
    if (!this.showPlayerSheet()) this.openSheet('players');
    this.sheetList?.switchTab(tab);
  }

  closePlayerSheet() {
    this.showPlayerSheet.set(false);
    this.chatService.closePanel();
  }

  /**
   * Hands-free: auto-mark all cells matching the called number across all owned tickets.
   * After marking, check for a win and auto-claim KINH.
   */
  private autoMarkNumber(...calledNumbers: number[]) {
    const sid = this.sessionId();
    const wanted = new Set(calledNumbers);
    if (!sid) return;

    const tickets = this.myTickets();
    let anyMarked = false;

    for (const ticket of tickets) {
      for (let r = 0; r < ticket.rows.length; r++) {
        for (let c = 0; c < ticket.rows[r].length; c++) {
          const num = ticket.rows[r][c];
          if (num === null || !wanted.has(num)) continue;

          const key = `${ticket.id}:${r}:${c}`;
          if (this.markedCells().has(key)) continue;

          // Mark this cell
          this.socketService.emit('ticket:mark-cell', {
            sessionId: sid,
            ticketId: ticket.id,
            row: r,
            col: c,
            number: num,
          });
          this.markedCells.update((s) => {
            const newSet = new Set(s);
            newSet.add(key);
            return newSet;
          });
          anyMarked = true;
        }
      }
    }

    if (anyMarked) {
      this.audioService.play('mark');
    }

    // After auto-marking, check for auto-KINH
    this.checkAutoKinh();
  }

  /** Hands-free: mark what was called while we were away, then claim if it wins. */
  private catchUpHandsFree() {
    if (!this.handsFreeMode() || !this.room()?.allowHandsFree || this.gameStatus() !== 'active') return;
    this.autoMarkNumber(...this.calledNumbers());
  }

  /**
   * Hands-free: check if any ticket now has a win condition and auto-claim KINH.
   */
  private checkAutoKinh() {
    if (this.isPenalized()) return;
    if (this.gameStatus() !== 'active' && !this.canLateKinh()) return;

    const room = this.room();
    if (!room) return;

    const enabledTypes = {
      horizontal: room.winHorizontal,
      vertical: room.winVertical,
      diagonal: room.winDiagonal,
    };

    const calledSet = new Set(this.calledNumbers());
    const marked = this.markedCells();

    for (const ticket of this.myTickets()) {
      // Build the effective (called ∩ marked) set, same logic as KinhButtonComponent
      const effectiveSet = new Set<number>();
      for (let r = 0; r < ticket.rows.length; r++) {
        for (let c = 0; c < ticket.rows[r].length; c++) {
          const num = ticket.rows[r][c];
          if (num === null || num === 0) continue;
          const key = `${ticket.id}:${r}:${c}`;
          if (calledSet.has(num) && marked.has(key)) {
            effectiveSet.add(num);
          }
        }
      }

      const sharedTicket: SharedTicketData = {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        colorGroup: ticket.colorGroup as SharedTicketData['colorGroup'],
        rows: ticket.rows as SharedTicketData['rows'],
      };

      const result = checkAllWins(sharedTicket, effectiveSet, enabledTypes);
      if (result.hasWin && result.wins.length > 0) {
        const firstWin = result.wins[0];
        this.onKinhClaimed({
          ticketId: ticket.id,
          winType: firstWin.winType,
          lineDetails: firstWin.lineDetails,
        });
        return; // Only claim once
      }
    }
  }

  buildVerifyMarkedCells(vc: KinhVerifyClaimItem): Set<string> {
    const marked = new Set<string>();
    if (!vc.ticket) return marked;
    const calledSet = new Set(this.calledNumbers());
    vc.ticket.rows.forEach((row: (number | null)[], ri: number) => {
      row.forEach((cell: number | null, ci: number) => {
        if (cell !== null && calledSet.has(cell)) {
          marked.add(`${vc.ticket.id}:${ri}:${ci}`);
        }
      });
    });
    return marked;
  }

  buildVerifyWinCells(vc: KinhVerifyClaimItem): Set<string> {
    const winCells = new Set<string>();
    if (!vc.ticket || !vc.lineDetails) return winCells;
    const ld = vc.lineDetails;
    const ticket = vc.ticket;

    if (vc.winType === 'horizontal' && ld.rowIndex !== undefined) {
      const row = ticket.rows[ld.rowIndex];
      if (row) {
        row.forEach((cell: number | null, ci: number) => {
          if (cell !== null) {
            winCells.add(`${ticket.id}:${ld.rowIndex}:${ci}`);
          }
        });
      }
    } else if (vc.winType === 'vertical' && ld.colIndex !== undefined) {
      ticket.rows.forEach((row: (number | null)[], ri: number) => {
        if (row && row[ld.colIndex!] !== null) {
          winCells.add(`${ticket.id}:${ri}:${ld.colIndex}`);
        }
      });
    } else if (vc.winType === 'diagonal') {
      const startCol = ld.startCol ?? 0;
      const isMain = ld.direction === 'main';
      ticket.rows.forEach((row: (number | null)[], r: number) => {
        const c = isMain ? startCol + r : startCol - r;
        if (c >= 0 && c < (row?.length ?? 0) && row[c] !== null) {
          winCells.add(`${ticket.id}:${r}:${c}`);
        }
      });
    }
    return winCells;
  }

  showLeaveConfirm() {
    if (this.isGameInProgress()) return;
    this.showLeaveDialog.set(true);
  }

  cancelLeaveDialog() {
    this.showLeaveDialog.set(false);
    this.answerLeave(false);
  }

  onRoomNotFoundOk() {
    this.showRoomNotFoundPopup.set(false);
    this.goLobby();
  }

  onRoomErrorOk() {
    this.showRoomErrorPopup.set(false);
    this.roomErrorMessage.set('');
    this.goLobby();
  }

  confirmLeaveRoom() {
    // A round may have started while the dialog was open
    if (this.isGameInProgress()) {
      this.cancelLeaveDialog();
      return;
    }
    this.showLeaveDialog.set(false);
    this.leaving = true;
    const room = this.room();
    if (room) {
      this.socketService.emit('room:leave', { roomId: room.id });
    }
    if (this.leaveResolver) {
      this.answerLeave(true); // finish the Back navigation that asked
    } else {
      this.router.navigate(['/lobby']);
    }
  }

  toggleSound() {
    // Resume AudioContext on user interaction (required after sleep/background)
    this.audioService.resumeFromUserInteraction();
    this.soundEnabled.set(this.audioService.toggle());
  }

  resumeAudio() {
    this.audioService.resumeFromUserInteraction();
    // Play a small sound to confirm audio is working
    this.audioService.play('mark');
  }

  toggleBgMusic() {
    if (this.bgMusicMuted()) {
      this.youtubePlayerService.unmute();
    } else {
      this.youtubePlayerService.mute();
    }
  }

  @HostListener('window:resize')
  onWindowResize() {
    this.updateMaxColumns();
  }

  private updateMaxColumns() {
    const width = window.innerWidth;
    if (width <= 768) {
      // Mobile: single column for tickets
      this.maxColumns.set(1);
      this.ticketColumns.set(1);
      return;
    }
    // Desktop: subtract sidebar (~200px) + padding (~40px) for game area width
    const gameAreaWidth = width - 240;
    const max = Math.max(1, Math.floor(gameAreaWidth / 250));
    this.maxColumns.set(max);
    if (this.ticketColumns() > max) {
      this.ticketColumns.set(max);
    }
  }

  dismissWinner() {
    this.winnerInfo.set(null);
    this.isCurrentUserWinner.set(false);
    this.paymentReport.set([]);
    this.totalWinAmount.set(0);
  }

  openReportDialog() {
    const roomCode = this.room()?.roomCode;
    if (roomCode) {
      this.reportService.loadAllReports(roomCode);
      this.showReportDialog.set(true);
    }
  }

  closeReportDialog() {
    this.showReportDialog.set(false);
  }

  openPlayerProfile(userId: number) {
    this.selectedPlayerId.set(userId);
  }

  closePlayerProfile() {
    this.selectedPlayerId.set(null);
  }
}
