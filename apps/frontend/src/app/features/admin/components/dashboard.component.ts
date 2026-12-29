import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  iconoirRefresh,
  iconoirNavArrowLeft,
  iconoirNavArrowRight,
} from '@ng-icons/iconoir';
import {
  AdminStatsService,
  OverallStats,
  PlayerStats,
  RoomStats,
} from '../services/admin-stats.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIcon],
  viewProviders: [
    provideIcons({
      iconoirRefresh,
      iconoirNavArrowLeft,
      iconoirNavArrowRight,
    }),
  ],
  template: `
    <div class="dashboard-page">
      <header class="page-header">
        <h1>Thống kê</h1>
        <div class="header-actions">
          <select aria-label="Năm" [(ngModel)]="selectedYear" (change)="onYearChange()">
            @for (year of availableYears(); track year) {
              <option [value]="year">{{ year }}</option>
            }
          </select>
          <button class="btn btn-secondary" (click)="loadData()">
            <ng-icon name="iconoirRefresh"></ng-icon>
            Làm mới
          </button>
        </div>
      </header>

      @if (loading()) {
        <div class="loading">Đang tải dữ liệu...</div>
      } @else {
        <div class="stats">
          <div class="stat-card">
            <h3 class="stat-label">Tổng doanh thu</h3>
            <p class="stat-value">{{ formatCurrency(overallStats()?.totalRevenue || 0) }}</p>
          </div>
          <div class="stat-card">
            <h3 class="stat-label">Tổng ván chơi</h3>
            <p class="stat-value">{{ overallStats()?.totalGames || 0 }}</p>
          </div>
          <div class="stat-card">
            <h3 class="stat-label">Tổng phòng</h3>
            <p class="stat-value">{{ overallStats()?.totalRooms || 0 }}</p>
          </div>
          <div class="stat-card">
            <h3 class="stat-label">Người chơi</h3>
            <p class="stat-value">{{ overallStats()?.totalPlayers || 0 }}</p>
          </div>
        </div>

        <h2 class="section-title">Người chơi <small>Tổng: {{ playerTotal() }} người chơi</small></h2>
        <div class="table-card">
            <div class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Người chơi</th>
                    <th class="right">Ván chơi</th>
                    <th class="right">Thắng</th>
                    <th class="right">Tờ mua</th>
                    <th class="right">Tiền thắng</th>
                    <th class="right">Tiền thua</th>
                    <th class="right">Lãi/Lỗ</th>
                  </tr>
                </thead>
                <tbody>
                  @for (player of playerStats(); track player.userId; let i = $index) {
                    <tr>
                      <td>{{ playerOffset + i + 1 }}</td>
                      <td>
                        <div class="player-cell">
                          <div class="avatar">
                            @if (player.avatarUrl) {
                              <img [src]="player.avatarUrl" [alt]="player.displayName" />
                            } @else {
                              <span>{{ (player.displayName || player.username).charAt(0) }}</span>
                            }
                          </div>
                          <div class="info">
                            <span class="name">{{ player.displayName || player.username }}</span>
                            <span class="username">&#64;{{ player.username }}</span>
                          </div>
                        </div>
                      </td>
                      <td class="right">{{ player.gamesPlayed }}</td>
                      <td class="right">{{ player.gamesWon }}</td>
                      <td class="right">{{ player.sheetsPurchased }}</td>
                      <td class="right positive">+{{ formatCurrency(player.totalWinnings) }}</td>
                      <td class="right negative">-{{ formatCurrency(player.totalLosses) }}</td>
                      <td class="right" [class.positive]="player.netProfit > 0" [class.negative]="player.netProfit < 0">
                        {{ formatProfit(player.netProfit) }}
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="8" class="empty">Chưa có dữ liệu</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <!-- Pagination -->
            @if (playerTotal() > playerLimit) {
              <div class="pagination">
                <button
                  class="page-btn"
                  [disabled]="playerOffset === 0"
                  (click)="playerOffset = playerOffset - playerLimit; loadPlayerStats()"
                >
                  <ng-icon name="iconoirNavArrowLeft"></ng-icon>
                </button>
                <span>Trang {{ currentPlayerPage() }} / {{ totalPlayerPages() }}</span>
                <button
                  class="page-btn"
                  [disabled]="playerOffset + playerLimit >= playerTotal()"
                  (click)="playerOffset = playerOffset + playerLimit; loadPlayerStats()"
                >
                  <ng-icon name="iconoirNavArrowRight"></ng-icon>
                </button>
              </div>
            }
        </div>

        <h2 class="section-title">Phòng <small>Tổng: {{ roomTotal() }} phòng</small></h2>
        <div class="table-card">
            <div class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Phòng</th>
                    <th>Chủ phòng</th>
                    <th class="right">Giá/tờ</th>
                    <th class="right">Số ván</th>
                    <th class="right">Số tờ</th>
                    <th class="right">Doanh thu</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  @for (room of roomStats(); track room.roomId; let i = $index) {
                    <tr>
                      <td>{{ roomOffset + i + 1 }}</td>
                      <td>
                        <div class="room-cell">
                          <span class="room-name">{{ room.roomName }}</span>
                          <span class="room-code">{{ room.roomCode }}</span>
                        </div>
                      </td>
                      <td>{{ room.ownerName }}</td>
                      <td class="right">{{ formatCurrency(room.pricePerSheet) }}</td>
                      <td class="right">{{ room.totalGames }}</td>
                      <td class="right">{{ room.totalSheets }}</td>
                      <td class="right">{{ formatCurrency(room.totalRevenue) }}</td>
                      <td>
                        <span class="status-badge" [class]="room.status">
                          {{ getStatusText(room.status) }}
                        </span>
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="8" class="empty">Chưa có dữ liệu</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <!-- Pagination -->
            @if (roomTotal() > roomLimit) {
              <div class="pagination">
                <button
                  class="page-btn"
                  [disabled]="roomOffset === 0"
                  (click)="roomOffset = roomOffset - roomLimit; loadRoomStats()"
                >
                  <ng-icon name="iconoirNavArrowLeft"></ng-icon>
                </button>
                <span>Trang {{ currentRoomPage() }} / {{ totalRoomPages() }}</span>
                <button
                  class="page-btn"
                  [disabled]="roomOffset + roomLimit >= roomTotal()"
                  (click)="roomOffset = roomOffset + roomLimit; loadRoomStats()"
                >
                  <ng-icon name="iconoirNavArrowRight"></ng-icon>
                </button>
              </div>
            }
        </div>

            <!-- Monthly Chart -->
            <div class="chart-section">
              <h2>Doanh thu theo tháng - {{ selectedYear }}</h2>
              <div class="chart-scroll">
                <div class="chart-bars">
                  @for (month of overallStats()?.monthlyStats || []; track month.month) {
                    <div class="chart-bar-wrapper">
                      <div
                        class="chart-bar"
                        [style.height.%]="getBarHeight(month.revenue)"
                        [title]="formatCurrency(month.revenue)"
                      >
                        <span class="bar-value">{{ formatShortCurrency(month.revenue) }}</span>
                      </div>
                      <span class="bar-label">T{{ month.month }}</span>
                    </div>
                  }
                </div>
              </div>
            </div>

            <!-- Top Lists -->
            <div class="top-lists">
              <div class="top-list">
                <h3>
                  Top 5 người chơi
                </h3>
                <div class="list-items">
                  @for (player of topPlayers(); track player.userId; let i = $index) {
                    <div class="list-item">
                      <span class="rank">{{ i + 1 }}</span>
                      <div class="player-info">
                        <span class="name">{{ player.displayName || player.username }}</span>
                        <span class="sub">{{ player.gamesWon }} thắng / {{ player.gamesPlayed }} ván</span>
                      </div>
                      <span class="value" [class.positive]="player.netProfit > 0" [class.negative]="player.netProfit < 0">
                        {{ formatProfitShort(player.netProfit) }}
                      </span>
                    </div>
                  } @empty {
                    <div class="empty">Chưa có dữ liệu</div>
                  }
                </div>
              </div>

              <div class="top-list">
                <h3>
                  Top 5 phòng
                </h3>
                <div class="list-items">
                  @for (room of topRooms(); track room.roomId; let i = $index) {
                    <div class="list-item">
                      <span class="rank">{{ i + 1 }}</span>
                      <div class="player-info">
                        <span class="name">{{ room.roomName }}</span>
                        <span class="sub">{{ room.totalGames }} ván</span>
                      </div>
                      <span class="value">{{ formatShortCurrency(room.totalRevenue) }}</span>
                    </div>
                  } @empty {
                    <div class="empty">Chưa có dữ liệu</div>
                  }
                </div>
              </div>
            </div>
      }
    </div>
  `,
  styleUrls: ['../admin-shared.scss'],
  styles: [`
    .header-actions select { min-height: 44px; border-radius: var(--radius-input); background-color: var(--card); font-size: 14px; }
    .section-title { font-size: 14px; font-weight: 700; margin: 14px 0 8px; }
    .section-title small { margin-left: 8px; font-size: 12px; font-weight: 400; color: var(--muted); }

    .chart-section, .top-list { background: var(--card); border: 1px solid var(--line); border-radius: var(--radius-card); padding: 14px; min-width: 0; }
    .chart-section { margin-top: 14px; }
    .chart-section h2, .top-list h3 { font-size: 14px; font-weight: 700; }
    .chart-scroll { overflow-x: auto; }
    .chart-bars { display: flex; justify-content: space-between; align-items: flex-end; height: 230px; min-width: 440px; padding-top: 30px; }
    .chart-bar-wrapper { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: flex-end; max-width: 60px; height: 100%; }
    .chart-bar { position: relative; width: 70%; max-width: 40px; min-height: 4px; background: var(--red); border-radius: 6px 6px 0 0; transition: height 0.3s ease; }
    .chart-bar:hover { background: var(--gold); }
    .bar-value { position: absolute; top: -18px; left: 50%; transform: translateX(-50%); font-family: var(--font-num); font-size: 12px; color: var(--muted); white-space: nowrap; }
    .bar-label { margin-top: 6px; font-size: 12px; color: var(--muted); }

    .top-lists { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; margin-top: 14px; }
    .list-items { margin-top: 6px; }
    .list-item { display: flex; align-items: center; gap: 10px; min-height: 48px; border-bottom: 1px solid var(--line); }
    .list-item:last-child { border-bottom: none; }
    .rank { flex-shrink: 0; display: flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; background: var(--paper); font-family: var(--font-num); font-weight: 700; color: var(--muted); }
    .list-item:nth-child(1) .rank { background: var(--gold); color: var(--ink); }
    .list-item:nth-child(2) .rank, .list-item:nth-child(3) .rank { background: var(--gold-soft); color: var(--ink); }
    .player-info { display: flex; flex: 1; flex-direction: column; min-width: 0; }
    .player-info .name { font-size: 14px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .player-info .sub { font-size: 12px; color: var(--muted); }
    .list-item .value { font-family: var(--font-num); font-weight: 700; font-size: 18px; }

    .positive { color: var(--green); }
    .negative { color: var(--red); }

    .player-cell { display: flex; align-items: center; gap: 10px; }
    .player-cell .avatar { flex-shrink: 0; display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; overflow: hidden; background: var(--gold-soft); font-weight: 700; }
    .player-cell .avatar img { width: 100%; height: 100%; object-fit: cover; }
    .player-cell .info, .room-cell { display: flex; flex-direction: column; }
    .player-cell .name, .room-name { font-weight: 600; }
    .username, .room-code { font-size: 12px; color: var(--muted); }

    .status-badge { display: inline-block; padding: 3px 10px; border-radius: 12px; font-size: 12px; font-weight: 600; }
    .status-badge.waiting { background: var(--gold-soft); color: var(--ink); }
    .status-badge.playing { background: var(--green); color: var(--card); }
    .status-badge.closed { background: var(--paper); color: var(--muted); }

    @media (min-width: 1280px) {
      .top-lists { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
  `],
})
export class DashboardComponent implements OnInit {
  private statsService = inject(AdminStatsService);

