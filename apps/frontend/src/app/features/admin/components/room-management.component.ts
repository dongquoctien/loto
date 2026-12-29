import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  iconoirSearch,
  iconoirRefresh,
  iconoirXmark,
  iconoirCheck,
  iconoirWarningTriangle,
  iconoirLock,
  iconoirUser,
  iconoirGroup,
  iconoirPlay,
  iconoirNavArrowLeft,
  iconoirNavArrowRight,
} from '@ng-icons/iconoir';
import {
  AdminRoomService,
  AdminRoom,
  AdminRoomDetail,
  AdminRoomPlayer,
  RoomStats,
  RoomStatus,
  RoomFilter,
} from '../services/admin-room.service';

type ModalType = 'view' | 'edit' | 'close' | 'delete' | 'removePlayer' | null;

@Component({
  selector: 'app-room-management',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIcon],
  viewProviders: [
    provideIcons({
      iconoirSearch,
      iconoirRefresh,
      iconoirXmark,
      iconoirCheck,
      iconoirWarningTriangle,
      iconoirLock,
      iconoirUser,
      iconoirGroup,
      iconoirPlay,
      iconoirNavArrowLeft,
      iconoirNavArrowRight,
    }),
  ],
  template: `
    <div class="room-management">
      <header class="page-header">
        <h1>Phòng</h1>
        <button class="btn btn-secondary" (click)="loadRooms()">
          <ng-icon name="iconoirRefresh"></ng-icon>
          Làm mới
        </button>
      </header>

      <!-- Stats Cards -->
      <div class="stats">
        <div class="stat-card">
          <div class="stat-value">{{ stats()?.total || 0 }}</div>
          <div class="stat-label">Tổng phòng</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">{{ stats()?.waiting || 0 }}</div>
          <div class="stat-label">Đang chờ</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">{{ stats()?.playing || 0 }}</div>
          <div class="stat-label">Đang chơi</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">{{ stats()?.closed || 0 }}</div>
          <div class="stat-label">Đã đóng</div>
        </div>
      </div>

      <!-- Filters -->
      <div class="filters">
        <div class="search-box">
          <ng-icon name="iconoirSearch"></ng-icon>
          <input
            type="text"
            placeholder="Tìm theo tên hoặc mã phòng..."
            [(ngModel)]="searchTerm"
            (input)="onSearchChange()"
          />
        </div>
        <select aria-label="Lọc trạng thái" [(ngModel)]="statusFilter" (change)="onFilterChange()">
          <option value="">Tất cả trạng thái</option>
          <option value="waiting">Đang chờ</option>
          <option value="playing">Đang chơi</option>
          <option value="closed">Đã đóng</option>
        </select>
      </div>

      <!-- Loading -->
      @if (loading()) {
        <div class="loading">Đang tải...</div>
      }

      <!-- Room Table -->
      @if (!loading() && rooms().length > 0) {
        <div class="table-card">
          <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mã phòng</th>
                <th>Tên phòng</th>
                <th>Chủ phòng</th>
                <th>Người chơi</th>
                <th>Trạng thái</th>
                <th>Mật khẩu</th>
                <th>Ngày tạo</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              @for (room of rooms(); track room.id) {
                <tr>
                  <td class="room-code">{{ room.roomCode }}</td>
                  <td>{{ room.name }}</td>
                  <td>{{ room.ownerName }}</td>
                  <td>
                    <span class="player-count">
                      {{ room.playerCount }}/{{ room.maxPlayers }}
                    </span>
                  </td>
                  <td>
                    <span class="status-badge" [class]="room.status">
                      {{ getStatusLabel(room.status) }}
                    </span>
                  </td>
                  <td>
                    @if (room.hasPassword) {
                      <ng-icon name="iconoirLock" class="has-password"></ng-icon>
                    } @else {
                      <span class="no-password">-</span>
                    }
                  </td>
                  <td>{{ formatDate(room.createdAt) }}</td>
                  <td>
                    <div class="actions">
                    <button class="row-btn" title="Xem chi tiết" (click)="viewRoom(room)">Xem</button>
                    <button class="row-btn" title="Chỉnh sửa" (click)="editRoom(room)">Sửa</button>
                    @if (room.status !== 'closed') {
                      <button class="row-btn" title="Đóng phòng" (click)="confirmClose(room)">Đóng</button>
                    }
                    <button class="row-btn" title="Xóa phòng" (click)="confirmDelete(room)">Xóa</button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          </div>

        <!-- Pagination -->
        <div class="pagination">
          <span class="page-info">
            Trang {{ currentPage() }} / {{ totalPages() }} ({{ total() }} phòng)
          </span>
          <div class="page-buttons">
            <button
              class="page-btn" aria-label="Trang trước"
              [disabled]="currentPage() <= 1"
              (click)="goToPage(currentPage() - 1)"
            >
              <ng-icon name="iconoirNavArrowLeft"></ng-icon>
            </button>
            <button
              class="page-btn" aria-label="Trang sau"
              [disabled]="currentPage() >= totalPages()"
              (click)="goToPage(currentPage() + 1)"
            >
              <ng-icon name="iconoirNavArrowRight"></ng-icon>
            </button>
          </div>
        </div>
        </div>
      }

      <!-- Empty State -->
      @if (!loading() && rooms().length === 0) {
        <div class="empty-state">
          <ng-icon name="iconoirGroup"></ng-icon>
          <p>Không tìm thấy phòng nào</p>
        </div>
      }

      <!-- View Room Modal -->
      @if (modalType() === 'view' && selectedRoom()) {
        <div class="t-overlay" (click)="closeModal()">
          <div class="t-dialog" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <h2>Chi tiết phòng</h2>
              <button class="close-btn" aria-label="Đóng" (click)="closeModal()">
                <ng-icon name="iconoirXmark"></ng-icon>
              </button>
            </div>
            <div class="dialog-body">
              <div class="detail-grid">
                <div class="detail-item">
                  <label>Mã phòng</label>
                  <span class="room-code-large">{{ selectedRoom()!.roomCode }}</span>
                </div>
                <div class="detail-item">
                  <label>Tên phòng</label>
                  <span>{{ selectedRoom()!.name }}</span>
                </div>
                <div class="detail-item">
                  <label>Chủ phòng</label>
                  <span>{{ selectedRoom()!.owner?.displayName || selectedRoom()!.owner?.username }}</span>
                </div>
                <div class="detail-item">
                  <label>Trạng thái</label>
                  <span class="status-badge" [class]="selectedRoom()!.status">
                    {{ getStatusLabel(selectedRoom()!.status) }}
                  </span>
                </div>
                <div class="detail-item">
                  <label>Chế độ gọi số</label>
                  <span>{{ selectedRoom()!.callMode === 'auto' ? 'Tự động' : 'Thủ công' }}</span>
                </div>
                <div class="detail-item">
                  <label>Giá mỗi vé</label>
                  <span>{{ selectedRoom()!.pricePerSheet?.toLocaleString() }}đ</span>
                </div>
                <div class="detail-item">
                  <label>Số người tối đa</label>
                  <span>{{ selectedRoom()!.maxPlayers }}</span>
                </div>
                <div class="detail-item">
                  <label>Mật khẩu</label>
                  <span>{{ selectedRoom()!.hasPassword ? 'Có' : 'Không' }}</span>
                </div>
              </div>

              <!-- Players List -->
              <div class="players-section">
                <h3>Người chơi ({{ roomPlayers().length }})</h3>
                @if (roomPlayers().length > 0) {
                  <div class="players-list">
                    @for (player of roomPlayers(); track player.id) {
                      <div class="player-item" [class.owner]="player.userId === selectedRoom()!.ownerId">
                        <div class="player-info">
                          <span class="player-name">
                            {{ player.displayName || player.username }}
                            @if (player.userId === selectedRoom()!.ownerId) {
                              <span class="owner-badge">Chủ phòng</span>
                            }
                          </span>
                          <span class="player-status" [class.online]="player.isOnline">
                            {{ player.isOnline ? 'Online' : 'Offline' }}
                          </span>
                        </div>
                        @if (player.userId !== selectedRoom()!.ownerId) {
                          <button
                            class="btn-remove"
                            (click)="confirmRemovePlayer(player)"
                          >
                            Xóa
                          </button>
                        }
                      </div>
                    }
                  </div>
                } @else {
                  <p class="no-players">Chưa có người chơi</p>
                }
              </div>
            </div>
          </div>
        </div>
      }

      <!-- Edit Room Modal -->
      @if (modalType() === 'edit' && selectedRoom()) {
        <div class="t-overlay" (click)="closeModal()">
          <div class="t-dialog" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <h2>Chỉnh sửa phòng</h2>
              <button class="close-btn" aria-label="Đóng" (click)="closeModal()">
                <ng-icon name="iconoirXmark"></ng-icon>
              </button>
            </div>
            <div class="dialog-body">
              <form (ngSubmit)="saveRoom()">
                <div class="form-group">
                  <label>Tên phòng</label>
                  <input type="text" [(ngModel)]="editForm.name" name="name" />
                </div>
                <div class="form-group">
                  <label>Trạng thái</label>
                  <select [(ngModel)]="editForm.status" name="status">
                    <option value="waiting">Đang chờ</option>
                    <option value="playing">Đang chơi</option>
                    <option value="closed">Đã đóng</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Chế độ gọi số</label>
                  <select [(ngModel)]="editForm.callMode" name="callMode">
                    <option value="auto">Tự động</option>
                    <option value="manual">Thủ công</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Khoảng cách gọi số (giây)</label>
                  <input
                    type="number"
                    [(ngModel)]="editForm.autoCallInterval"
                    name="autoCallInterval"
                    min="1"
                    max="30"
                  />
                </div>
                <div class="form-group">
                  <label>Giá mỗi vé</label>
                  <input
                    type="number"
                    [(ngModel)]="editForm.pricePerSheet"
                    name="pricePerSheet"
                    min="0"
                  />
                </div>
                <div class="form-group">
                  <label>Số người tối đa</label>
                  <input
                    type="number"
                    [(ngModel)]="editForm.maxPlayers"
                    name="maxPlayers"
                    min="2"
                    max="50"
                  />
                </div>
                <div class="dialog-actions">
                  <button type="button" class="btn btn-secondary" (click)="closeModal()">Hủy</button>
                  <button type="submit" class="btn btn-primary" [disabled]="saving()">
                    {{ saving() ? 'Đang lưu...' : 'Lưu' }}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      }

      <!-- Close Room Confirm Modal -->
      @if (modalType() === 'close' && selectedRoom()) {
        <div class="t-overlay" (click)="closeModal()">
          <div class="t-dialog" (click)="$event.stopPropagation()">
            <div class="dialog-header warning">
              <ng-icon name="iconoirWarningTriangle"></ng-icon>
              <h2>Đóng phòng</h2>
            </div>
            <div class="dialog-body">
              <p>Bạn có chắc muốn đóng phòng <strong>{{ selectedRoom()!.name }}</strong>?</p>
              <p class="warning-text">Hành động này sẽ kết thúc game đang diễn ra (nếu có).</p>
              <div class="form-group">
                <label>Lý do (tùy chọn)</label>
                <textarea
                  [(ngModel)]="closeReason"
                  placeholder="Nhập lý do đóng phòng..."
                ></textarea>
              </div>
              <div class="dialog-actions">
                <button type="button" class="btn btn-secondary" (click)="closeModal()">Hủy</button>
                <button type="button" class="btn btn-warning" (click)="doCloseRoom()" [disabled]="saving()">
                  {{ saving() ? 'Đang xử lý...' : 'Đóng phòng' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- Delete Room Confirm Modal -->
      @if (modalType() === 'delete' && selectedRoom()) {
        <div class="t-overlay" (click)="closeModal()">
          <div class="t-dialog" (click)="$event.stopPropagation()">
            <div class="dialog-header danger">
              <ng-icon name="iconoirWarningTriangle"></ng-icon>
              <h2>Xóa phòng</h2>
            </div>
            <div class="dialog-body">
              <p>Bạn có chắc muốn xóa phòng <strong>{{ selectedRoom()!.name }}</strong>?</p>
              <p class="danger-text">Hành động này không thể hoàn tác!</p>
              <div class="dialog-actions">
                <button type="button" class="btn btn-secondary" (click)="closeModal()">Hủy</button>
                <button type="button" class="btn btn-danger" (click)="doDeleteRoom()" [disabled]="saving()">
                  {{ saving() ? 'Đang xóa...' : 'Xóa phòng' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- Remove Player Confirm Modal -->
      @if (modalType() === 'removePlayer' && selectedPlayer()) {
        <div class="t-overlay" (click)="closeModal()">
          <div class="t-dialog" (click)="$event.stopPropagation()">
            <div class="dialog-header warning">
              <ng-icon name="iconoirWarningTriangle"></ng-icon>
              <h2>Xóa người chơi</h2>
            </div>
            <div class="dialog-body">
              <p>
                Bạn có chắc muốn xóa
                <strong>{{ selectedPlayer()!.displayName || selectedPlayer()!.username }}</strong>
                khỏi phòng?
              </p>
              <div class="form-group">
                <label>Lý do (tùy chọn)</label>
                <textarea
                  [(ngModel)]="removePlayerReason"
                  placeholder="Nhập lý do..."
                ></textarea>
              </div>
              <div class="dialog-actions">
                <button type="button" class="btn btn-secondary" (click)="closeModal()">Hủy</button>
                <button type="button" class="btn btn-warning" (click)="doRemovePlayer()" [disabled]="saving()">
                  {{ saving() ? 'Đang xử lý...' : 'Xóa người chơi' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styleUrls: ['../admin-shared.scss'],
  styles: [`
    .stats .stat-card { display: flex; flex-direction: column-reverse; justify-content: flex-end; }
    .filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .search-box { display: flex; flex: 1 1 240px; align-items: center; gap: 8px; min-height: 44px; padding: 0 12px; background: var(--card); border: 1px solid var(--line); border-radius: var(--radius-input); }
    .search-box:focus-within { border-color: var(--red); }
    .search-box ng-icon { flex-shrink: 0; color: var(--muted); }
    .search-box input[type='text'] { flex: 1; min-width: 0; min-height: 42px; padding: 0; border: none; box-shadow: none; background: transparent; }
    .filters select { flex: 1 1 100%; min-height: 44px; border-radius: var(--radius-input); background-color: var(--card); font-size: 14px; }

    .room-code { font-weight: 700; letter-spacing: 0.5px; }
    .player-count { font-family: var(--font-num); font-weight: 700; font-size: 16px; }
    .status-badge { display: inline-block; padding: 3px 10px; border-radius: 12px; font-size: 12px; font-weight: 600; }
    .status-badge.waiting { background: var(--gold-soft); color: var(--ink); }
    .status-badge.playing { background: var(--green); color: var(--card); }
    .status-badge.closed { background: var(--paper); color: var(--muted); }
    .has-password { color: var(--red); }
    .no-password { color: var(--muted); }
    .actions { display: flex; gap: 5px; }
    .page-buttons { display: flex; gap: 8px; }

    .empty-state { padding: 48px 16px; text-align: center; background: var(--card); border: 1px solid var(--line); border-radius: var(--radius-card); color: var(--muted); }
    .empty-state ng-icon { font-size: 44px; }

    .dialog-header.warning ng-icon, .dialog-header.danger ng-icon { flex-shrink: 0; font-size: 24px; color: var(--red); }
    .detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .detail-item { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
    .detail-item label { font-size: 12px; color: var(--muted); }
    .detail-item span { font-size: 14px; }
    .detail-item .room-code-large { font-family: var(--font-num); font-weight: 700; font-size: 22px; color: var(--red); }

    .players-section { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--line); }
    .players-section h3 { margin-bottom: 10px; font-size: 14px; }
    .players-list { display: flex; flex-direction: column; gap: 8px; }
    .player-item { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 10px; background: var(--paper); border-radius: var(--radius-input); }
    .player-item.owner { background: var(--gold-soft); }
    .player-info { display: flex; flex-direction: column; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
    .player-name { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-weight: 600; }
    .owner-badge { padding: 2px 8px; border-radius: 8px; background: var(--red); color: var(--gold); font-size: 11px; }
    .player-status { font-size: 12px; color: var(--muted); }
    .player-status.online { color: var(--green); }
    .btn-remove { flex-shrink: 0; min-width: 44px; min-height: 44px; padding: 0 12px; border-radius: 8px; background: var(--card); border: 1px solid var(--line); color: var(--red); font-size: 12px; font-weight: 700; }
    .no-players { color: var(--muted); }
    .warning-text, .danger-text { color: var(--red); font-size: 13px; }
    .dialog-body .dialog-actions { margin-top: 16px; }

    @media (min-width: 768px) {
      .filters select { flex: 0 0 200px; }
      .t-dialog:has(.detail-grid) { width: 600px; }
    }
  `],
})
export class RoomManagementComponent implements OnInit {
  private roomService = inject(AdminRoomService);

  // State
  rooms = signal<AdminRoom[]>([]);
  stats = signal<RoomStats | null>(null);
  loading = signal(false);
  saving = signal(false);

  // Pagination
  currentPage = signal(1);
  totalPages = signal(1);
  total = signal(0);

  // Filters
  searchTerm = '';
  statusFilter: RoomStatus | '' = '';
  private searchTimeout: any;

  // Modal
  modalType = signal<ModalType>(null);
  selectedRoom = signal<AdminRoomDetail | null>(null);
  roomPlayers = signal<AdminRoomPlayer[]>([]);
  selectedPlayer = signal<AdminRoomPlayer | null>(null);

  // Form data
  editForm = {
    name: '',
    status: 'waiting' as RoomStatus,
    callMode: 'auto' as 'auto' | 'manual',
    autoCallInterval: 5,
    pricePerSheet: 10000,
    maxPlayers: 20,
  };
  closeReason = '';
  removePlayerReason = '';

  ngOnInit() {
    this.loadRooms();
    this.loadStats();
  }

  loadRooms() {
    this.loading.set(true);

    const filter: RoomFilter = {
      page: this.currentPage(),
      limit: 20,
    };

    if (this.searchTerm) {
      filter.search = this.searchTerm;
    }

    if (this.statusFilter) {
      filter.status = this.statusFilter;
    }

    this.roomService.getAll(filter).subscribe({
      next: (res) => {
        this.rooms.set(res.rooms);
        this.total.set(res.total);
        this.totalPages.set(res.totalPages);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('Failed to load rooms:', err);
        this.loading.set(false);
      },
    });
  }

  loadStats() {
    this.roomService.getStats().subscribe({
      next: (stats) => this.stats.set(stats),
      error: (err) => console.error('Failed to load stats:', err),
    });
  }

  onSearchChange() {
    clearTimeout(this.searchTimeout);
    this.searchTimeout = setTimeout(() => {
      this.currentPage.set(1);
      this.loadRooms();
    }, 300);
  }

  onFilterChange() {
    this.currentPage.set(1);
    this.loadRooms();
  }

  goToPage(page: number) {
    this.currentPage.set(page);
    this.loadRooms();
  }

  getStatusLabel(status: RoomStatus): string {
    const labels: Record<RoomStatus, string> = {
      waiting: 'Đang chờ',
      playing: 'Đang chơi',
      closed: 'Đã đóng',
    };
    return labels[status] || status;
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  // View Room
  viewRoom(room: AdminRoom) {
    this.roomService.getById(room.id).subscribe({
      next: (detail) => {
        this.selectedRoom.set(detail);
        this.modalType.set('view');
        this.loadRoomPlayers(room.id);
      },
      error: (err) => console.error('Failed to load room:', err),
    });
  }

  loadRoomPlayers(roomId: number) {
    this.roomService.getPlayers(roomId).subscribe({
      next: (players) => this.roomPlayers.set(players),
      error: (err) => console.error('Failed to load players:', err),
    });
  }

  // Edit Room
  editRoom(room: AdminRoom) {
    this.roomService.getById(room.id).subscribe({
      next: (detail) => {
        this.selectedRoom.set(detail);
        this.editForm = {
          name: detail.name,
          status: detail.status,
          callMode: detail.callMode,
          autoCallInterval: detail.autoCallInterval,
          pricePerSheet: detail.pricePerSheet,
          maxPlayers: detail.maxPlayers,
        };
        this.modalType.set('edit');
      },
      error: (err) => console.error('Failed to load room:', err),
    });
  }

  saveRoom() {
    if (!this.selectedRoom()) return;

    this.saving.set(true);
    this.roomService.update(this.selectedRoom()!.id, this.editForm).subscribe({
      next: () => {
        this.saving.set(false);
        this.closeModal();
        this.loadRooms();
        this.loadStats();
      },
      error: (err) => {
        console.error('Failed to save room:', err);
        this.saving.set(false);
      },
    });
  }

  // Close Room
  confirmClose(room: AdminRoom) {
    this.roomService.getById(room.id).subscribe({
      next: (detail) => {
        this.selectedRoom.set(detail);
        this.closeReason = '';
        this.modalType.set('close');
      },
    });
  }

  doCloseRoom() {
    if (!this.selectedRoom()) return;

    this.saving.set(true);
    this.roomService.close(this.selectedRoom()!.id, this.closeReason).subscribe({
      next: () => {
        this.saving.set(false);
        this.closeModal();
        this.loadRooms();
        this.loadStats();
      },
      error: (err) => {
        console.error('Failed to close room:', err);
        this.saving.set(false);
      },
    });
  }

  // Delete Room
  confirmDelete(room: AdminRoom) {
    this.roomService.getById(room.id).subscribe({
      next: (detail) => {
        this.selectedRoom.set(detail);
        this.modalType.set('delete');
      },
    });
  }

  doDeleteRoom() {
    if (!this.selectedRoom()) return;

    this.saving.set(true);
    this.roomService.delete(this.selectedRoom()!.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.closeModal();
        this.loadRooms();
        this.loadStats();
      },
      error: (err) => {
        console.error('Failed to delete room:', err);
        this.saving.set(false);
      },
    });
  }

  // Remove Player
  confirmRemovePlayer(player: AdminRoomPlayer) {
    this.selectedPlayer.set(player);
    this.removePlayerReason = '';
    this.modalType.set('removePlayer');
  }

  doRemovePlayer() {
    if (!this.selectedRoom() || !this.selectedPlayer()) return;

    this.saving.set(true);
    this.roomService
      .removePlayer(
        this.selectedRoom()!.id,
        this.selectedPlayer()!.userId,
        this.removePlayerReason,
      )
      .subscribe({
        next: () => {
          this.saving.set(false);
          // Reload players
          this.loadRoomPlayers(this.selectedRoom()!.id);
          this.modalType.set('view');
          this.selectedPlayer.set(null);
        },
        error: (err) => {
          console.error('Failed to remove player:', err);
          this.saving.set(false);
        },
      });
  }

  closeModal() {
    this.modalType.set(null);
    this.selectedRoom.set(null);
    this.selectedPlayer.set(null);
    this.roomPlayers.set([]);
  }
}
