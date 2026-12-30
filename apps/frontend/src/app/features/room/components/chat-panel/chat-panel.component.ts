import { Component, inject, ElementRef, ViewChild, afterRenderEffect, signal, HostListener, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { iconoirChatBubble, iconoirSend, iconoirCheck, iconoirEmoji, iconoirNavArrowDown } from '@ng-icons/iconoir';
import { ChatService } from '@app/core/services/chat.service';
import { AuthService } from '@app/core/services/auth.service';
import { StickerService, Sticker, StickerCategory } from '@app/core/services/sticker.service';
import { ChatMessage, PaymentReportData, PaymentReportPayer } from '@loto/shared';

@Component({
  selector: 'app-chat-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIcon],
  viewProviders: [provideIcons({ iconoirChatBubble, iconoirSend, iconoirCheck, iconoirEmoji, iconoirNavArrowDown })],
  template: `
    <div class="chat-panel">
      <div class="messages-container" #messagesContainer (scroll)="onScroll()">
        @if (chatService.messages().length === 0) {
          <div class="no-messages">
            <ng-icon name="iconoirChatBubble" class="chat-icon"></ng-icon>
            <p>Chưa có tin nhắn</p>
            <p class="hint">Hãy gửi tin nhắn đầu tiên!</p>
          </div>
        } @else {
          @for (message of chatService.messages(); track message.id) {
            <div
              class="message"
              [class.own-message]="message.senderId === currentUserId"
              [class.system-message]="message.type === 'system'"
              [class.payment-message]="message.type === 'payment_report'"
            >
              @if (message.type === 'system') {
                <div class="system-content">{{ message.content }}</div>
              } @else if (message.type === 'payment_report' && message.paymentData) {
                <div class="payment-report-card">
                  <div class="payment-header">
                    <span class="winner-label">{{ message.paymentData.winnerName }} · {{ getWinTypeLabel(message.paymentData.winType) }}</span>
                    <span class="total-amount t-num">+{{ formatCurrency(message.paymentData.totalAmount) }}</span>
                  </div>

                  @if (message.paymentData.winnerQrCodeUrl) {
                    <div class="qr-section">
                      <img [src]="message.paymentData.winnerQrCodeUrl" alt="QR Code" class="qr-code" />
                    </div>
                  }

                  <div class="payers-list">
                    @for (payer of message.paymentData.payers; track payer.userId) {
                      <div
                        class="payer-item"
                        [class.paid]="payer.paid"
                        [class.clickable]="canTogglePaid(message.paymentData, payer)"
                        (click)="onTogglePaid(message, payer)"
                      >
                        <div class="payer-avatar">
                          @if (payer.avatarUrl) {
                            <img [src]="payer.avatarUrl" [alt]="payer.displayName" />
                          } @else {
                            <span>{{ payer.displayName?.charAt(0) || '?' }}</span>
                          }
                        </div>
                        <div class="payer-info">
                          <span class="payer-name">{{ payer.displayName }}</span>
                          <span class="payer-sheets">{{ payer.sheetCount }} tờ · {{ formatCurrency(payer.amount) }}</span>
                        </div>
                        @if (canTogglePaid(message.paymentData, payer)) {
                          <button type="button" class="paid-toggle" [class.done]="payer.paid" [attr.aria-pressed]="payer.paid">
                            @if (payer.paid) {
                              <ng-icon name="iconoirCheck"></ng-icon> Đã trả
                            } @else {
                              {{ payer.userId === currentUserId ? 'Tôi đã trả' : 'Đánh dấu đã trả' }}
                            }
                          </button>
                        } @else {
                          <span class="paid-status" [class.done]="payer.paid">{{ payer.paid ? 'Đã trả' : 'Chưa trả' }}</span>
                        }
                      </div>
                    }
                  </div>

                  <div class="payment-time">{{ formatTime(message.timestamp) }}</div>
                </div>
              } @else if (message.type === 'sticker' && message.stickerId) {
                <div class="sticker-message" [class.own-sticker]="message.senderId === currentUserId">
                  @if (message.senderId !== currentUserId) {
                    <div class="message-avatar">
                      @if (message.senderAvatar) {
                        <img [src]="message.senderAvatar" [alt]="message.senderName" />
                      } @else {
                        <span>{{ message.senderName?.charAt(0) || '?' }}</span>
                      }
                    </div>
                  }
                  <div class="sticker-content">
                    @if (message.senderId !== currentUserId) {
                      <span class="sender-name">
                        {{ message.senderName }}
                        @if (message.senderWinCount && message.senderWinCount > 0) {
                          <span class="win-count-badge" [ngClass]="'rank-' + getRank(message.senderWinCount)"><svg viewBox="0 0 24 24" width="9" height="9" fill="currentColor" aria-hidden="true"><path d="M12 2l3 6.5 7 .9-5.1 4.9 1.3 7L12 17.8 5.8 21.3l1.3-7L2 9.4l7-.9z" /></svg> {{ message.senderWinCount }}</span>
                        }
                      </span>
                    }
                    <img [src]="getStickerUrl(message.stickerId)" class="sticker-image" alt="sticker" />
                    <span class="message-time">{{ formatTime(message.timestamp) }}</span>
                  </div>
                </div>
              } @else {
                @if (message.senderId !== currentUserId) {
                  <div class="message-avatar">
                    @if (message.senderAvatar) {
                      <img [src]="message.senderAvatar" [alt]="message.senderName" />
                    } @else {
                      <span>{{ message.senderName?.charAt(0) || '?' }}</span>
                    }
                  </div>
                }
                <div class="message-content">
                  <div class="message-bubble">
                  @if (message.senderId !== currentUserId) {
                    <span class="sender-name">
                      {{ message.senderName }}
                      @if (message.senderWinCount && message.senderWinCount > 0) {
                        <span class="win-count-badge" [ngClass]="'rank-' + getRank(message.senderWinCount)"><svg viewBox="0 0 24 24" width="9" height="9" fill="currentColor" aria-hidden="true"><path d="M12 2l3 6.5 7 .9-5.1 4.9 1.3 7L12 17.8 5.8 21.3l1.3-7L2 9.4l7-.9z" /></svg> {{ message.senderWinCount }}</span>
                      }
                    </span>
                  }
                  <span class="msg-text">{{ message.content }}</span></div>
                  <span class="message-time">{{ formatTime(message.timestamp) }}</span>
                </div>
              }
            </div>
          }
        }
      </div>

      <!-- Scroll to bottom floating button -->
      @if (showScrollButton()) {
        <button type="button" class="scroll-to-bottom-btn" (click)="scrollToBottomClick()" aria-label="Xuống tin mới nhất">
          <ng-icon name="iconoirNavArrowDown"></ng-icon>
        </button>
      }

      @if (chatService.typingText()) {
        <div class="typing-indicator">
          <div class="typing-dots">
            <span></span>
            <span></span>
            <span></span>
          </div>
          <span class="typing-text">{{ chatService.typingText() }}</span>
        </div>
      }

      <!-- Sticker Picker: sheet above the input on phones, centred card from tablet up -->
      @if (showStickerPicker()) {
        <div class="sticker-scrim" aria-hidden="true"></div>
        <div class="sticker-picker" role="dialog" aria-label="Bảng sticker" (click)="$event.stopPropagation()">
          <div class="sticker-categories">
            @for (cat of stickerCategories(); track cat.id) {
              <button
                type="button"
                class="category-btn"
                [class.active]="selectedCategorySlug() === cat.slug"
                (click)="selectCategory(cat.slug)"
              >
                {{ cat.name }}
              </button>
            }
          </div>
          <div class="sticker-grid">
            @for (sticker of filteredStickers(); track sticker.stickerId) {
              <button type="button" class="sticker-item" [disabled]="!chatService.ready()" (click)="sendSticker(sticker.stickerId)">
                <img [src]="sticker.url" [alt]="sticker.name" loading="lazy" />
              </button>
            } @empty {
              <p class="sticker-empty">Chưa có sticker nào</p>
            }
          </div>
        </div>
      }

      <form class="input-area" (submit)="sendMessage($event)">
        <button type="button" class="sticker-btn" (click)="toggleStickerPicker($event)" aria-label="Sticker">
          <ng-icon name="iconoirEmoji"></ng-icon>
        </button>
        <textarea
          #box
          rows="1"
          [(ngModel)]="newMessage"
          name="message"
          [placeholder]="chatService.ready() ? 'Nhắn tin...' : 'Đang kết nối lại...'"
          autocomplete="off"
          maxlength="500"
          (input)="onTyping(); grow()"
          (keydown.enter)="onEnter($event)"
          (blur)="onStopTyping()"
          (focus)="closeStickerPicker()"
        ></textarea>
        <button type="submit" class="send-btn" [disabled]="!chatService.ready() || !newMessage.trim()" aria-label="Gửi">
          <ng-icon name="iconoirSend"></ng-icon>
        </button>
      </form>
    </div>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .chat-panel {
      display: flex; flex-direction: column; flex: 1; min-height: 0; position: relative;
      background: var(--card); color: var(--ink);
    }
    .messages-container {
      flex: 1; overflow-y: auto; overflow-x: hidden; padding: 12px;
      display: flex; flex-direction: column; gap: 8px;
    }
    .no-messages {
      flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
      text-align: center; color: var(--muted); gap: 4px;
    }
    .chat-icon { font-size: 48px; margin-bottom: 8px; opacity: 0.5; }
    .no-messages .hint { font-size: 12px; }

    .message { display: flex; align-items: flex-end; gap: 8px; max-width: 85%; min-width: 0; }
    .message.own-message { align-self: flex-end; flex-direction: row-reverse; }
    .message.system-message { align-self: center; max-width: 100%; }
    .system-content { font-size: 12px; color: var(--muted); text-align: center; padding: 2px 8px; }

    .message-avatar {
      width: 30px; height: 30px; flex-shrink: 0; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      background: var(--green); color: #fff; font-size: 13px; font-weight: 700;
    }
    .message-avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }

    .message-content { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; }
    .own-message .message-content { align-items: flex-end; }
    .message-bubble {
      max-width: 100%; padding: 6px 12px 8px; border-radius: 16px;
      background: var(--paper); color: var(--ink);
      font-size: 14px; line-height: 1.4; word-break: break-word; overflow-wrap: anywhere;
    }
    .own-message .message-bubble { background: var(--red); color: var(--card); padding: 8px 12px; border-bottom-right-radius: 6px; }
    .sender-name { display: flex; align-items: center; max-width: 200px; font-size: 11px; font-weight: 700; color: var(--green); white-space: nowrap; overflow: hidden; }
    .message-time { font-size: 10px; color: var(--muted); padding: 0 6px; }

    .typing-indicator {
      display: flex; align-items: center; gap: 8px; flex-shrink: 0;
      padding: 4px 12px; font-size: 12px; color: var(--muted);
    }
    .typing-dots { display: flex; gap: 3px; }
    .typing-dots span { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); animation: typing-bounce 1.4s infinite ease-in-out both; }
    .typing-dots span:nth-child(1) { animation-delay: -0.32s; }
    .typing-dots span:nth-child(2) { animation-delay: -0.16s; }
    @keyframes typing-bounce {
      0%, 80%, 100% { transform: scale(0.6); opacity: 0.5; }
      40% { transform: scale(1); opacity: 1; }
    }

    .input-area {
      display: flex; align-items: flex-end; gap: 8px; flex-shrink: 0;
      padding: 10px; border-top: 1px solid var(--line); background: var(--card);
    }
    .input-area textarea {
      flex: 1; min-width: 0; min-height: 48px; height: 48px; padding: 13px 16px; border-radius: 20px; resize: none; overflow-y: hidden;
      background: var(--card); border: 1px solid var(--line); color: var(--ink); font: inherit; font-size: 16px; line-height: 20px; scrollbar-width: thin;
    }
    .msg-text { white-space: pre-wrap; overflow-wrap: anywhere; }
    .sticker-btn, .send-btn {
      width: 48px; height: 48px; flex-shrink: 0; border-radius: 50%;
      display: flex; align-items: center; justify-content: center; font-size: 22px;
    }
    .sticker-btn { background: var(--paper); color: var(--red); }
    .send-btn { background: var(--red); color: var(--gold); }

    /* Payment report card */
    .message.payment-message { width: 100%; max-width: 100%; }
    .payment-report-card {
      width: 100%; overflow: hidden; border: 2px solid var(--red);
      border-radius: var(--radius-card); background: var(--card);
    }
    .payment-header {
      display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px;
      padding: 8px 12px; background: var(--red); color: var(--gold);
    }
    .winner-label { min-width: 0; font-family: var(--font-head); font-size: 14px; overflow-wrap: anywhere; }
    .total-amount { font-size: 18px; white-space: nowrap; }
    .qr-section { display: flex; justify-content: center; padding: 10px; background: #fff; border-bottom: 1px solid var(--line); }
    .qr-code { width: 100%; max-width: 150px; max-height: 150px; height: auto; }
    .payer-item { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-height: 52px; padding: 6px 10px; }
    .payer-item + .payer-item { border-top: 1px solid var(--line); }
    .payer-item.clickable { cursor: pointer; }
    .payer-item.clickable:hover { background: var(--paper); }
    .payer-avatar {
      width: 28px; height: 28px; flex-shrink: 0; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      background: var(--green); color: #fff; font-size: 11px; font-weight: 700;
    }
    .payer-avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
    .payer-info { flex: 1 1 110px; min-width: 0; display: flex; flex-direction: column; }
    /* In a narrow card the button or status drops to its own line instead of squeezing the name */
    .paid-toggle, .paid-status { margin-left: auto; }
    .payer-name { font-size: 13px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .payer-sheets { font-size: 12px; color: var(--muted); }
    .paid-toggle {
      display: flex; align-items: center; justify-content: center; gap: 4px; flex-shrink: 0;
      min-height: 44px; padding: 0 14px; border-radius: 22px; font-size: 13px; font-weight: 700;
      background: var(--gold); color: var(--ink);
    }
    .paid-toggle.done { background: transparent; color: var(--green); }
    .paid-status { flex-shrink: 0; font-size: 13px; font-weight: 700; color: var(--red); }
    .paid-status.done { color: var(--green); }
    .payment-time { padding: 2px 10px 4px; font-size: 10px; color: var(--muted); text-align: right; border-top: 1px solid var(--line); }

    /* Sticker messages */
    .sticker-message { display: flex; align-items: flex-end; gap: 8px; }
    .sticker-message.own-sticker { flex-direction: row-reverse; }
    .sticker-content { display: flex; flex-direction: column; gap: 2px; }
    .own-sticker .sticker-content { align-items: flex-end; }
    .sticker-image { width: 110px; height: 110px; object-fit: contain; }

    /* Sticker picker */
    .sticker-scrim { display: none; }
    .sticker-picker {
      position: absolute; left: 0; right: 0; bottom: 69px; z-index: 100;
      max-height: min(360px, calc(100% - 69px));
      display: flex; flex-direction: column; overflow: hidden;
      background: var(--card); border-top: 4px solid var(--gold); border-radius: 22px 22px 0 0;
      box-shadow: 0 -6px 20px rgba(42, 26, 18, 0.18);
    }
    .sticker-categories {
      display: flex;
      gap: 8px;
      padding: 10px 10px 6px;
      overflow-x: auto;
      overflow-y: hidden;
      flex-shrink: 0;
      flex-wrap: nowrap;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: thin;
      scrollbar-color: var(--line) transparent;
    }
    .sticker-categories::-webkit-scrollbar { height: 4px; }
    .sticker-categories::-webkit-scrollbar-track { background: transparent; }
    .sticker-categories::-webkit-scrollbar-thumb { background: var(--line); border-radius: 2px; }
    .sticker-categories::-webkit-scrollbar-thumb:hover { background: var(--muted); }
    .category-btn {
      flex: 1 0 auto; min-width: 72px; min-height: 44px; padding: 0 16px;
      border-radius: 22px; background: var(--paper); color: var(--ink);
      font-size: 14px; font-weight: 700; white-space: nowrap;
    }
    .category-btn.active { background: var(--red); color: var(--gold); }
    .sticker-grid {
      flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 6px 8px 10px;
      display: grid; grid-template-columns: repeat(auto-fill, minmax(60px, 1fr)); gap: 4px; align-content: start;
    }
    .sticker-item { aspect-ratio: 1; min-width: 0; min-height: 44px; padding: 2px; border-radius: 10px; }
    .sticker-item:hover { background: var(--paper); }
    .sticker-empty { grid-column: 1 / -1; padding: 24px 8px; text-align: center; font-size: 14px; color: var(--muted); }
    .sticker-item img { width: 100%; height: 100%; object-fit: contain; }

    .scroll-to-bottom-btn {
      position: absolute; bottom: 80px; right: 12px; z-index: 50;
      width: 44px; height: 44px; border-radius: 50%; font-size: 20px;
      display: flex; align-items: center; justify-content: center;
      background: var(--card); color: var(--red); border: 1px solid var(--line);
      box-shadow: 0 2px 8px rgba(42, 26, 18, 0.2);
    }

    /* Win count badge */
    .win-count-badge {
      display: inline-flex; align-items: center; gap: 2px; margin-left: 6px; padding: 0 5px;
      border: 1px solid currentColor; border-radius: 6px; font-size: 9px; font-weight: 700;
    }
    .rank-iron { color: #6b6b6b; }
    .rank-bronze { color: #9a5b23; }
    .rank-silver { color: #5f6b7a; }
    .rank-gold { color: #8f6a00; }
    .rank-diamond { color: #14708a; }

    @media (min-width: 768px) {
      .sticker-scrim { display: block; position: fixed; inset: 0; z-index: 1099; background: var(--overlay); }
      .sticker-picker {
        position: fixed; z-index: 1100; inset: 0; margin: auto;
        width: 416px; max-width: calc(100vw - 48px);
        height: fit-content; max-height: min(440px, calc(100dvh - 48px));
        border-radius: 22px;
      }
      .sticker-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
    }

    /* iOS phones - limit height for devices with home indicator */
    @supports (-webkit-touch-callout: none) {
      @media (max-width: 767px) {
        .chat-panel { max-height: 70vh; }
      }
    }
  `]
})
export class ChatPanelComponent implements OnInit {
  @ViewChild('messagesContainer') private messagesContainer!: ElementRef;

