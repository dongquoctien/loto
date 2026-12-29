import { Component, Input, ElementRef, ViewChild, AfterViewChecked, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-called-numbers-header',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="called-numbers-container">
      <div class="stats">
        <span class="count">{{ calledNumbers.length }}/90</span>
      </div>
      <div class="numbers-scroll" #scrollContainer>
        @for (num of calledNumbers; track num; let i = $index) {
          <span class="number-ball"
                [attr.data-num]="num"
                [class.latest]="i === calledNumbers.length - 1 && highlightNumber === null"
                [class.recent]="i >= calledNumbers.length - 3 && highlightNumber === null"
                [class.search-highlight]="num === highlightNumber">
            {{ num }}
          </span>
        }
      </div>
      @if (showBall && lastCalled !== null) {
        <div class="last-called">
          <span class="big-number">{{ lastCalled }}</span>
        </div>
      }
    </div>
  `,
  styles: [`
    .called-numbers-container {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 12px;
      background: var(--card);
      border-bottom: 1px solid var(--line);
    }
    .stats { flex-shrink: 0; }
    .count {
      background: var(--gold);
      color: var(--ink);
      padding: 3px 10px;
      border-radius: 12px;
      font: 700 16px var(--font-num);
    }
    .numbers-scroll {
      flex: 1;
      min-width: 0;
      display: flex;
      gap: 4px;
      overflow-x: auto;
      padding: 6px 4px;
    }
    .numbers-scroll::-webkit-scrollbar { height: 4px; }
    .number-ball {
      flex-shrink: 0;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font: 700 17px var(--font-num);
      border: 2px solid var(--line);
      color: var(--ink);
      transition: transform 0.3s;
    }
    .number-ball.recent { background: var(--red); border-color: var(--red); color: var(--card); }
    .number-ball.latest {
      background: var(--gold);
      border-color: var(--gold);
      color: var(--ink);
      animation: popIn 0.4s ease-out;
    }
    @keyframes popIn {
      0% { transform: scale(0); opacity: 0; }
      60% { transform: scale(1.3); }
      100% { transform: scale(1); opacity: 1; }
    }
    .last-called { flex-shrink: 0; }
    .big-number {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background: var(--red);
      border: 3px solid var(--gold);
      color: var(--card);
      font: 700 26px var(--font-num);
    }
    .number-ball.search-highlight {
      background: var(--green);
      border-color: var(--gold);
      color: var(--card);
      transform: scale(1.25);
      z-index: 1;
      animation: searchPulse 1s ease-in-out infinite;
    }
    @keyframes searchPulse {
      50% { box-shadow: 0 0 0 4px var(--gold); }
    }
  `],
})
export class CalledNumbersHeaderComponent implements AfterViewChecked, OnChanges {
  @Input() calledNumbers: number[] = [];
  @Input() lastCalled: number | null = null;
  @Input() highlightNumber: number | null = null;
  @Input() showBall = true;

  @ViewChild('scrollContainer') scrollContainer!: ElementRef<HTMLDivElement>;

  private prevLength = 0;

  ngAfterViewChecked() {
    if (this.calledNumbers.length !== this.prevLength && this.scrollContainer) {
      this.prevLength = this.calledNumbers.length;
      if (this.highlightNumber === null) {
        const el = this.scrollContainer.nativeElement;
        el.scrollLeft = el.scrollWidth;
      }
    }
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['highlightNumber'] && this.highlightNumber !== null) {
      this.scrollToNumber(this.highlightNumber);
    }
  }

  private scrollToNumber(num: number) {
    if (!this.scrollContainer) return;
    const container = this.scrollContainer.nativeElement;
    const ball = container.querySelector(`[data-num="${num}"]`) as HTMLElement;
    if (ball) {
      ball.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }
}
