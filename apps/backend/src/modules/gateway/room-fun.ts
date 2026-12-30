import { randomInt } from 'crypto';
import type { LixiMode, LuckyPick } from '@loto/shared';

export interface Envelope {
  giverId: number;
  total: number;
  shares: Map<number, number>;
  opened: Set<number>;
}

/** Just-for-fun state. It is not money and is allowed to vanish with a restart. */
export class RoomFun {
  /** sessionId -> userId -> pick */
  readonly picks = new Map<number, Map<number, LuckyPick>>();
  /** finished sessionId -> envelope */
  readonly envelopes = new Map<number, Envelope>();
  private lastThrow = new Map<number, number>();

  picksOf(sessionId: number): LuckyPick[] {
    return [...(this.picks.get(sessionId)?.values() ?? [])];
  }

  setPick(sessionId: number, pick: LuckyPick): void {
    let picks = this.picks.get(sessionId);
    if (!picks) this.picks.set(sessionId, (picks = new Map()));
    picks.set(pick.userId, pick);
  }

  canThrow(userId: number, now = Date.now()): boolean {
    if (now - (this.lastThrow.get(userId) ?? 0) < 1500) return false;
    this.lastThrow.set(userId, now);
    return true;
  }

  /** Everyone gets at least one; the shares add up to the total. */
  static split(total: number, userIds: number[], mode: LixiMode): Map<number, number> {
    const count = userIds.length;
    if (mode === 'even') {
      const base = Math.floor(total / count);
      return new Map(userIds.map((id, i) => [id, base + (i < total % count ? 1 : 0)]));
    }
    const amounts = userIds.map(() => 1);
    let left = total - count;
    for (let i = 0; i < count - 1; i++) {
      const take = randomInt(0, Math.floor((left * 2) / (count - i)) + 1);
      amounts[i] += take;
      left -= take;
    }
    amounts[count - 1] += left;
    return new Map(userIds.map((id, i) => [id, amounts[i]]));
  }
}
