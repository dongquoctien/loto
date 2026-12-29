/**
 * Pure netting helpers for the settlement views. Amounts are whole đồng.
 * No imports on purpose so it can be checked on its own.
 */

export interface DebtInput {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  amount: number;
  gameCount: number;
}

export interface CounterpartLine {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  /** What they owe me, before netting */
  owedToMe: number;
  owedToMeCount: number;
  /** What I owe them, before netting */
  iOwe: number;
  iOweCount: number;
  /** Positive: they pay me. Negative: I pay them. */
  net: number;
}

/** One netted line per counterpart, biggest receivable first. */
export function netByCounterpart(owedToMe: DebtInput[], iOwe: DebtInput[]): CounterpartLine[] {
  const lines = new Map<number, CounterpartLine>();
  const lineFor = (d: DebtInput): CounterpartLine => {
    let line = lines.get(d.userId);
    if (!line) {
      line = {
        userId: d.userId,
        displayName: d.displayName,
        avatarUrl: d.avatarUrl,
        owedToMe: 0,
        owedToMeCount: 0,
        iOwe: 0,
        iOweCount: 0,
        net: 0,
      };
      lines.set(d.userId, line);
    }
    return line;
  };

  for (const d of owedToMe) {
    const line = lineFor(d);
    line.owedToMe += d.amount;
    line.owedToMeCount += d.gameCount;
    line.net += d.amount;
  }
  for (const d of iOwe) {
    const line = lineFor(d);
    line.iOwe += d.amount;
    line.iOweCount += d.gameCount;
    line.net -= d.amount;
  }

  return [...lines.values()].sort((a, b) => b.net - a.net || a.userId - b.userId);
}

export interface Balance {
  userId: number;
  /** Positive: receives. Negative: pays. */
  net: number;
}

export interface Transfer {
  fromId: number;
  toId: number;
  amount: number;
}

export interface Settlement {
  /** False when the balances do not sum to zero; no transfers are proposed then. */
  balanced: boolean;
  transfers: Transfer[];
}

/**
 * Greedy settlement: the largest debtor pays the largest creditor until everyone is at zero.
 * At most (people with a non-zero balance - 1) transfers.
 */
export function settle(balances: Balance[]): Settlement {
  const sum = balances.reduce((total, b) => total + b.net, 0);
  if (sum !== 0 || balances.some((b) => !Number.isSafeInteger(b.net))) {
    return { balanced: false, transfers: [] };
  }

  const open = (sign: 1 | -1) =>
    balances.filter((b) => b.net * sign > 0).map((b) => ({ userId: b.userId, left: b.net * sign }));
  const creditors = open(1);
  const debtors = open(-1);
  const transfers: Transfer[] = [];

  while (creditors.length && debtors.length) {
    creditors.sort((a, b) => b.left - a.left || a.userId - b.userId);
    debtors.sort((a, b) => b.left - a.left || a.userId - b.userId);
    const to = creditors[0];
    const from = debtors[0];
    const amount = Math.min(to.left, from.left);
    transfers.push({ fromId: from.userId, toId: to.userId, amount });
    to.left -= amount;
    from.left -= amount;
    if (to.left === 0) creditors.shift();
    if (from.left === 0) debtors.shift();
  }

  return { balanced: true, transfers };
}