  chatService = inject(ChatService);
  private authService = inject(AuthService);
  private stickerService = inject(StickerService);

  newMessage = '';
  @ViewChild('box') private box?: ElementRef<HTMLTextAreaElement>;
  private shouldScrollToBottom = true;
  private isNearBottom = true;
  private lastMessageCount = 0;

  /** Show scroll-to-bottom button when user scrolls up */
  showScrollButton = signal(false);

  /** Sticker picker state */
  showStickerPicker = signal(false);
  selectedCategorySlug = signal<string>('working');
  stickerCategories = signal<StickerCategory[]>([]);

  /** Filtered stickers based on selected category */
  filteredStickers = signal<Sticker[]>([]);

  ngOnInit(): void {
    // Load stickers from API on init
    this.stickerService.getActiveStickers().subscribe((stickers) => {
      // Get categories from loaded stickers
      const categories = this.stickerService.getCategories();
      this.stickerCategories.set(categories);

      // Set default category to first one if available
      const defaultSlug = categories.length > 0 ? categories[0].slug : 'working';
      this.selectedCategorySlug.set(defaultSlug);

      // Filter stickers by default category
      this.filteredStickers.set(stickers.filter((s) => s.category?.slug === defaultSlug));
    });
  }

  get currentUserId(): number | null {
    return this.authService.user()?.id ?? null;
  }

