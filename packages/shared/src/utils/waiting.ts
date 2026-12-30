import { TicketData } from '../types/ticket.types';
import { checkNearWins } from './win-checker';

/** Every line one number away from complete, keyed so that a newly waiting line can be told apart. */
export function getWaitingLines(
  tickets: TicketData[],
  calledNumbers: Set<number>,
  markedByTicket: Map<number, Set<number>>,
  enabledWinTypes: { horizontal: boolean; vertical: boolean; diagonal: boolean },
): { key: string; missingNumber: number }[] {
  const lines: { key: string; missingNumber: number }[] = [];
  for (const ticket of tickets) {
    const marked = markedByTicket.get(ticket.id);
    if (!marked) continue;
    const effective = new Set([...marked].filter((n) => calledNumbers.has(n)));
    for (const { winType, lineDetails, missingNumber } of checkNearWins(ticket, effective, enabledWinTypes)) {
      if (calledNumbers.has(missingNumber)) continue;
      lines.push({ key: `${ticket.id}:${winType}:${JSON.stringify(lineDetails)}`, missingNumber });
    }
  }
  return lines;
}

/**
 * The numbers a player is waiting for ("đang đợi"): not called yet, and each one would complete
 * a line given what the player has actually ticked. Sorted, without duplicates.
 */
export function getWaitingNumbers(
  tickets: TicketData[],
  calledNumbers: Set<number>,
  markedByTicket: Map<number, Set<number>>,
  enabledWinTypes: { horizontal: boolean; vertical: boolean; diagonal: boolean },
): number[] {
  const lines = getWaitingLines(tickets, calledNumbers, markedByTicket, enabledWinTypes);
  return [...new Set(lines.map((line) => line.missingNumber))].sort((a, b) => a - b);
}
