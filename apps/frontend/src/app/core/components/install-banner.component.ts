import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { InstallService } from '../services/install.service';

/** "Add to home screen" sheet (dialog from tablet up). Kept off the room screen so it never covers the game. */
@Component({
  selector: 'app-install-banner',
  standalone: true,
  template: `
    @if (visible()) {
      <div class="backdrop">
        <aside class="sheet" aria-label="Cài đặt ứng dụng">
          <div class="head">
            <img src="/android-chrome-192x192.png" alt="" />
            <div>
              <strong class="t-title">Cài Lô Tô lên máy</strong>
              <span>Mở một chạm từ màn hình chính, chơi toàn màn hình</span>
            </div>
          </div>

          @switch (install.mode()) {
            @case ('ios') {
              <ol>
                <li><i class="t-num">1</i><span>Bấm nút <b>Chia sẻ</b> của Safari</span></li>
                <li><i class="t-num">2</i><span>Chọn <b>Thêm vào MH chính</b></span></li>
              </ol>
              <button type="button" class="t-btn ghost" (click)="install.dismiss()">Đã hiểu</button>
            }
            @case ('in-app') {
              <p>Mở menu của ứng dụng này và chọn <b>Mở bằng trình duyệt</b> để cài được.</p>
              <button type="button" class="t-btn ghost" (click)="install.dismiss()">Đã hiểu</button>
            }
            @default {
              <button type="button" class="t-btn" (click)="install.install()">Cài đặt</button>
              <button type="button" class="t-btn ghost later" (click)="install.dismiss()">Để sau</button>
            }
          }
        </aside>
      </div>
    }
  `,
  styles: [
    `
      .backdrop {
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 900;
      }
      .sheet {
        display: flex;
        flex-direction: column;
        gap: 12px;
        max-height: 92dvh;
        overflow-y: auto;
        padding: 18px 18px calc(18px + env(safe-area-inset-bottom, 0px));
        background: var(--card);
        color: var(--ink);
        border-top: 4px solid var(--gold);
        border-radius: 22px 22px 0 0;
        box-shadow: 0 -8px 30px rgba(42, 26, 18, 0.22);
      }
      .head { display: flex; align-items: center; gap: 12px; }
      .head img { width: 56px; height: 56px; flex-shrink: 0; border-radius: 14px; }
      .head div { min-width: 0; display: flex; flex-direction: column; }
      .head strong { font-size: 19px; }
      .head span { font-size: 13px; color: var(--muted); }
      ol { list-style: none; display: flex; flex-direction: column; gap: 10px; }
      li { display: flex; align-items: center; gap: 12px; font-size: 14px; }
      li i {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 34px;
        height: 34px;
        flex-shrink: 0;
        border: 3px solid var(--gold);
        border-radius: 50%;
        background: var(--red);
        color: var(--card);
        font-style: normal;
        font-size: 18px;
      }
      p { font-size: 14px; }
      button { width: 100%; }
      .later { background: transparent; }

      @media (min-width: 768px) {
        .backdrop {
          top: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
          background: var(--overlay);
        }
        .sheet {
          width: 336px;
          max-width: 100%;
          border-radius: 18px;
          text-align: center;
        }
        .head { flex-direction: column; gap: 8px; }
        li { text-align: left; }
        .later { background: var(--paper); }
      }
    `,
  ],
})
export class InstallBannerComponent {
  readonly install = inject(InstallService);
  private router = inject(Router);

  private url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => (e as NavigationEnd).urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  readonly visible = computed(
    () => this.install.mode() !== 'none' && !this.url().startsWith('/room'),
  );
}