  /**
   * Follow new messages when the reader is at the bottom, or has just sent one. This runs once the
   * list is in the DOM and before it is painted, however the message arrived, so nothing jumps.
   */
  private readonly followNewMessages = afterRenderEffect(() => {
    const count = this.chatService.messages().length;
    const container = this.messagesContainer?.nativeElement;
    if (container && count > this.lastMessageCount && (this.shouldScrollToBottom || this.isNearBottom)) {
      container.scrollTop = container.scrollHeight;
      this.shouldScrollToBottom = false;
      // A picture that sizes itself later is caught a couple of frames on
      this.scrollToBottom();
    }
    this.lastMessageCount = count;
  });

  onScroll(): void {
    const container = this.messagesContainer?.nativeElement;
    if (container) {
      // Check if user is within 100px of bottom
      const threshold = 100;
      const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
      this.isNearBottom = distanceFromBottom < threshold;
      // Show scroll button when user scrolled up more than threshold
      this.showScrollButton.set(distanceFromBottom > threshold);
    }
  }

  sendMessage(event: Event): void {
    event.preventDefault();
    if (!this.chatService.ready() || !this.newMessage.trim()) return; // keep the typed text

    this.chatService.sendMessage(this.newMessage);
    this.newMessage = '';
    this.grow('');
    // Always scroll to bottom when user sends message
    this.shouldScrollToBottom = true;
  }

