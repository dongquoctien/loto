import { Component, HostListener, input, output } from '@angular/core';
import { LeaderboardRow, WeekBoard } from '@loto/shared';

const PLACE_COLORS = ['#c75a12', '#1f5d3a', '#6b2e7a'];

/** This week's top ten: three on a podium, the rest in a list, and the viewer's own place pinned. */
@Component({
  selector: 'app-week-board',
  standalone: true,
  host: { '[class.sheet]': 'closable()' },
  template: `
    <div class="board">
      @if (closable()) {
        <button type="button" class="x" aria-label="Đóng" (click)="closed.emit()">×</button>
      }
      <div class="rays" aria-hidden="true"></div>
      @for (p of petals; track $index) {
        <span class="petal" aria-hidden="true" [style.left.%]="p.left" [style.animation-duration.s]="p.time" [style.animation-delay.s]="p.delay"></span>
      }
      @for (side of ['l', 'r']; track side) {
        <svg class="lantern" [class.r]="side === 'r'" viewBox="0 0 34 66" aria-hidden="true">
          <path d="M17 0v14" stroke="#F2B705" stroke-width="2"/><rect x="9" y="13" width="16" height="5" rx="2" fill="#F2B705"/>
          <ellipse cx="17" cy="31" rx="15" ry="14" fill="#D7372F" stroke="#F2B705" stroke-width="2"/>
          <path d="M17 17v28M9 20c-5 7-5 15 0 22M25 20c5 7 5 15 0 22" stroke="#F2B705" fill="none" opacity=".7"/>
          <rect x="9" y="44" width="16" height="5" rx="2" fill="#F2B705"/><path d="M13 49v13M17 49v16M21 49v13" stroke="#F2B705" stroke-width="1.6"/>
        </svg>
        <svg class="mai" [class.r]="side === 'r'" viewBox="0 0 110 80" aria-hidden="true">
          <path d="M0 74C30 66 46 52 62 36S88 16 106 12M40 56c4-14 2-22-4-30" stroke="#5A2E14" stroke-width="3" fill="none" stroke-linecap="round"/>
          @for (f of flowers; track $index) {
            <g [attr.transform]="'translate(' + f.x + ' ' + f.y + ')'">
              @for (a of angles; track a) {
                <ellipse fill="#F2B705" [attr.cy]="-f.r * 0.62" [attr.rx]="f.r * 0.45" [attr.ry]="f.r * 0.62" [attr.transform]="'rotate(' + a + ')'"/>
              }
              <circle fill="#C0302A" [attr.r]="f.r * 0.3"/>
            </g>
          }
        </svg>
      }

      <div class="scroll">
      <h2 class="t-title">Bảng vàng tuần này</h2>
      <div class="meta">
        <b>{{ data().games }}</b> ván · <b>{{ data().players }}</b> người ·
        @if (data().daysLeft) { còn <b>{{ data().daysLeft }} ngày</b> chốt bảng } @else { <b>tối nay</b> chốt bảng }
      </div>

      <div class="podium">
        @for (place of order; track place) {
          <div class="spot" [class]="'spot p' + place" [class.empty]="!data().top[place]">
            @if (data().top[place]; as row) {
              @if (place === 0) {
                <svg class="crown" viewBox="0 0 52 34" aria-hidden="true">
                  <path d="M4 30 2 8l13 10L26 2l11 16L50 8l-2 22z" fill="#F2B705" stroke="#FFE28A" stroke-width="2" stroke-linejoin="round"/>
                  <circle cx="26" cy="22" r="4" fill="#C0302A"/><circle cx="13" cy="24" r="2.5" fill="#1F5D3A"/><circle cx="39" cy="24" r="2.5" fill="#1F5D3A"/>
                </svg>
              }
              <span class="ava" [style.background]="colors[place]">
                @if (row.avatarUrl) { <img [src]="row.avatarUrl" alt="" /> } @else { {{ initials(row.name) }} }
              </span>
              <span class="name">{{ row.name }}</span>
              <span class="tag">{{ title(row, place) }}</span>
              <span class="t-num net">{{ money(row.net) }}</span>
            } @else {
              <span class="ava">?</span>
              <span class="name">Còn trống</span>
              <small>Ai vô?</small>
            }
            <span class="t-num step">{{ place + 1 }}</span>
          </div>
        }
      </div>
      <div class="floor"></div>

      @if (data().rest.length) {
        <ol class="list">
          @for (row of data().rest; track row.userId) {
            <li [class.mine]="row.userId === data().me?.userId">
              <b class="t-num rank">{{ row.rank }}</b>
              <span class="ava" [style.background]="colors[row.rank % colors.length]">
                @if (row.avatarUrl) { <img [src]="row.avatarUrl" alt="" /> } @else { {{ initials(row.name) }} }
              </span>
              <span class="who"><span>{{ row.name }}{{ row.userId === data().me?.userId ? ' (Bạn)' : '' }}</span><small>{{ row.games }} ván · Kinh {{ row.wins }}</small></span>
              <b class="t-num val" [class.minus]="row.net < 0">{{ money(row.net) }}</b>
            </li>
          }
        </ol>
      }
      </div>

      <div class="me">
        @if (data().me; as me) {
          <b class="t-num rank">{{ me.rank }}</b>
          <span class="ava">
            @if (me.avatarUrl) { <img [src]="me.avatarUrl" alt="" /> } @else { {{ initials(me.name) }} }
          </span>
          <span class="who">Bạn đang hạng {{ me.rank }}<small>{{ me.games }} ván · Kinh {{ me.wins }}</small></span>
          <b class="t-num val" [class.minus]="me.net < 0">{{ money(me.net) }}</b>
        } @else {
          <span class="who">Bạn chưa chơi ván nào tuần này<small>Vô một ván để có tên trên bảng</small></span>
        }
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .board { position: relative; overflow: hidden; padding: 0 0 16px; text-align: center; color: var(--card); border: 4px solid var(--gold); border-radius: 24px; background: radial-gradient(120% 80% at 50% 0%, #c0302a 0%, var(--red) 45%, var(--red-deep) 100%); box-shadow: 0 14px 34px rgba(110, 16, 13, .35); }
    .board::before { content: ''; position: absolute; inset: 6px; border: 1.5px dashed rgba(242, 183, 5, .55); border-radius: 16px; pointer-events: none; }
    .rays { position: absolute; left: 50%; top: 235px; width: 760px; height: 760px; margin: -380px 0 0 -380px; border-radius: 50%; background: repeating-conic-gradient(rgba(242, 183, 5, .16) 0 8deg, transparent 8deg 20deg); -webkit-mask: radial-gradient(#000 20%, transparent 68%); mask: radial-gradient(#000 20%, transparent 68%); animation: spin 24s linear infinite; }
    .petal { position: absolute; top: -14px; width: 10px; height: 10px; background: var(--gold); border-radius: 60% 0 60% 0; opacity: .85; animation: fall linear infinite; }
    .lantern { position: absolute; top: 0; left: 14px; width: 34px; transform-origin: top center; animation: swing 3.2s ease-in-out infinite; }
    .lantern.r { left: auto; right: 14px; animation-delay: -1.6s; }
    .mai { position: absolute; top: 128px; left: -6px; width: 110px; pointer-events: none; }
    .mai.r { left: auto; right: -6px; transform: scaleX(-1); }
    .scroll { position: relative; padding: 54px 16px 0; }
    .list { position: relative; list-style: none; margin: 10px 0 0; padding: 0; overflow: hidden; border-radius: 14px; background: var(--card); color: var(--ink); text-align: left; }
    .list li { display: flex; align-items: center; gap: 10px; min-height: 50px; padding: 5px 12px; border-top: 1px solid var(--line); }
    .list li:first-child { border-top: 0; }
    .list li.mine { background: var(--gold-soft); }
    .list .rank { width: 22px; flex-shrink: 0; text-align: center; font-size: 19px; color: var(--red); }
    .list .ava { width: 32px; height: 32px; border: 0; box-shadow: none; font-size: 12px; }
    .list .who > span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .list .val { flex-shrink: 0; font-size: 17px; }
    /* Phone popup: a bottom sheet whose list scrolls while the viewer's own row stays put */
    :host(.sheet) { display: flex; flex-direction: column; min-height: 0; }
    :host(.sheet) .board { display: flex; flex-direction: column; min-height: 0; border-bottom: 0; border-radius: 24px 24px 0 0; padding-bottom: env(safe-area-inset-bottom, 0px); }
    :host(.sheet) .scroll { flex: 0 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 60px 14px 0; scrollbar-width: none; }
    :host(.sheet) .me { flex-shrink: 0; }
    :host(.sheet) .lantern.r { right: 64px; }
    .x { position: absolute; top: 10px; right: 10px; z-index: 5; width: 44px; height: 44px; border-radius: 50%; border: 2px solid var(--gold); background: var(--card); color: var(--red); font-size: 26px; line-height: 1; box-shadow: 0 3px 8px rgba(0, 0, 0, .3); }
    h2 { position: relative; font-size: 26px; color: var(--gold); text-shadow: 0 3px 0 var(--red-deep); }
    .meta { position: relative; display: inline-block; margin-top: 6px; padding: 4px 14px; border-radius: 20px; background: rgba(0, 0, 0, .22); font-size: 12px; }
    .meta b { color: var(--gold); }
    .podium { position: relative; display: grid; grid-template-columns: 1fr 1.18fr 1fr; gap: 8px; align-items: end; margin-top: 14px; }
    .spot { display: flex; flex-direction: column; align-items: center; gap: 3px; min-width: 0; }
    .ava { width: 56px; height: 56px; flex-shrink: 0; overflow: hidden; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 19px; color: #fff; border: 3px solid var(--card); box-shadow: 0 4px 10px rgba(0, 0, 0, .3); }
    .ava img { width: 100%; height: 100%; object-fit: cover; }
    .p0 .ava { width: 84px; height: 84px; font-size: 28px; border: 4px solid var(--gold); box-shadow: 0 0 0 4px rgba(242, 183, 5, .3), 0 6px 16px rgba(0, 0, 0, .35); }
    .crown { position: relative; z-index: 1; width: 52px; margin-bottom: -8px; animation: bob 1.8s ease-in-out infinite; }
    .name { max-width: 100%; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; line-height: 1.25; font-weight: 700; font-size: 14px; }
    .p0 .name { font-family: var(--font-title, 'Alfa Slab One', serif); font-weight: 400; font-size: 19px; }
    .tag { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; opacity: .85; }
    .p0 .tag { max-width: none; padding: 2px 8px; border-radius: 12px; background: var(--gold); color: var(--ink); font-weight: 700; opacity: 1; }
    .net { font-size: 20px; color: var(--gold-soft); }
    .p0 .net { font-size: 36px; line-height: 1.05; color: var(--gold); }
    .step { align-self: stretch; margin-top: 4px; display: flex; align-items: center; justify-content: center; border-radius: 12px 12px 0 0; background: linear-gradient(#ffe28a, var(--gold) 40%, #c98f00); color: var(--red-deep); box-shadow: inset 0 3px 0 rgba(255, 255, 255, .6); font-size: 34px; }
    .p0 .step { height: 76px; font-size: 48px; }
    .p1 .step { height: 52px; }
    .p2 .step { height: 38px; font-size: 28px; }
    .empty .ava { background: transparent; border: 3px dashed rgba(255, 253, 247, .6); box-shadow: none; color: rgba(255, 253, 247, .8); }
    .empty small { font-size: 11px; color: var(--gold-soft); }
    .empty .step { background: rgba(255, 253, 247, .14); color: rgba(255, 253, 247, .6); box-shadow: none; }
    .floor { position: relative; height: 8px; border-radius: 0 0 8px 8px; background: #c98f00; }
    .me { position: relative; display: flex; align-items: center; gap: 10px; margin: 12px 14px 0; padding: 10px 12px; min-height: 58px; text-align: left; border-radius: 14px; border: 2px solid var(--gold); background: var(--card); color: var(--ink); }
    .me .rank { min-width: 22px; font-size: 24px; color: var(--red); }
    .me .ava { width: 36px; height: 36px; font-size: 14px; background: var(--red); border: 0; box-shadow: none; }
    .who { flex: 1; min-width: 0; font-weight: 700; font-size: 14px; }
    .who small { display: block; font-weight: 400; font-size: 12px; color: var(--muted); }
    .val { font-size: 20px; color: var(--green); }
    .val.minus { color: var(--red); }
    /* Small phones: the amounts must stay inside their own step */
    @media (max-width: 400px) {
      h2 { font-size: clamp(20px, 6.4vw, 26px); }
      .p0 .name { font-size: 16px; }
      .p0 .net { font-size: clamp(20px, 6.6vw, 30px); }
      .net { font-size: clamp(15px, 4.6vw, 20px); }
      .me { gap: 8px; padding: 10px 8px; }
      .me .ava { display: none; }
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes swing { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(6deg); } }
    @keyframes bob { 50% { transform: translateY(-5px) rotate(-4deg); } }
    @keyframes fall { to { transform: translate(30px, 620px) rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) {
      .rays, .lantern, .crown { animation: none; }
      .petal { display: none; }
    }
  `],
})
export class WeekBoardComponent {
  data = input.required<WeekBoard>();
  /** Shown as a popup: gets a close button and scrolls inside itself */
  closable = input(false);
  closed = output<void>();

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.closable()) this.closed.emit();
  }

  /** Second place on the left, the leader in the middle, third on the right */
  readonly order = [1, 0, 2];
  readonly colors = PLACE_COLORS;
  readonly angles = [0, 72, 144, 216, 288];
  readonly flowers = [{ x: 34, y: 24, r: 11 }, { x: 66, y: 32, r: 13 }, { x: 98, y: 13, r: 9 }, { x: 20, y: 66, r: 8 }];
  readonly petals = Array.from({ length: 12 }, (_, i) => ({ left: (i * 37 + 9) % 96, time: 6 + (i % 5), delay: -((i * 1.3) % 8) }));

  initials(name: string): string {
    return name.trim().split(/\s+/).slice(-2).map((w) => w.charAt(0)).join('').toUpperCase();
  }

  title(row: LeaderboardRow, place: number): string {
    if (place === 0) return `Thần Tài · Kinh ${row.wins} ván`;
    return row.games <= 2 ? 'Lộc lá' : `Kinh ${row.wins} ván`;
  }

  money(value: number): string {
    return `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toLocaleString('vi-VN')}đ`;
  }
}
