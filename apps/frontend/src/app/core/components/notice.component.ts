import { Component, ElementRef, HostListener, effect, inject, viewChild } from '@angular/core';
import { NoticeService } from '../services/notice.service';

@Component({
  selector: 'app-notice',
  standalone: true,
  template: `
    @if (notices.current(); as n) {
      <div class="t-overlay" (click)="notices.close()">
        <div class="t-dialog box" role="alertdialog" aria-modal="true" aria-labelledby="notice-title" aria-describedby="notice-text" (click)="$event.stopPropagation()">
          @if (n.picture) {
            <img [src]="'/stickers/tet/' + n.picture + '.svg'" alt="" />
          }
          <h3 id="notice-title" class="t-title">{{ n.title }}</h3>
          <p id="notice-text">{{ n.message }}</p>
          @if (n.copy) {
            <input type="text" readonly aria-label="Link để chép" [value]="n.copy" (focus)="selectAll($event)" />
          }
          <button #ok type="button" class="t-btn" (click)="notices.close()">Đã hiểu</button>
        </div>
      </div>
    }
  `,
  styles: [`
    .t-overlay { z-index: 3000; }
    .box { display: flex; flex-direction: column; gap: 10px; text-align: center; padding-bottom: calc(18px + env(safe-area-inset-bottom, 0px)); }
    img { width: 110px; height: 110px; align-self: center; object-fit: contain; }
    h3 { margin: 0; font-size: 22px; color: var(--red); }
    p { margin: 0; font-size: 15px; line-height: 1.5; }
    input { width: 100%; min-height: 44px; padding: 0 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--paper); color: var(--ink); font-size: 16px; text-align: center; }
  `],
})
export class NoticeComponent {
  protected notices = inject(NoticeService);
  private ok = viewChild<ElementRef<HTMLButtonElement>>('ok');

  constructor() {
    effect(() => this.ok()?.nativeElement.focus());
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.notices.close();
  }

  selectAll(event: Event) {
    (event.target as HTMLInputElement).select();
  }
}
