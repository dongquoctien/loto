import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  iconoirLogOut,
  iconoirMenu,
  iconoirXmark,
} from '@ng-icons/iconoir';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, RouterModule, NgIcon],
  viewProviders: [
    provideIcons({
      iconoirLogOut,
      iconoirMenu,
      iconoirXmark,
    }),
  ],
  template: `
    <div class="admin-layout">
      <!-- Mobile Header -->
      <header class="mobile-header">
        <button
          class="menu-btn"
          aria-label="Mở menu"
          [attr.aria-expanded]="sidebarOpen"
          (click)="sidebarOpen = !sidebarOpen"
        >
          <ng-icon [name]="sidebarOpen ? 'iconoirXmark' : 'iconoirMenu'"></ng-icon>
        </button>
        <h1>Lô Tô Admin</h1>
      </header>

      <!-- Sidebar -->
      <aside class="sidebar" [class.open]="sidebarOpen">
        <div class="sidebar-header">
          <h2>Lô Tô Admin</h2>
        </div>
        <nav class="sidebar-nav">
          <a routerLink="dashboard" routerLinkActive="active" class="nav-item" (click)="sidebarOpen = false">
            Thống kê
          </a>
          <a routerLink="users" routerLinkActive="active" class="nav-item" (click)="sidebarOpen = false">
            Người dùng
          </a>
          <a routerLink="rooms" routerLinkActive="active" class="nav-item" (click)="sidebarOpen = false">
            Phòng
          </a>
          <a routerLink="stickers" routerLinkActive="active" class="nav-item" (click)="sidebarOpen = false">
            Sticker
          </a>
          <a routerLink="settings" routerLinkActive="active" class="nav-item" (click)="sidebarOpen = false">
            Cài đặt
          </a>
          <div class="nav-divider"></div>
          <a routerLink="/lobby" class="nav-item" (click)="sidebarOpen = false">
            Về Lobby
          </a>
        </nav>
        <div class="sidebar-footer">
          <button class="logout-btn" (click)="logout()">
            <ng-icon name="iconoirLogOut"></ng-icon>
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      <!-- Backdrop for mobile -->
      @if (sidebarOpen) {
        <div class="backdrop" (click)="sidebarOpen = false"></div>
      }

      <!-- Main Content -->
      <main class="main-content">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [`
    .admin-layout { min-height: 100vh; display: flex; background: var(--paper); color: var(--ink); }

    .mobile-header {
      display: none; position: fixed; top: 0; left: 0; right: 0; z-index: 100;
      min-height: 56px; padding: env(safe-area-inset-top) 8px 0; align-items: center; gap: 8px;
      background: var(--red-deep); color: var(--card);
    }
    .mobile-header h1 { font-family: var(--font-head); font-weight: 400; font-size: 18px; }
    .menu-btn { display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; font-size: 24px; }

    .sidebar {
      position: fixed; top: 0; left: 0; bottom: 0; z-index: 200; width: 200px;
      display: flex; flex-direction: column; background: var(--red-deep); color: var(--card);
      padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
    }
    .sidebar-header { padding: 18px 16px 10px; }
    .sidebar-header h2 { font-family: var(--font-head); font-weight: 400; font-size: 19px; }
    .sidebar-nav { flex: 1; overflow-y: auto; padding: 8px; }
    .nav-item {
      display: flex; align-items: center; min-height: 44px; padding: 0 12px; margin-bottom: 2px;
      border-radius: 8px; color: var(--card); font-size: 14px; font-weight: 700; text-decoration: none;
    }
    .nav-item:hover { background: rgba(255, 253, 247, 0.12); }
    .nav-item.active { background: var(--gold); color: var(--ink); }
    .nav-divider { height: 1px; background: rgba(255, 253, 247, 0.2); margin: 10px 4px; }
    .sidebar-footer { padding: 8px; }
    .logout-btn {
      display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 0 12px;
      border-radius: 8px; color: var(--gold-soft); font-size: 14px;
    }
    .logout-btn:hover { background: rgba(255, 253, 247, 0.12); }
    .logout-btn ng-icon { font-size: 20px; }

    .main-content { flex: 1; min-width: 0; margin-left: 200px; padding: 18px 16px; }
    .backdrop { display: none; position: fixed; inset: 0; z-index: 150; background: var(--overlay); }

    @media (max-width: 767.98px) {
      .mobile-header { display: flex; }
      .sidebar { width: 240px; max-width: 80vw; transform: translateX(-100%); visibility: hidden; transition: transform 0.25s ease, visibility 0.25s; }
      .sidebar.open { transform: translateX(0); visibility: visible; }
      .backdrop { display: block; }
      .main-content { margin-left: 0; padding: calc(68px + env(safe-area-inset-top)) 12px 16px; }
    }
  `],
})
export class AdminComponent {
  private authService = inject(AuthService);
  private router = inject(Router);

  sidebarOpen = false;

  logout() {
    this.authService.logout();
  }
}
