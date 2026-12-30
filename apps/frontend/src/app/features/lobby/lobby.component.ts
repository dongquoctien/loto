import { Component, OnInit, OnDestroy, signal, inject, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subject, takeUntil } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  iconoirLock,
  iconoirNavArrowDown,
  iconoirNavArrowUp,
} from '@ng-icons/iconoir';
import { AuthService } from '../../core/services/auth.service';
import { SocketService } from '../../core/services/socket.service';
import { VOICE_PACKS } from '../../core/services/audio.service';
import { ProfileComponent } from '../profile/profile.component';
import { environment } from '../../../environments/environment';

interface Room {
  id: number;
  roomCode: string;
  name: string;
  ownerId: number;
  owner: { displayName: string; username: string };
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
  players: unknown[];
  password: string | null;
}
import { LeaderboardRow } from '@loto/shared';
import { LeaderboardDialogComponent, leaderTitle } from '../../core/components/leaderboard-dialog.component';

@Component({
  selector: 'app-lobby',
  standalone: true,
  imports: [CommonModule, FormsModule, ProfileComponent, NgIcon, LeaderboardDialogComponent],
  viewProviders: [
    provideIcons({
      iconoirLock,
      iconoirNavArrowDown,
      iconoirNavArrowUp,
    }),
  ],
  template: `
    <div class="lobby">
      <header class="lobby-header">
        <div class="brand">
          <svg class="flower" viewBox="0 0 40 40" aria-hidden="true">
            <g fill="var(--gold)">
              @for (a of petals; track a) {
                <ellipse cx="20" cy="10" rx="8" ry="10" [attr.transform]="'rotate(' + a + ' 20 20)'" />
              }
            </g>
            <circle cx="20" cy="20" r="4.5" fill="var(--red)" />
          </svg>
          <h1 class="t-title">Lô Tô Tết</h1>
        </div>

        <form class="join-form" (ngSubmit)="joinRoom()">
          <input
            [(ngModel)]="joinCode"
            name="joinCode"
            placeholder="Nhập mã phòng"
            aria-label="Mã phòng"
            maxlength="6"
            autocomplete="off"
          />
          <button type="submit" [disabled]="!joinCode">Vào</button>
        </form>

        <div class="user-menu">
          <button
            type="button"
            class="user-btn"
            aria-label="Tài khoản"
            [attr.aria-expanded]="showUserMenu"
            (click)="showUserMenu = !showUserMenu"
          >
            @if (user()?.avatarUrl) {
              <img [src]="user()?.avatarUrl" alt="" class="user-avatar" />
            } @else {
              <span class="user-avatar">{{ user()?.displayName?.charAt(0)?.toUpperCase() || '?' }}</span>
            }
            <span class="display-name">{{ user()?.displayName }}</span>
          </button>
          @if (showUserMenu) {
            <div class="dropdown-backdrop" (click)="showUserMenu = false"></div>
            <div class="dropdown-menu">
              <button type="button" (click)="showProfile = true; showUserMenu = false">Hồ sơ</button>
              <button type="button" (click)="logout()">Đăng xuất</button>
            </div>
          }
        </div>
      </header>

      <main class="content" [class.has-board]="leader()">
        @if (leader(); as top) {
          <button type="button" class="leader phone-only" (click)="showBoard.set(true)">
            <span class="leader-ava">{{ top.name.charAt(0).toUpperCase() }}</span>
            <span class="leader-who"><strong class="t-title">Bảng vàng tuần này</strong><small>{{ top.name }} · Thần Tài</small></span>
            <b class="t-num">+{{ top.net.toLocaleString('vi-VN') }}đ</b>
          </button>
        }
        @if (showBoard()) {
          <app-leaderboard-dialog (closed)="showBoard.set(false)"></app-leaderboard-dialog>
        }
        @if (leader(); as top) {
          <aside class="board wide-only" aria-label="Bảng vàng tuần này">
            <h2 class="t-title">Bảng vàng tuần này</h2>
            <span class="board-ava">@if (top.avatarUrl) { <img [src]="top.avatarUrl" alt="" /> } @else { {{ top.name.charAt(0).toUpperCase() }} }</span>
            <strong class="t-title board-name">{{ top.name }}</strong>
            <span class="board-title">{{ leaderTitle(top, 0) }}</span>
            <b class="t-num board-net">+{{ top.net.toLocaleString('vi-VN') }}đ</b>
            @for (row of runnersUp(); track row.userId; let i = $index) {
              <div class="board-row">
                <b class="t-num rank">{{ i + 2 }}</b>
                <span class="mini" [class.third]="i === 1">@if (row.avatarUrl) { <img [src]="row.avatarUrl" alt="" /> } @else { {{ row.name.charAt(0).toUpperCase() }} }</span>
                <span class="board-who"><strong>{{ row.name }}</strong><small>{{ leaderTitle(row, i + 1) }}</small></span>
                <b class="t-num gain">+{{ row.net.toLocaleString('vi-VN') }}đ</b>
              </div>
            }
          </aside>
        }
        <div class="rooms-col">
        @if (rooms().length) {
          <div class="rooms-head">
            <div>
              <h2 class="t-title">
                <span class="phone-only">Đang rủ chơi</span>
                <span class="wide-only">Phòng đang rủ</span>
                ({{ rooms().length }})
              </h2>
              <span class="online"><span class="online-dot"></span>{{ onlineCount() }} online</span>
            </div>
            <button type="button" class="t-btn gold open-btn wide-only" (click)="showCreate = true">+ Mở phòng</button>
          </div>

          <div class="room-list">
            @for (room of rooms(); track room.id) {
              <div
                class="t-card room-card"
                role="button"
                tabindex="0"
                (click)="joinByCode(room.roomCode)"
                (keydown.enter)="joinByCode(room.roomCode)"
              >
                <span class="players t-num" [attr.aria-label]="(room.players?.length || 0) + ' người'">
                  {{ room.players?.length || 0 }}
                </span>
                <div class="room-info">
                  <div class="room-name">
                    <span class="name">{{ room.name }}</span>
                    @if (room.password) {
                      <ng-icon name="iconoirLock" class="badge-icon" title="Phòng có mật khẩu" aria-label="Phòng có mật khẩu"></ng-icon>
                    }
                    @if (room.backgroundMusicUrl) {
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="music-badge" aria-label="Có nhạc nền">
                        <circle cx="6" cy="18" r="3"/>
                        <path d="M9 18V5l8-3v13"/>
                        <circle cx="17" cy="15" r="3"/>
                      </svg>
                    }
                  </div>
                  <div class="room-line">{{ room.owner?.displayName || room.owner?.username }} làm chủ · mã {{ room.roomCode }}</div>
                  <div class="room-line">
                    {{ formatMoney(room.pricePerSheet) }} ·
                    @if (room.callMode === 'auto') {
                      kêu {{ room.autoCallInterval }} giây · giọng {{ getVoiceLabel(room.callVoice) }}
                    } @else {
                      chủ phòng tự kêu
                    }
                    · Kinh {{ getWinRules(room).toLowerCase() }}
                    @if (room.allowHandsFree) {
                      <span class="tag-hf">Rảnh tay</span>
                    }
                  </div>
                </div>
                <span class="enter wide-only">Vào</span>
              </div>
            }
          </div>

          <img class="decor wide-only" src="/stickers/tet/nam-moi.svg" alt="" />
        } @else if (roomsLoaded()) {
          <div class="empty">
            <img src="/stickers/tet/no-qua.svg" alt="" />
            <h2 class="t-title">Chưa có phòng nào</h2>
            <p>Mở phòng rồi gửi link rủ cả nhà vô chơi</p>
            <span class="online"><span class="online-dot"></span>{{ onlineCount() }} online</span>
            <button type="button" class="t-btn wide-only" (click)="showCreate = true">Mở phòng mới</button>
          </div>
        }
        </div>
      </main>

      <div class="bottom-bar phone-only">
        <button type="button" class="t-btn" (click)="showCreate = true">+ Mở phòng mới</button>
      </div>

      @if (showCreate) {
        <div class="t-overlay" (click)="showCreate = false">
          <div class="t-dialog" role="dialog" aria-modal="true" aria-labelledby="create-title" (click)="$event.stopPropagation()">
            <h2 id="create-title" class="t-title dialog-title">Mở phòng mới</h2>
            <form class="create-form" (ngSubmit)="createRoom()">
              <div class="form-group">
                <label for="roomName">Tên phòng</label>
                <input id="roomName" type="text" [(ngModel)]="roomName" name="roomName" required autocomplete="off" />
              </div>

              <div class="form-group">
                <span class="label">Giá mỗi tờ</span>
                <div class="chips">
                  @for (p of priceOptions; track p) {
                    <button type="button" class="chip" [class.active]="!customPrice && pricePerSheet === p" (click)="selectPrice(p)">
                      {{ formatMoney(p) }}
                    </button>
                  }
                  <button type="button" class="chip" [class.active]="customPrice" (click)="customPrice = true">Khác</button>
                </div>
                @if (customPrice) {
                  <input type="text"
                    class="price-input"
                    [ngModel]="priceDisplay"
                    (ngModelChange)="onPriceInput($event)"
                    (blur)="formatPrice()"
                    name="price"
                    aria-label="Giá mỗi tờ (VNĐ)"
                    inputmode="numeric" />
                }
              </div>

              <div class="form-group">
                <span class="label">Kêu số</span>
                <div class="chips">
                  <button type="button" class="chip" [class.active]="callMode === 'auto'" (click)="callMode = 'auto'">Tự động</button>
                  <button type="button" class="chip" [class.active]="callMode === 'manual'" (click)="callMode = 'manual'">Thủ công</button>
                </div>
              </div>

              <button type="button" class="hands-row" role="switch" [attr.aria-checked]="allowHandsFree" [class.on]="allowHandsFree" (click)="allowHandsFree = !allowHandsFree">
                <span class="hands-text">
                  <b>Cho phép rảnh tay</b>
                  <small>{{ allowHandsFree ? 'Máy đánh số giúp ai muốn. Mỗi người tự bật hoặc tắt trong ván.' : 'Ai cũng tự dò và đánh số.' }}</small>
                </span>
                <span class="sw" aria-hidden="true"></span>
              </button>

              <div class="call-options" [class.open]="showAdvanced">
                <div class="form-group">
                  <span class="label">Giọng kêu</span>
                  <div class="chips">
                    @for (v of voicePacks; track v.id) {
                      <button type="button" class="chip" [class.active]="callVoice === v.id" [disabled]="v.disabled || false" (click)="callVoice = v.id">
                        {{ v.id === 'default' ? 'Chỉ chuông' : v.label }}{{ v.disabled ? ' (sắp có)' : '' }}
                      </button>
                    }
                  </div>
                </div>
                @if (callMode === 'auto') {
                  <div class="form-group">
                    <span class="label">Mấy giây một số</span>
                    <div class="chips">
                      @for (opt of intervalOptions; track opt) {
                        <button type="button" class="chip" [class.active]="autoCallInterval === opt" (click)="autoCallInterval = opt">
                          {{ opt }}
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>

              @if (showAdvanced) {
                <div class="form-group">
                  <label for="roomPassword">Mật khẩu phòng (tùy chọn)</label>
                  <input id="roomPassword" type="text" [(ngModel)]="roomPassword" name="roomPassword" placeholder="Để trống nếu không cần" maxlength="50" autocomplete="new-password" />
                  @if (roomPassword && roomPassword.length > 0 && roomPassword.length < 4) {
                    <span class="field-hint">Mật khẩu phải có ít nhất 4 ký tự</span>
                  }
                </div>
              }

              <button type="button" class="expand-btn" [attr.aria-expanded]="showAdvanced" (click)="showAdvanced = !showAdvanced">
                @if (showAdvanced) {
                  Ẩn tùy chọn <ng-icon name="iconoirNavArrowUp"></ng-icon>
                } @else {
                  <span class="phone-only">Tùy chọn nâng cao</span>
                  <span class="wide-only">Thêm: giọng kêu, tốc độ, mật khẩu</span>
                  <ng-icon name="iconoirNavArrowDown"></ng-icon>
                }
              </button>

              @if (createError()) {
                <p class="field-hint center" role="alert">{{ createError() }}</p>
              } @else if (!roomName.trim()) {
                <p class="field-hint center">Nhập tên phòng để mở phòng</p>
              } @else if (roomPassword && roomPassword.length < 4) {
                <p class="field-hint center">Mật khẩu phải có ít nhất 4 ký tự</p>
              }

              <button type="submit" class="t-btn submit" [disabled]="creating() || !roomName.trim() || (roomPassword && roomPassword.length > 0 && roomPassword.length < 4)">
                {{ creating() ? 'Đang mở phòng...' : 'Mở phòng' }}
              </button>
              <button type="button" class="cancel-btn" (click)="showCreate = false">Hủy</button>
            </form>
          </div>
        </div>
      }

      @if (showProfile) {
        <app-profile [isNewUser]="isNewUser" (closed)="onProfileClosed()"></app-profile>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .lobby { min-height: 100vh; min-height: 100dvh; background: var(--paper); color: var(--ink); }
    .wide-only { display: none !important; }

    .lobby-header {
      position: sticky;
      top: 0;
      z-index: 50;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas: 'brand user' 'join join';
      gap: 12px;
      align-items: center;
      padding: calc(14px + env(safe-area-inset-top, 0px)) 16px 18px;
      background: var(--red);
      color: var(--card);
    }
    .brand { grid-area: brand; display: flex; align-items: center; gap: 10px; min-width: 0; }
    .flower { width: 36px; height: 36px; flex-shrink: 0; }
    .brand h1 { font-size: 28px; white-space: nowrap; }

    .join-form { grid-area: join; display: flex; gap: 8px; min-width: 0; }
    .join-form input {
      flex: 1; min-width: 0; min-height: 52px;
      border: none; border-radius: var(--radius-input);
      background: var(--card); color: var(--ink);
      font-size: 18px; text-align: center; text-transform: uppercase; letter-spacing: 3px;
    }
    .join-form input::placeholder { text-transform: none; letter-spacing: 0; }
    .join-form button {
      min-width: 88px; min-height: 52px; border-radius: var(--radius-input);
      background: var(--gold); color: var(--ink); font-weight: 700;
    }

    .user-menu { grid-area: user; position: relative; }
    .user-btn { display: flex; align-items: center; gap: 8px; min-width: 44px; min-height: 44px; border-radius: 22px; color: var(--card); }
    .user-avatar {
      width: 44px; height: 44px; flex-shrink: 0; border-radius: 50%; object-fit: cover;
      display: flex; align-items: center; justify-content: center;
      background: var(--gold); color: var(--ink); font-weight: 700;
    }
    .display-name { display: none; max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
    .dropdown-backdrop { position: fixed; inset: 0; z-index: 99; }
    .dropdown-menu {
      position: absolute; top: calc(100% + 8px); right: 0; z-index: 100;
      min-width: 170px; overflow: hidden;
      background: var(--card); border: 1px solid var(--line); border-radius: var(--radius-input);
      box-shadow: 0 8px 24px rgba(42, 26, 18, 0.2);
    }
    .dropdown-menu button { width: 100%; min-height: 48px; padding: 0 16px; text-align: left; color: var(--ink); font-size: 15px; }
    .dropdown-menu button:hover { background: var(--paper); }

    .content { padding: 14px 13px calc(100px + env(safe-area-inset-bottom, 0px)); }
    .leader { width: 100%; max-width: 640px; margin: 0 auto 14px; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 16px; background: var(--red); border: 3px solid var(--gold); color: var(--card); text-align: left; }
    .leader-ava { width: 40px; height: 40px; flex-shrink: 0; border-radius: 50%; background: var(--card); color: var(--red); display: flex; align-items: center; justify-content: center; font-weight: 700; }
    .leader-who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .leader-who strong { color: var(--gold); font-size: 16px; }
    .leader-who small { font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .leader b { color: var(--gold); font-size: 20px; }
    .rooms-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
    .rooms-head h2 { font-size: 18px; }
    .online { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--muted); }
    .online-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--green); animation: pulse 2s infinite; }
    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.6; transform: scale(0.9); }
    }

    .room-list { display: flex; flex-direction: column; gap: 10px; }
    .room-card { display: flex; align-items: center; gap: 12px; padding: 14px; cursor: pointer; }
    .room-card:hover, .room-card:focus-visible { border-color: var(--red); }
    .players {
      display: flex; align-items: center; justify-content: center;
      width: 52px; height: 52px; flex-shrink: 0; border-radius: 50%;
      background: var(--red); color: var(--gold); font-size: 24px;
    }
    .room-info { flex: 1; min-width: 0; }
    .room-name { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 16px; }
    .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .badge-icon { flex-shrink: 0; font-size: 15px; }
    .music-badge { width: 15px; height: 15px; flex-shrink: 0; }
    .room-line { font-size: 13px; line-height: 1.4; color: var(--muted); overflow-wrap: anywhere; }
    .tag-hf { display: inline-block; padding: 0 7px; border-radius: 8px; background: var(--green); color: var(--card); font-size: 11px; }
    .enter {
      align-items: center; justify-content: center; flex-shrink: 0;
      min-width: 72px; height: 44px; border-radius: 22px;
      background: var(--red); color: var(--gold); font-weight: 700;
    }

    .empty {
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
      min-height: 55dvh; text-align: center;
    }
    .empty img { width: 160px; height: 160px; }
    .empty h2 { font-size: 24px; }
    .empty p { font-size: 14px; color: var(--muted); }

    .bottom-bar {
      position: fixed; left: 0; right: 0; bottom: 0; z-index: 10;
      padding: 12px 13px calc(14px + env(safe-area-inset-bottom, 0px));
      background: var(--paper);
    }
    .bottom-bar .t-btn { width: 100%; min-height: 56px; font-size: 19px; }

    .dialog-title { color: var(--red); font-size: 22px; text-align: center; }
    .create-form, .call-options { display: flex; flex-direction: column; gap: 10px; }
    .form-group label, .form-group .label { display: block; margin-bottom: 4px; font-size: 12px; font-weight: 700; }
    .form-group input {
      width: 100%; min-height: 44px; padding: 10px 12px;
      border: 1px solid var(--line); border-radius: var(--radius-input);
      background: var(--card); color: var(--ink); font-size: 16px;
    }
    .form-group .price-input { margin-top: 8px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip {
      flex: 1 1 0; min-width: max-content; min-height: 44px; padding: 0 10px;
      border-radius: 22px; background: var(--paper); color: var(--ink); font-size: 14px; font-weight: 700;
    }
    .chip.active { background: var(--red); color: var(--gold); }
    .hands-row {
      display: flex; align-items: center; gap: 10px; width: 100%; flex-shrink: 0; text-align: left; color: var(--ink);
      padding: 8px 12px; min-height: 60px; border: 2px solid var(--line); border-radius: var(--radius-card); background: var(--card);
    }
    .hands-row.on { border-color: var(--gold); background: var(--gold-soft); }
    .hands-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .hands-text b { font-size: 14px; }
    .hands-text small { font-size: 11px; line-height: 16px; min-height: 32px; color: var(--muted); }
    .sw { position: relative; flex-shrink: 0; width: 46px; height: 26px; border-radius: 13px; background: #cbbfa8; }
    .sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: left 0.15s; }
    .hands-row.on .sw { background: var(--green); }
    .hands-row.on .sw::after { left: 23px; }
    .field-hint { display: block; margin-top: 4px; font-size: 12px; color: var(--red); }
    .field-hint.center { text-align: center; }
    .expand-btn {
      display: flex; align-items: center; justify-content: center; gap: 6px;
      min-height: 44px; color: var(--red); font-size: 14px; font-weight: 700;
    }
    .submit { width: 100%; min-height: 52px; font-size: 18px; flex-shrink: 0; }
    .cancel-btn { min-height: 44px; color: var(--muted); font-size: 14px; }

    @media (min-width: 768px) {
      .phone-only { display: none !important; }
      .wide-only { display: inline-flex !important; }
      .lobby-header {
        grid-template-columns: minmax(0, 1fr) minmax(0, 250px) auto;
        grid-template-areas: 'brand join user';
        padding: calc(3px + env(safe-area-inset-top, 0px)) 14px 3px;
      }
      .brand h1 { font-size: 20px; }
      .flower { width: 26px; height: 26px; }
      .join-form input, .join-form button { min-height: 44px; }
      .join-form input { font-size: 16px; }
      .join-form button { min-width: 60px; }
      .display-name { display: block; }
      .content { max-width: 720px; margin: 0 auto; padding: 24px; }
      .rooms-head h2 { font-size: 22px; }
      .open-btn { min-height: 44px; font-family: var(--font-body); font-weight: 700; font-size: 14px; }
      .players { width: 44px; height: 44px; background: var(--paper); color: var(--red); font-size: 20px; }
      .empty { min-height: 65dvh; }
      .empty img { width: 180px; height: 180px; }
      .decor { position: fixed; right: 20px; bottom: 16px; width: 130px; pointer-events: none; }
      .call-options { display: none; }
      .call-options.open { display: flex; }
      .expand-btn { color: var(--muted); }
    }
    /* Tablet and desktop: the whole top three, as a card of its own */
    @media (min-width: 768px) {
      .board {
        display: flex !important; flex-direction: column; align-items: center; gap: 10px;
        width: 100%; margin-bottom: 20px; padding: 18px;
        background: var(--red); color: var(--card); border: 4px solid var(--gold); border-radius: 22px;
        box-shadow: 0 12px 28px rgba(110, 16, 13, 0.3);
      }
      .board h2 { font-size: 24px; color: var(--gold); text-align: center; }
      .board-ava { width: 84px; height: 84px; border-radius: 50%; border: 4px solid var(--gold); background: #c75a12; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 700; }
      .board-name { font-size: 22px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .board-title { padding: 2px 14px; border-radius: 12px; background: var(--gold); color: var(--ink); font-size: 12px; font-weight: 700; }
      .board-net { font-size: 40px; line-height: 1; color: var(--gold); }
      .board-row { align-self: stretch; display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 14px; background: var(--card); color: var(--ink); }
      .rank { width: 14px; font-size: 24px; color: var(--red); }
      .mini { width: 36px; height: 36px; flex-shrink: 0; border-radius: 50%; background: var(--green); color: var(--card); display: flex; align-items: center; justify-content: center; font-weight: 700; }
      .mini.third { background: #6b2e7a; }
      .board-ava, .mini { overflow: hidden; }
      .board-ava img, .mini img { width: 100%; height: 100%; object-fit: cover; }
      .board-who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
      .board-who strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .board-who small { font-size: 12px; color: var(--muted); }
      .gain { font-size: 20px; color: var(--green); }
    }
    @media (min-width: 1024px) {
      .content.has-board { max-width: 1040px; display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 24px; align-items: start; }
      .has-board .rooms-col { grid-area: 1 / 1; min-width: 0; }
      .has-board .board { grid-area: 1 / 2; margin: 0; }
    }

    /* Keep the decoration clear of the room list */
    @media (min-width: 768px) and (max-width: 1023px) {
      .decor { display: none !important; }
    }
  `],
})
export class LobbyComponent implements OnInit, OnDestroy {
  private boardHttp = inject(HttpClient);
  /** First place of the week, shown above the room list */
  topRows = signal<LeaderboardRow[]>([]);
  leader = computed(() => this.topRows()[0] ?? null);
  runnersUp = computed(() => this.topRows().slice(1, 3));
  readonly leaderTitle = leaderTitle;
  showBoard = signal(false);
  private readonly loadLeader = this.boardHttp
    .get<LeaderboardRow[]>(`${environment.apiUrl}/leaderboard/week`)
    .subscribe({ next: (rows) => this.topRows.set(rows), error: () => this.topRows.set([]) });

