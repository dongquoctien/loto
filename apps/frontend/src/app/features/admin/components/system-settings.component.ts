import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  iconoirFloppyDisk,
  iconoirRefresh,
  iconoirCheck,
  iconoirWarningTriangle,
} from '@ng-icons/iconoir';
import {
  AdminSettingsService,
  SystemSetting,
  SETTING_KEYS,
} from '../services/admin-settings.service';

@Component({
  selector: 'app-system-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIcon],
  viewProviders: [
    provideIcons({
      iconoirFloppyDisk,
      iconoirRefresh,
      iconoirCheck,
      iconoirWarningTriangle,
    }),
  ],
  template: `
    <div class="settings-page">
      <header class="page-header">
        <h1>Cài đặt</h1>
        <button class="btn btn-secondary" (click)="loadSettings()">
          <ng-icon name="iconoirRefresh"></ng-icon>
          Làm mới
        </button>
      </header>

      @if (loading()) {
        <div class="loading">Đang tải...</div>
      } @else {
        <div class="setting-card">
            <div class="setting-info">
              <h2>Ảnh hiện khi sticker không khả dụng</h2>
              <p>
                Ảnh này sẽ hiển thị khi sticker đã bị xóa hoặc không tìm thấy.
                Được sử dụng trong chat khi người dùng gửi sticker không còn tồn tại.
              </p>
            </div>

            <div class="setting-form">
              <div class="preview-section">
                @if (stickerUnavailableUrl()) {
                  <img
                    [src]="stickerUnavailableUrl()"
                    alt="Preview"
                    class="preview-image"
                    (error)="onImageError()"
                  />
                } @else {
                  <div class="preview-placeholder">Chưa có ảnh</div>
                }
              </div>

              <div class="input-section">
                <label for="sticker-unavailable-url">URL ảnh</label>
                <input
                  id="sticker-unavailable-url"
                  type="text"
                  [(ngModel)]="stickerUnavailableUrl"
                  placeholder="https://example.com/image.jpg hoặc /assets/image.jpg"
                  (input)="onUrlChange()"
                />
                <span class="hint">
                  Có thể dùng URL bên ngoài hoặc đường dẫn asset nội bộ (bắt đầu bằng /)
                </span>

                @if (imageError()) {
                  <div class="error-message">
                    <ng-icon name="iconoirWarningTriangle"></ng-icon>
                    Không thể tải ảnh từ URL này
                  </div>
                }
              </div>

              <div class="action-section">
                <button
                  class="btn btn-primary"
                  (click)="saveStickerUnavailable()"
                  [disabled]="saving() || !hasChanges()"
                >
                  @if (saving()) {
                    Đang lưu...
                  } @else if (saved()) {
                    <ng-icon name="iconoirCheck"></ng-icon>
                    Đã lưu
                  } @else {
                    <ng-icon name="iconoirFloppyDisk"></ng-icon>
                    Lưu thay đổi
                  }
                </button>
              </div>
            </div>
        </div>

        <!-- More settings sections can be added here -->
      }
    </div>
  `,
  styleUrls: ['../admin-shared.scss'],
  styles: [`
    .setting-card { padding: 16px; background: var(--card); border: 1px solid var(--line); border-radius: var(--radius-card); }
    .setting-info h2 { margin-bottom: 4px; font-size: 14px; font-weight: 700; }
    .setting-info p { font-size: 13px; line-height: 1.5; color: var(--muted); }
    .setting-form { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; margin-top: 14px; }
    .preview-image, .preview-placeholder { width: 128px; height: 128px; }
    .preview-image { object-fit: contain; }
    .preview-placeholder { display: flex; align-items: center; justify-content: center; text-align: center; background: var(--paper); border-radius: var(--radius-input); font-size: 12px; color: var(--muted); }
    .input-section { display: flex; flex-direction: column; gap: 6px; align-self: stretch; min-width: 0; }
    .input-section label { font-size: 13px; font-weight: 700; }
    .input-section input[type='text'] { width: 100%; min-height: 44px; border-radius: var(--radius-input); }
    .hint { font-size: 12px; color: var(--muted); }
    .error-message { display: flex; align-items: center; gap: 8px; color: var(--red); font-size: 13px; }
  `],
})
export class SystemSettingsComponent implements OnInit {
  private settingsService = inject(AdminSettingsService);

  loading = signal(false);
  saving = signal(false);
  saved = signal(false);
  imageError = signal(false);

  // Sticker unavailable setting
  stickerUnavailableUrl = signal('/assets/sticker-unavailable.jpg');
  originalStickerUnavailableUrl = '';

  ngOnInit() {
    this.loadSettings();
  }

  loadSettings() {
    this.loading.set(true);
    this.settingsService.getAll().subscribe({
      next: (settings) => {
        const stickerSetting = settings.find(
          (s) => s.key === SETTING_KEYS.STICKER_UNAVAILABLE_URL
        );
        if (stickerSetting?.value) {
          this.stickerUnavailableUrl.set(stickerSetting.value);
          this.originalStickerUnavailableUrl = stickerSetting.value;
        }
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
  }

  hasChanges(): boolean {
    return this.stickerUnavailableUrl() !== this.originalStickerUnavailableUrl;
  }

  onUrlChange() {
    this.saved.set(false);
    this.imageError.set(false);
  }

  onImageError() {
    this.imageError.set(true);
  }

  saveStickerUnavailable() {
    const url = this.stickerUnavailableUrl();
    if (!url) return;

    this.saving.set(true);
    this.settingsService
      .update(SETTING_KEYS.STICKER_UNAVAILABLE_URL, {
        value: url,
        description: 'URL ảnh hiển thị khi sticker không khả dụng',
      })
      .subscribe({
        next: () => {
          this.originalStickerUnavailableUrl = url;
          this.saving.set(false);
          this.saved.set(true);

          // Reset saved status after 3 seconds
          setTimeout(() => {
            this.saved.set(false);
          }, 3000);
        },
        error: () => {
          this.saving.set(false);
        },
      });
  }
}
