import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="auth-page register">
      <header class="t-header phone-bar">
        <a routerLink="/login" queryParamsHandling="preserve" aria-label="Quay lại đăng nhập">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </a>
        <h1 class="t-title">Đăng ký</h1>
      </header>

      <div class="hero">
        <h1>Lô Tô Tết</h1>
        <img class="sticker" src="/stickers/tet/nam-moi.svg" alt="Chúc mừng năm mới" />
        <p class="tagline">Rủ cả nhà vô chơi</p>
      </div>

      <div class="auth-card">
        <h2>Đăng ký</h2>

        @if (error()) {
          <div class="error-message" role="alert">{{ error() }}</div>
        }

        <form (ngSubmit)="onRegister()">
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
            <label for="displayName">Tên hiển thị</label>
            <input
              id="displayName"
              type="text"
              [(ngModel)]="displayName"
              name="displayName"
              placeholder="Tên bạn muốn dùng"
            />
          </div>

          <p class="note">Đặt tên tùy ý. Từ không phù hợp sẽ hiện thành *** khi người khác nhìn thấy.</p>

          <div class="form-group">
            <label for="email">Email</label>
            <input
              id="email"
              type="email"
              [(ngModel)]="email"
              name="email"
              required
              autocomplete="email"
              placeholder="Nhập email"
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
              autocomplete="new-password"
              placeholder="Tối thiểu 6 ký tự"
            />
          </div>

          <button type="submit" class="t-btn submit" [disabled]="loading()">
            {{ loading() ? 'Đang xử lý...' : 'Tạo tài khoản' }}
          </button>
        </form>

        <p class="auth-link">
          Đã có tài khoản? <a routerLink="/login" queryParamsHandling="preserve">Đăng nhập</a>
        </p>
      </div>
    </div>
  `,
  styleUrl: '../auth.styles.scss',
})
export class RegisterComponent {
  username = '';
  email = '';
  displayName = '';
  password = '';
  loading = signal(false);
  error = signal('');

  constructor(
    private authService: AuthService,
    private router: Router,
  ) {}

  onRegister() {
    this.loading.set(true);
    this.error.set('');

    this.authService
      .register(this.username, this.email, this.password, this.displayName || undefined)
      .subscribe({
        next: () => {
          const returnUrl = this.router.parseUrl(this.router.url).queryParams['returnUrl'];
          if (returnUrl) this.router.navigateByUrl(returnUrl);
          else this.router.navigate(['/lobby'], { queryParams: { newUser: true } });
        },
        error: (err) => {
          this.error.set(err.error?.message || 'Đăng ký thất bại');
          this.loading.set(false);
        },
      });
  }
}
