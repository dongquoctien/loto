import { Component, signal, inject, Output, EventEmitter, OnInit, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { environment } from '../../../environments/environment';
import { ImageCropperComponent } from './image-cropper.component';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, ImageCropperComponent],
  template: `
    <div class="profile-page" (click)="onBackdrop($event)">
     <div class="popup" role="dialog" aria-modal="true" aria-labelledby="profile-title">
      <header class="t-header page-header">
        @if (!isNewUser) {
          <button type="button" class="back-btn" aria-label="Quay lại" (click)="closed.emit()">
            <svg class="ico-back" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          <svg class="ico-x" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        }
        <h2 id="profile-title" class="t-title">{{ isNewUser ? 'Chào mừng bạn!' : 'Hồ sơ' }}</h2>
      </header>

      <form class="body" (ngSubmit)="onSave()">
        @if (isNewUser || uploadError()) {
          <div class="messages">
            @if (isNewUser) {
              <div class="welcome-message">
                Hãy cập nhật hồ sơ của bạn để mọi người nhận ra bạn trong phòng chơi.
                Đừng quên tải lên mã QR chuyển khoản để nhận thưởng nhé!
              </div>
            }
            @if (uploadError()) {
              <div class="error-message" role="alert">{{ uploadError() }}</div>
            }
          </div>
        }

        <div class="panel main">
          <div class="avatar-section">
            @if (user()?.avatarUrl) {
              <img [src]="user()?.avatarUrl" alt="Ảnh đại diện" class="avatar" />
            } @else {
              <div class="avatar avatar-placeholder">{{ user()?.displayName?.charAt(0)?.toUpperCase() || '?' }}</div>
            }
            <label class="upload-btn">
              Đổi ảnh
              <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" (change)="onAvatarUpload($event)" hidden />
            </label>
          </div>

          <div class="form-group">
            <label for="profileName">Tên hiển thị</label>
            <input id="profileName" type="text" [(ngModel)]="displayName" name="displayName" />
          </div>
        </div>

        <div class="t-card qr-section">
          <span class="qr-title">Mã QR nhận tiền</span>
          @if (user()?.qrCodeUrl) {
            <img [src]="user()?.qrCodeUrl" alt="Mã QR chuyển khoản" class="qr-image" />
          }
          <label class="t-btn gold qr-btn">
            {{ user()?.qrCodeUrl ? 'Tải ảnh QR khác' : 'Tải lên mã QR' }}
            <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" (change)="onQrUpload($event)" hidden />
          </label>
        </div>

        <div class="panel actions">
          <button type="submit" class="t-btn" [disabled]="saving()" aria-live="polite">
            {{ saving() ? 'Đang lưu...' : success() ? 'Đã lưu ✓' : isNewUser ? 'Hoàn tất hồ sơ' : 'Lưu' }}
          </button>
          @if (isNewUser) {
            <button type="button" class="text-btn skip" (click)="closed.emit()">Bỏ qua, để sau</button>
          } @else {
            <button type="button" class="text-btn" (click)="logout()">Đăng xuất</button>
          }
        </div>
      </form>
     </div>
    </div>

    @if (cropperFile()) {
      <app-image-cropper
        [imageFile]="cropperFile()!"
        [shape]="cropperShape()"
        [title]="cropperShape() === 'circle' ? 'Cắt Ảnh Đại Diện' : 'Cắt Mã QR'"
        [outputSize]="cropperShape() === 'circle' ? 400 : 600"
        (cropped)="onCropped($event)"
        (cancel)="closeCropper()"
      />
    }
  `,
  styles: [`
    .profile-page {
      position: fixed;
      inset: 0;
      z-index: 1000;
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      background: var(--paper);
      color: var(--ink);
      padding: env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left);
    }
    .popup { flex: 1 0 auto; display: flex; flex-direction: column; }
    .ico-x { display: none; }
    .page-header { min-height: 64px; flex-shrink: 0; }
    .page-header h2 { font-size: 20px; }
    .back-btn {
      display: flex; align-items: center; justify-content: center;
      width: 44px; height: 44px; margin-left: -10px; color: var(--card);
    }
    .back-btn svg { width: 24px; height: 24px; }

    .body {
      flex: 1 0 auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
      width: 100%;
      max-width: 480px;
      margin: 0 auto;
      padding: 12px 13px calc(16px + env(safe-area-inset-bottom));
    }
    .messages { display: flex; flex-direction: column; gap: 8px; }
    .welcome-message, .error-message {
      padding: 12px; border-radius: var(--radius-input); font-size: 14px; line-height: 1.5;
      background: var(--gold-soft);
    }
    .error-message { border: 1px solid var(--red); color: var(--red); }

    .main { display: flex; flex-direction: column; gap: 8px; }
    .avatar-section { display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .avatar { width: 92px; height: 92px; flex-shrink: 0; border-radius: 50%; object-fit: cover; }
    .avatar-placeholder {
      display: flex; align-items: center; justify-content: center;
      background: var(--red); color: var(--card); font-size: 34px; font-weight: 700;
    }
    .upload-btn {
      font-family: var(--font-body);
      display: inline-flex; align-items: center; justify-content: center;
      min-height: 44px; padding: 0 22px;
      border: 1px solid var(--line); border-radius: 22px;
      font-size: 14px; font-weight: 700; cursor: pointer;
    }
    .form-group label { display: block; margin-bottom: 4px; font-size: 12px; font-weight: 700; }
    .form-group input {
      width: 100%; min-height: 46px; padding: 10px 12px;
      border: 1px solid var(--line); border-radius: var(--radius-input);
      background: var(--card); color: var(--ink); font-size: 16px;
    }
    .qr-section { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 14px; }
    .qr-title { font-size: 14px; font-weight: 700; }
    .qr-image { width: 160px; max-width: 100%; border-radius: 8px; }
    .qr-btn { min-height: 44px; font-family: var(--font-body); font-weight: 700; font-size: 14px; cursor: pointer; }

    .actions { display: flex; flex-direction: column; gap: 6px; margin-top: auto; }
    .actions .t-btn { width: 100%; min-height: 52px; font-size: 18px; }
    .text-btn { min-height: 48px; color: var(--red); font-family: var(--font-body); font-weight: 700; font-size: 14px; }
    .text-btn.skip { color: var(--muted); }

    @media (min-width: 768px) {
      .profile-page { align-items: center; justify-content: center; padding: 24px; background: var(--overlay); overflow: hidden; }
      .popup {
        flex: 0 1 auto; width: min(680px, 100%); max-height: 100%; overflow-y: auto;
        border-radius: 22px; background: var(--paper); box-shadow: 0 24px 60px rgba(42, 26, 18, 0.35);
      }
      .page-header { min-height: 56px; }
      .back-btn { order: 3; margin: 0 0 0 auto; }
      .ico-back { display: none; }
      .ico-x { display: block; }
      .body {
        flex: 0 0 auto;
        display: grid;
        grid-template-columns: minmax(0, 320px) minmax(0, 288px);
        grid-template-areas: 'messages messages' 'main qr' 'actions qr' '. qr';
        grid-template-rows: auto auto auto 1fr;
        justify-content: center;
        column-gap: 16px;
        row-gap: 0;
        max-width: none;
        padding: 16px;
      }
      .messages { grid-area: messages; margin-bottom: 12px; }
      .panel { background: var(--card); border: 1px solid var(--line); padding: 14px; }
      .main { grid-area: main; border-bottom: none; border-radius: var(--radius-card) var(--radius-card) 0 0; padding-bottom: 8px; }
      .actions {
        grid-area: actions; margin-top: 0; padding-top: 0;
        border-top: none; border-radius: 0 0 var(--radius-card) var(--radius-card);
      }
      .qr-section { grid-area: qr; align-self: start; }
      .qr-title { align-self: flex-start; font-size: 12px; }
      .qr-image { width: 192px; }
      .upload-btn { align-self: stretch; border-color: var(--paper); background: var(--paper); }
      .avatar-section .upload-btn { width: 100%; }
      .qr-btn { align-self: stretch; }
      .text-btn { min-height: 44px; }
    }
  `],
})
export class ProfileComponent implements OnInit {
  private authService = inject(AuthService);
  private http = inject(HttpClient);

