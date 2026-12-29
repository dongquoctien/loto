import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="auth-page login">
      <div class="hero">
        <div class="lanterns" aria-hidden="true">
          @for (short of [true, false, false, true]; track $index) {
            <svg viewBox="0 0 52 110" preserveAspectRatio="xMidYMin meet" [class.short]="short">
              <g [attr.transform]="short ? 'translate(0 -24)' : null">
                <path d="M26 0V40" stroke="var(--red-deep)" stroke-width="2" />
                <ellipse cx="26" cy="64" rx="26" ry="23" fill="var(--red)" />
                <path d="M26 42V86M16 43C8 55 8 73 16 85M36 43C44 55 44 73 36 85" fill="none" stroke="var(--gold)" stroke-width="2" />
                <path d="M15 38h22v7H15zM15 83h22v7H15z" fill="var(--gold)" />
                <path d="M18 90v13M26 90v16M34 90v13" stroke="var(--gold)" stroke-width="2" />
              </g>
            </svg>
          }
        </div>
        <h1>Lô Tô Tết</h1>
        <img class="sticker" src="/stickers/tet/nam-moi.svg" alt="Chúc mừng năm mới" />
        <p class="tagline">Rủ cả nhà vô chơi</p>
      </div>

      <div class="auth-card">
        <h2>Đăng nhập</h2>

        @if (error()) {
          <div class="error-message" role="alert">{{ error() }}</div>
        }

        <form (ngSubmit)="onLogin()">
          <div class="form-group">
            <label for="username">Tên đăng nhập</label>
            <input
              id="username"
              type="text"
              [(ngModel)]="username"
              name="username"
              required
              autocomplete="username"
              placeholder="Nhập tên đăng nhập"
            />
          </div>

          <div class="form-group">
            <label for="password">Mật khẩu</label>
            <input
              id="password"
              type="password"
              [(ngModel)]="password"
              name="password"
              required
              autocomplete="current-password"
              placeholder="Nhập mật khẩu"
            />
          </div>

          <button type="submit" class="t-btn submit" [disabled]="loading()">
            {{ loading() ? 'Đang xử lý...' : 'Vào chơi' }}
          </button>
        </form>

        <p class="auth-link">
          Chưa có tên? <a routerLink="/register" queryParamsHandling="preserve">Đăng ký</a>
        </p>
      </div>
    </div>
  `,
  styleUrl: '../auth.styles.scss',
})
export class LoginComponent {
  username = '';
  password = '';
  loading = signal(false);
  error = signal('');

  constructor(
    private authService: AuthService,
    private router: Router,
  ) {}

  onLogin() {
    this.loading.set(true);
    this.error.set('');

    this.authService.login(this.username, this.password).subscribe({
      next: () => {
        const returnUrl = this.router.parseUrl(this.router.url).queryParams['returnUrl'];
        this.router.navigateByUrl(returnUrl || '/lobby');
      },
      error: (err) => {
        this.error.set(err.error?.message || 'Đăng nhập thất bại');
        this.loading.set(false);
      },
    });
  }
}
