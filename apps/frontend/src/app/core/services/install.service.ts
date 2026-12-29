import { Injectable, computed, signal } from '@angular/core';

/** Chrome's install event; it is not part of the DOM typings. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallMode = 'prompt' | 'ios' | 'in-app' | 'none';

const DISMISS_KEY = 'loto_install_dismissed_at';
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class InstallService {
  private deferred = signal<InstallPromptEvent | null>(null);
  private installed = signal(
    window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as { standalone?: boolean }).standalone === true,
  );
  private dismissed = signal(Date.now() - Number(localStorage.getItem(DISMISS_KEY) ?? 0) < DISMISS_MS);

  private readonly ua = navigator.userAgent;
  private readonly isIos =
    /iphone|ipad|ipod/i.test(this.ua) ||
    (/macintosh/i.test(this.ua) && navigator.maxTouchPoints > 1);
  // Links shared in chat apps open in their built-in browser, which cannot install anything
  private readonly isInApp = /FBAN|FBAV|Instagram|Zalo|Line\/|Messenger/i.test(this.ua);

  readonly mode = computed<InstallMode>(() => {
    if (this.installed() || this.dismissed()) return 'none';
    if (this.isInApp) return 'in-app';
    if (this.deferred()) return 'prompt';
    return this.isIos ? 'ios' : 'none';
  });

  constructor() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.deferred.set(event as InstallPromptEvent);
    });
    window.addEventListener('appinstalled', () => this.installed.set(true));
  }

  async install(): Promise<void> {
    const event = this.deferred();
    if (!event) return;
    await event.prompt();
    const { outcome } = await event.userChoice;
    this.deferred.set(null); // the event can only be used once
    if (outcome === 'dismissed') this.dismiss();
  }

  dismiss(): void {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    this.dismissed.set(true);
  }
}