  private authService = inject(AuthService);
  private socketService = inject(SocketService);
  private http = inject(HttpClient);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroy$ = new Subject<void>();

  user = this.authService.user;
  rooms = signal<Room[]>([]);
  onlineCount = signal<number>(0);
  roomsLoaded = signal(false);
  creating = signal(false);
  createError = signal<string | null>(null);
  joinCode = '';
  roomName = '';
  callMode = 'auto';
  callVoice = 'female';
  voicePacks = VOICE_PACKS;
  autoCallInterval = 5;
  intervalOptions = [3, 5, 7, 10];
  priceOptions = [2000, 5000, 10000];
  petals = [0, 72, 144, 216, 288];
  pricePerSheet = 5000;
  priceDisplay = '5.000';
  customPrice = false;
  winHorizontal = true;
  winVertical = false;
  winDiagonal = false;
  allowHandsFree = false;
  roomPassword = '';
  showAdvanced = false;
  showProfile = false;
  showCreate = false;
  showUserMenu = false;
  isNewUser = false;

  ngOnInit() {
    this.loadRooms();
    this.setupSocketListeners();

    if (this.route.snapshot.queryParams['newUser'] === 'true') {
      this.isNewUser = true;
      this.showProfile = true;
      this.router.navigate([], { queryParams: {}, replaceUrl: true });
    }
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private setupSocketListeners() {
    this.socketService.connect();

    // Listen for online count updates
    this.socketService
      .on<{ count: number }>('users:online-count')
      .pipe(takeUntil(this.destroy$))
      .subscribe(({ count }) => {
        this.onlineCount.set(count);
      });

    // Request current online count
    this.socketService.emit('users:get-online-count', {});

    // Rooms opened or closed while we were offline sent no events: fetch the list again
    this.socketService.onReconnected$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.loadRooms();
      this.socketService.emit('users:get-online-count', {});
    });