  loading = signal(false);

  // Year filter
  selectedYear = new Date().getFullYear();
  availableYears = signal<number[]>([new Date().getFullYear()]);

  // Overall stats
  overallStats = signal<OverallStats | null>(null);
  topPlayers = signal<PlayerStats[]>([]);
  topRooms = signal<RoomStats[]>([]);

  // Player stats with pagination
  playerStats = signal<PlayerStats[]>([]);
  playerTotal = signal(0);
  playerOffset = 0;
  playerLimit = 20;

  // Room stats with pagination
  roomStats = signal<RoomStats[]>([]);
  roomTotal = signal(0);
  roomOffset = 0;
  roomLimit = 20;

  // Computed
  maxRevenue = computed(() => {
    const stats = this.overallStats();
    if (!stats?.monthlyStats) return 1;
    return Math.max(...stats.monthlyStats.map(m => m.revenue), 1);
  });

  // Plain methods: the offsets are not signals, so computed() would keep showing page 1
  currentPlayerPage = () => Math.floor(this.playerOffset / this.playerLimit) + 1;
  totalPlayerPages = computed(() => Math.ceil(this.playerTotal() / this.playerLimit));

  currentRoomPage = () => Math.floor(this.roomOffset / this.roomLimit) + 1;
  totalRoomPages = computed(() => Math.ceil(this.roomTotal() / this.roomLimit));