  /** The box grows with the text: 3 lines on a phone, 4 on a tablet, 5 with a mouse; then it scrolls. */
  grow(value?: string): void {
    const box = this.box?.nativeElement;
    if (!box) return;
    if (value !== undefined) box.value = value;
    const lines = window.innerWidth < 768 ? 3 : matchMedia('(pointer: coarse)').matches ? 4 : 5;
    const max = lines * 20 + 28; // line height, plus padding and border
    box.style.height = '48px';
    const need = box.scrollHeight + 2;
    box.style.height = `${Math.min(max, Math.max(48, need))}px`;
    box.style.overflowY = need > max ? 'auto' : 'hidden';
    const list = this.messagesContainer?.nativeElement;
    if (list && this.isNearBottom) list.scrollTop = list.scrollHeight;
  }

  /** With a keyboard, Enter sends and Shift+Enter breaks the line. On touch, Enter breaks the line. */
  onEnter(event: Event): void {
    const e = event as KeyboardEvent;
    if (e.shiftKey || e.isComposing || matchMedia('(pointer: coarse)').matches) return;
    this.sendMessage(e);
  }

  onTyping(): void {
    this.chatService.onTyping();
  }

  onStopTyping(): void {
    this.chatService.onStopTyping();
  }

  formatTime(timestamp: Date | string): string {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
      maximumFractionDigits: 0,
    }).format(amount);
  }

  getWinTypeLabel(winType: string): string {
    switch (winType) {
      case 'horizontal':
        return 'Kinh ngang';
      case 'vertical':
        return 'Kinh dọc';
      case 'diagonal':
        return 'Kinh chéo';
      default:
        return 'Kinh';
    }
  }

  canTogglePaid(paymentData: PaymentReportData, payer: PaymentReportPayer): boolean {
    // Winner can toggle any payer, payer can toggle themselves
    return (
      this.currentUserId === paymentData.winnerId ||
      this.currentUserId === payer.userId
    );
  }

  onTogglePaid(message: ChatMessage, payer: PaymentReportPayer): void {
    if (!message.paymentData || !this.canTogglePaid(message.paymentData, payer)) {
      return;
    }

    this.chatService.togglePaymentPaid(message.id, payer.userId, !payer.paid);
  }

  /** Toggle sticker picker visibility */
  toggleStickerPicker(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.showStickerPicker.update(v => !v);
  }

  /** Close sticker picker */
  closeStickerPicker(): void {
    this.showStickerPicker.set(false);
  }

  /** Select sticker category */
  selectCategory(categorySlug: string): void {
    this.selectedCategorySlug.set(categorySlug);
    const stickers = this.stickerService.stickers();
    this.filteredStickers.set(stickers.filter((s) => s.category?.slug === categorySlug));
  }

  /** Send a sticker */
  sendSticker(stickerId: string): void {
    this.chatService.sendSticker(stickerId);
    this.showStickerPicker.set(false);
    this.shouldScrollToBottom = true;
  }

  /** Get sticker URL by ID - returns placeholder if not found */
  getStickerUrl(stickerId: string): string {
    const sticker = this.stickerService.getStickerById(stickerId);
    return sticker.url;
  }

  /** Close sticker picker when clicking outside */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.showStickerPicker()) {
      this.closeStickerPicker();
    }
  }

  /** Manual scroll to bottom (from button click) */
  scrollToBottomClick(): void {
    const container = this.messagesContainer?.nativeElement;
    if (container) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth'
      });
    }
    this.showScrollButton.set(false);
  }

  private scrollToBottom(): void {
    try {
      const container = this.messagesContainer?.nativeElement;
      if (container) {
        // Use double requestAnimationFrame to ensure DOM is fully rendered and painted
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            container.scrollTop = container.scrollHeight;
            this.showScrollButton.set(false);
          });
        });
      }
    } catch (err) {
      // Ignore scroll errors
    }
  }

  /** Get rank tier based on win count */
  getRank(winCount: number): string {
    if (winCount >= 151) return 'diamond';
    if (winCount >= 61) return 'gold';
    if (winCount >= 26) return 'silver';
    if (winCount >= 11) return 'bronze';
    return 'iron';
  }
}
