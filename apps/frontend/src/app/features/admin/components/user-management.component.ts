import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  iconoirPlus,
  iconoirRefresh,
  iconoirXmark,
  iconoirShieldCheck,
  iconoirUser,
  iconoirNavArrowLeft,
  iconoirNavArrowRight,
  iconoirProhibition,
  iconoirCheckCircle,
} from '@ng-icons/iconoir';
import { AdminUserService, AdminUser, CreateUserDto, UpdateUserDto, UserRole } from '../services/admin-user.service';

@Component({
  selector: 'app-user-management',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIcon],
  viewProviders: [
    provideIcons({
      iconoirPlus,
      iconoirRefresh,
      iconoirXmark,
      iconoirShieldCheck,
      iconoirUser,
      iconoirNavArrowLeft,
      iconoirNavArrowRight,
      iconoirProhibition,
      iconoirCheckCircle,
    }),
  ],
  template: `
    <div class="page-header">
      <h1>Người dùng</h1>
      <div class="header-actions">
        <button class="btn btn-secondary" (click)="loadUsers()">
          <ng-icon name="iconoirRefresh"></ng-icon>
          Làm mới
        </button>
        <button class="btn btn-primary" (click)="openCreateDialog()">
          <ng-icon name="iconoirPlus"></ng-icon>
          Thêm user
        </button>
      </div>
    </div>

    <!-- Stats -->
    <div class="stats">
      <div class="stat-card">
        <div class="stat-value">{{ total() }}</div>
        <div class="stat-label">Tổng user</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">{{ adminCount() }}</div>
        <div class="stat-label">Admin</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">{{ bannedCount() }}</div>
        <div class="stat-label">Bị ban</div>
      </div>
    </div>

    <!-- Users Table -->
    <div class="table-card">
      <div class="table-scroll">
      <table class="users-table">
        <thead>
          <tr>
            <th>User</th>
            <th>Email</th>
            <th>Vai trò</th>
            <th>Trạng thái</th>
            <th>Ngày tạo</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          @for (user of users(); track user.id) {
            <tr [class.banned]="user.isBanned">
              <td>
                <div class="user-cell">
                  <div class="avatar">
                    @if (user.avatarUrl) {
                      <img [src]="user.avatarUrl" [alt]="user.displayName" />
                    } @else {
                      <span>{{ user.displayName?.charAt(0)?.toUpperCase() || '?' }}</span>
                    }
                  </div>
                  <div class="user-info">
                    <div class="display-name">{{ user.displayName }}</div>
                    <div class="username">&#64;{{ user.username }}</div>
                  </div>
                </div>
              </td>
              <td>{{ user.email }}</td>
              <td>
                <span class="role-badge" [class.admin]="user.role === 'admin'">
                  <ng-icon [name]="user.role === 'admin' ? 'iconoirShieldCheck' : 'iconoirUser'"></ng-icon>
                  {{ user.role === 'admin' ? 'Admin' : 'User' }}
                </span>
              </td>
              <td>
                @if (user.isBanned) {
                  <span class="status-badge banned">
                    <ng-icon name="iconoirProhibition"></ng-icon>
                    Bị ban
                  </span>
                } @else {
                  <span class="status-badge active">
                    <ng-icon name="iconoirCheckCircle"></ng-icon>
                    Hoạt động
                  </span>
                }
              </td>
              <td>{{ formatDate(user.createdAt) }}</td>
              <td>
                <div class="action-buttons">
                  <button class="row-btn" (click)="openEditDialog(user)">Sửa</button>
                  <button class="row-btn" (click)="openPasswordDialog(user)" title="Đổi mật khẩu">
                    Mật khẩu
                  </button>
                  <button class="row-btn" (click)="toggleBan(user)">
                    {{ user.isBanned ? 'Gỡ ban' : 'Ban' }}
                  </button>
                  <button class="row-btn" (click)="confirmDelete(user)">Xóa</button>
                </div>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6" class="empty-cell">
                @if (loading()) {
                  Đang tải...
                } @else {
                  Chưa có user nào
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
      </div>
    </div>

    <!-- Pagination -->
    @if (totalPages() > 1) {
      <div class="pagination">
        <button
          class="page-btn"
          [disabled]="currentPage() === 1"
          (click)="goToPage(currentPage() - 1)">
          <ng-icon name="iconoirNavArrowLeft"></ng-icon>
        </button>
        <span class="page-info">Trang {{ currentPage() }} / {{ totalPages() }}</span>
        <button
          class="page-btn"
          [disabled]="currentPage() >= totalPages()"
          (click)="goToPage(currentPage() + 1)">
          <ng-icon name="iconoirNavArrowRight"></ng-icon>
        </button>
      </div>
    }

    <!-- Create/Edit Dialog -->
    @if (showDialog()) {
      <div class="t-overlay" (click)="closeDialog()">
      <div class="t-dialog" (click)="$event.stopPropagation()">
        <div class="dialog-header">
          <h2>{{ editingUser() ? 'Sửa User' : 'Thêm User Mới' }}</h2>
          <button class="close-btn" (click)="closeDialog()">
            <ng-icon name="iconoirXmark"></ng-icon>
          </button>
        </div>
        <form (ngSubmit)="saveUser()">
          <div class="form-group">
            <label>Username</label>
            <input
              [(ngModel)]="form.username"
              name="username"
              required
              placeholder="username"
              [disabled]="!!editingUser()" />
          </div>
          <div class="form-group">
            <label>Email</label>
            <input
              type="email"
              [(ngModel)]="form.email"
              name="email"
              required
              placeholder="email@example.com" />
          </div>
          @if (!editingUser()) {
            <div class="form-group">
              <label>Mật khẩu</label>
              <input
                type="password"
                [(ngModel)]="form.password"
                name="password"
                required
                minlength="6"
                placeholder="Tối thiểu 6 ký tự" />
            </div>
          }
          <div class="form-group">
            <label>Tên hiển thị</label>
            <input
              [(ngModel)]="form.displayName"
              name="displayName"
              placeholder="Tên hiển thị" />
          </div>
          <div class="form-group">
            <label>Vai trò</label>
            <select [(ngModel)]="form.role" name="role">
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div class="dialog-actions">
            <button type="button" class="btn btn-secondary" (click)="closeDialog()">Hủy</button>
            <button type="submit" class="btn btn-primary" [disabled]="saving()">
              {{ saving() ? 'Đang lưu...' : 'Lưu' }}
            </button>
          </div>
        </form>
      </div>
      </div>
    }

    <!-- Reset Password Dialog -->
    @if (passwordTarget()) {
      <div class="t-overlay" (click)="passwordTarget.set(null)">
      <div class="t-dialog dialog-sm" (click)="$event.stopPropagation()">
        <div class="dialog-header">
          <h2>Đổi mật khẩu</h2>
          <button class="close-btn" (click)="passwordTarget.set(null)">
            <ng-icon name="iconoirXmark"></ng-icon>
          </button>
        </div>
        <form (ngSubmit)="resetPassword()">
          <div class="dialog-body">
            <p>Đổi mật khẩu cho user: <strong>{{ passwordTarget()?.username }}</strong></p>
            <div class="form-group">
              <label>Mật khẩu mới</label>
              <input
                type="password"
                [(ngModel)]="newPassword"
                name="newPassword"
                required
                minlength="6"
                placeholder="Tối thiểu 6 ký tự" />
            </div>
          </div>
          <div class="dialog-actions">
            <button type="button" class="btn btn-secondary" (click)="passwordTarget.set(null)">Hủy</button>
            <button type="submit" class="btn btn-primary" [disabled]="saving() || newPassword.length < 6">
              {{ saving() ? 'Đang lưu...' : 'Đổi mật khẩu' }}
            </button>
          </div>
        </form>
      </div>
      </div>
    }

    <!-- Delete Confirmation Dialog -->
    @if (deleteTarget()) {
      <div class="t-overlay" (click)="deleteTarget.set(null)">
      <div class="t-dialog dialog-sm" (click)="$event.stopPropagation()">
        <div class="dialog-header">
          <h2>Xác nhận xóa</h2>
        </div>
        <div class="dialog-body">
          <p>Bạn có chắc muốn xóa user "<strong>{{ deleteTarget()?.username }}</strong>"?</p>
          <p class="warning">Hành động này không thể hoàn tác. Tất cả dữ liệu của user sẽ bị xóa.</p>
        </div>
        <div class="dialog-actions">
          <button class="btn btn-secondary" (click)="deleteTarget.set(null)">Hủy</button>
          <button class="btn btn-danger" (click)="deleteUser()" [disabled]="saving()">
            {{ saving() ? 'Đang xóa...' : 'Xóa' }}
          </button>
        </div>
      </div>
      </div>
    }
  `,
  styleUrls: ['../admin-shared.scss'],
  styles: [`
    .users-table tr.banned { background: var(--gold-soft); }
    .user-cell { display: flex; align-items: center; gap: 10px; }
    .avatar { flex-shrink: 0; display: flex; align-items: center; justify-content: center; width: 36px; height: 36px; overflow: hidden; background: var(--gold-soft); font-weight: 700; }
    .avatar img { width: 100%; height: 100%; object-fit: cover; }
    .display-name { font-weight: 600; }
    .username { font-size: 12px; color: var(--muted); }
    .role-badge, .status-badge { display: inline-flex; align-items: center; gap: 4px; }
    .role-badge.admin { font-weight: 700; color: var(--red); }
    .status-badge.active { color: var(--green); }
    .status-badge.banned { color: var(--red); font-weight: 700; }
    .action-buttons { display: flex; flex-wrap: wrap; gap: 5px; min-width: 160px; }
    .users-table { min-width: 640px; }
    .empty-cell { padding: 32px 16px; text-align: center; color: var(--muted); }
    .table-card + .pagination { border-top: none; }

    .stats .stat-card { display: flex; flex-direction: column-reverse; justify-content: flex-end; }
    .stats.stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  `],
})
export class UserManagementComponent implements OnInit {
  private userService = inject(AdminUserService);