  ngOnInit() {
    this.loadAvailableYears();
    this.loadData();
  }

  loadAvailableYears() {
    this.statsService.getAvailableYears().subscribe({
      next: (years) => {
        if (years.length > 0) {
          this.availableYears.set(years);
          if (!years.includes(this.selectedYear)) {
            this.selectedYear = years[0];
          }
        }
      },
    });
  }

  onYearChange() {
    this.playerOffset = 0;
    this.roomOffset = 0;
    this.loadData();
  }

  loadData() {
    this.loading.set(true);
    this.loadOverallStats();
    this.loadTopPlayers();
    this.loadTopRooms();
    this.loadPlayerStats();
    this.loadRoomStats();
  }

  loadOverallStats() {
    this.statsService.getOverallStats(this.selectedYear).subscribe({
      next: (stats) => {
        this.overallStats.set(stats);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  loadTopPlayers() {
    this.statsService.getTopPlayers(5, this.selectedYear).subscribe({
      next: (players) => this.topPlayers.set(players),
    });
  }

  loadTopRooms() {
    this.statsService.getTopRooms(5, this.selectedYear).subscribe({
      next: (rooms) => this.topRooms.set(rooms),
    });
  }

  loadPlayerStats() {
    this.statsService.getPlayerStats(this.selectedYear, this.playerLimit, this.playerOffset).subscribe({
      next: (res) => {
        this.playerStats.set(res.data);
        this.playerTotal.set(res.total);
      },
    });
  }

  loadRoomStats() {
    this.statsService.getRoomStats(this.selectedYear, this.roomLimit, this.roomOffset).subscribe({
      next: (res) => {
        this.roomStats.set(res.data);
        this.roomTotal.set(res.total);
      },
    });
  }

  getBarHeight(revenue: number): number {
    const max = this.maxRevenue();
    return max > 0 ? (revenue / max) * 100 : 0;
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('vi-VN').format(value) + 'đ';
  }

  formatShortCurrency(value: number): string {
    const absValue = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (absValue >= 1000000) {
      return sign + (absValue / 1000000).toFixed(1) + 'M';
    } else if (absValue >= 1000) {
      return sign + (absValue / 1000).toFixed(0) + 'K';
    }
    return value.toString();
  }

  formatProfit(value: number): string {
    const sign = value > 0 ? '+' : '';
    return sign + this.formatCurrency(value);
  }

  formatProfitShort(value: number): string {
    const sign = value > 0 ? '+' : '';
    return sign + this.formatShortCurrency(value);
  }

  getStatusText(status: string): string {
    switch (status) {
      case 'waiting': return 'Chờ';
      case 'playing': return 'Đang chơi';
      case 'closed': return 'Đã đóng';
      default: return status;
    }
  }
}