    // Listen for room creation
    this.socketService
      .on<Room>('room:created')
      .pipe(takeUntil(this.destroy$))
      .subscribe((room) => {
        this.rooms.update((rooms) => [room, ...rooms]);
      });

    // Listen for room closed (owner left)
    this.socketService
      .on<{ roomId: number }>('room:closed')
      .pipe(takeUntil(this.destroy$))
      .subscribe(({ roomId }) => {
        this.rooms.update((rooms) => rooms.filter((r) => r.id !== roomId));
      });
  }

  loadRooms() {
    this.http.get<Room[]>(`${environment.apiUrl}/rooms`).subscribe({
      next: (rooms) => {
        this.rooms.set(rooms);
        this.roomsLoaded.set(true);
      },
      error: () => this.roomsLoaded.set(true),
    });
  }

  createRoom() {
    if (this.creating() || !this.roomName.trim()) return; // Enter or a double tap
    this.creating.set(true);
    this.createError.set(null);
    this.http
      .post<Room>(`${environment.apiUrl}/rooms`, {
        name: this.roomName,
        password: this.roomPassword && this.roomPassword.length >= 4 ? this.roomPassword : undefined,
        callMode: this.callMode,
        callVoice: this.callVoice,
        autoCallInterval: this.callMode === 'auto' ? this.autoCallInterval : undefined,
        pricePerSheet: this.pricePerSheet,
        winHorizontal: this.winHorizontal,
        winVertical: this.winVertical,
        winDiagonal: this.winDiagonal,
        allowHandsFree: this.allowHandsFree,
      })
      .subscribe({
        next: (room) => {
          this.router.navigate(['/room', room.roomCode]);
        },
        error: (err) => {
          const message = err.error?.message;
          this.createError.set(
            (Array.isArray(message) ? message.join(', ') : message) || 'Không mở được phòng, thử lại nhé.',
          );
          this.creating.set(false);
        },
      });
  }

  joinRoom() {
    this.joinByCode(this.joinCode);
  }

  joinByCode(code: string) {
    this.router.navigate(['/room', code.toUpperCase()]);
  }

  onPriceInput(value: string) {
    const raw = value.replace(/[^\d]/g, '');
    this.pricePerSheet = parseInt(raw, 10) || 0;
    this.priceDisplay = raw;
  }

  formatPrice() {
    if (this.pricePerSheet < 1000) this.pricePerSheet = 1000;
    this.priceDisplay = this.pricePerSheet.toLocaleString('vi-VN');
  }

  selectPrice(price: number) {
    this.customPrice = false;
    this.pricePerSheet = price;
    this.priceDisplay = price.toLocaleString('vi-VN');
  }

  formatMoney(value: number): string {
    return `${Number(value).toLocaleString('vi-VN')}đ`;
  }

  getVoiceLabel(voiceId: string): string {
    return VOICE_PACKS.find(v => v.id === voiceId)?.label ?? 'Mặc định';
  }

  getWinRules(room: Room): string {
    const rules: string[] = [];
    if (room.winHorizontal) rules.push('Ngang');
    if (room.winVertical) rules.push('Dọc');
    if (room.winDiagonal) rules.push('Chéo');
    return rules.length ? rules.join(', ') : 'Ngang';
  }

  onProfileClosed() {
    this.showProfile = false;
    this.isNewUser = false;
  }

  logout() {
    this.authService.logout();
  }
}
