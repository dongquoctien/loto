import { Injectable, signal } from '@angular/core';

export interface Notice {
  title: string;
  message: string;
  /** One of the built-in Tết pictures, by file name. */
  picture?: string;
  /** Text the player should copy by hand. */
  copy?: string;
}

/** The app's own alert box, in place of the browser's. It stays up across a change of page. */
@Injectable({ providedIn: 'root' })
export class NoticeService {
  readonly current = signal<Notice | null>(null);

  show(notice: Notice) {
    this.current.set(notice);
  }

  sessionExpired() {
    this.show({ title: 'Hết phiên đăng nhập', message: 'Bạn đăng nhập lại để chơi tiếp nhé.', picture: 'xiu' });
  }

  close() {
    this.current.set(null);
  }
}