  @Input() isNewUser = false;
  @Output() closed = new EventEmitter<void>();

  private readonly allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  private readonly maxFileSize = 5 * 1024 * 1024; // 5MB

  user = this.authService.user;
  displayName = '';
  saving = signal(false);
  success = signal(false);
  uploadError = signal<string | null>(null);

  // Cropper state
  cropperFile = signal<File | null>(null);
  cropperShape = signal<'circle' | 'square'>('circle');
  private cropperField = '';

  ngOnInit() {
    this.displayName = this.user()?.displayName || '';
  }

  onAvatarUpload(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // reset so same file can be re-selected
    if (!file) return;
    if (!this.validateImage(file)) return;
    this.cropperField = 'avatarUrl';
    this.cropperShape.set('circle');
    this.cropperFile.set(file);
  }

  onQrUpload(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!this.validateImage(file)) return;
    this.cropperField = 'qrCodeUrl';
    this.cropperShape.set('square');
    this.cropperFile.set(file);
  }

  onCropped(croppedFile: File) {
    this.closeCropper();
    this.uploadFile(croppedFile, this.cropperField);
  }

  closeCropper() {
    this.cropperFile.set(null);
  }

  private validateImage(file: File): boolean {
    this.uploadError.set(null);
    if (!this.allowedTypes.includes(file.type)) {
      this.uploadError.set('Chỉ chấp nhận file ảnh (JPG, PNG, GIF, WebP)');
      return false;
    }
    if (file.size > this.maxFileSize) {
      this.uploadError.set('Ảnh không được vượt quá 5MB');
      return false;
    }
    return true;
  }

  logout() {
    this.authService.logout();
  }

  onBackdrop(event: Event): void {
    if (event.target === event.currentTarget && !this.isNewUser) this.closed.emit();
  }

  onSave() {
    this.saving.set(true);
    this.http
      .put(`${environment.apiUrl}/user/profile`, {
        displayName: this.displayName,
      })
      .subscribe({
        next: (user: any) => {
          this.authService.updateUser(user);
          this.saving.set(false);
          this.success.set(true);
          if (this.isNewUser) {
            setTimeout(() => this.closed.emit(), 1500);
          } else {
            setTimeout(() => this.success.set(false), 3000);
          }
        },
        error: () => this.saving.set(false),
      });
  }

  private uploadFile(file: File, field: string) {
    const failed = () => this.uploadError.set('Chưa tải ảnh lên được, bạn thử lại nhé');
    this.uploadError.set('');
    const formData = new FormData();
    formData.append('file', file);

    this.http.post<{ url: string }>(`${environment.apiUrl}/upload/image`, formData).subscribe({
      next: (res) => {
        const baseUrl = environment.apiUrl.replace(/\/api$/, '');
        const fullUrl = `${baseUrl}${res.url}`;
        this.http
          .put(`${environment.apiUrl}/user/profile`, { [field]: fullUrl })
          .subscribe({
            next: (user: any) => this.authService.updateUser(user),
            error: failed,
          });
      },
      error: failed,
    });
  }
}