  users = signal<AdminUser[]>([]);
  total = signal(0);
  currentPage = signal(1);
  totalPages = signal(1);
  loading = signal(false);
  saving = signal(false);
  showDialog = signal(false);
  editingUser = signal<AdminUser | null>(null);
  deleteTarget = signal<AdminUser | null>(null);
  passwordTarget = signal<AdminUser | null>(null);
  newPassword = '';

  form: CreateUserDto & { role: UserRole } = {
    username: '',
    email: '',
    password: '',
    displayName: '',
    role: 'user',
  };

  adminCount = computed(() => this.users().filter((u) => u.role === 'admin').length);
  bannedCount = computed(() => this.users().filter((u) => u.isBanned).length);

  ngOnInit() {
    this.loadUsers();
  }

  loadUsers() {
    this.loading.set(true);
    this.userService.getAll(this.currentPage(), 20).subscribe({
      next: (res) => {
        this.users.set(res.users);
        this.total.set(res.total);
        this.totalPages.set(res.totalPages);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
  }

  goToPage(page: number) {
    this.currentPage.set(page);
    this.loadUsers();
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('vi-VN');
  }

  openCreateDialog() {
    this.editingUser.set(null);
    this.form = {
      username: '',
      email: '',
      password: '',
      displayName: '',
      role: 'user',
    };
    this.showDialog.set(true);
  }

  openEditDialog(user: AdminUser) {
    this.editingUser.set(user);
    this.form = {
      username: user.username,
      email: user.email,
      password: '',
      displayName: user.displayName,
      role: user.role,
    };
    this.showDialog.set(true);
  }

  closeDialog() {
    this.showDialog.set(false);
    this.editingUser.set(null);
  }

  saveUser() {
    if (!this.form.username || !this.form.email) return;

    this.saving.set(true);
    const editing = this.editingUser();

    if (editing) {
      const dto: UpdateUserDto = {
        email: this.form.email,
        displayName: this.form.displayName,
      };

      // Also change role if different
      const roleChanged = this.form.role !== editing.role;

      this.userService.update(editing.id, dto).subscribe({
        next: (updated) => {
          if (roleChanged) {
            this.userService.changeRole(editing.id, this.form.role).subscribe({
              next: (finalUser) => {
                this.users.update((list) =>
                  list.map((u) => (u.id === finalUser.id ? finalUser : u))
                );
                this.saving.set(false);
                this.closeDialog();
              },
            });
          } else {
            this.users.update((list) =>
              list.map((u) => (u.id === updated.id ? updated : u))
            );
            this.saving.set(false);
            this.closeDialog();
          }
        },
        error: () => {
          this.saving.set(false);
        },
      });
    } else {
      if (!this.form.password || this.form.password.length < 6) return;

      this.userService.create(this.form).subscribe({
        next: (created) => {
          this.users.update((list) => [created, ...list]);
          this.total.update((t) => t + 1);
          this.saving.set(false);
          this.closeDialog();
        },
        error: () => {
          this.saving.set(false);
        },
      });
    }
  }

  openPasswordDialog(user: AdminUser) {
    this.passwordTarget.set(user);
    this.newPassword = '';
  }

  resetPassword() {
    const target = this.passwordTarget();
    if (!target || this.newPassword.length < 6) return;

    this.saving.set(true);
    this.userService.resetPassword(target.id, this.newPassword).subscribe({
      next: () => {
        this.saving.set(false);
        this.passwordTarget.set(null);
        this.newPassword = '';
      },
      error: () => {
        this.saving.set(false);
      },
    });
  }

  toggleBan(user: AdminUser) {
    this.userService.setBanStatus(user.id, !user.isBanned).subscribe({
      next: (updated) => {
        this.users.update((list) =>
          list.map((u) => (u.id === updated.id ? updated : u))
        );
      },
    });
  }

  confirmDelete(user: AdminUser) {
    this.deleteTarget.set(user);
  }

  deleteUser() {
    const target = this.deleteTarget();
    if (!target) return;

    this.saving.set(true);
    this.userService.delete(target.id).subscribe({
      next: () => {
        this.users.update((list) => list.filter((u) => u.id !== target.id));
        this.total.update((t) => t - 1);
        this.saving.set(false);
        this.deleteTarget.set(null);
      },
      error: () => {
        this.saving.set(false);
      },
    });
  }
}
