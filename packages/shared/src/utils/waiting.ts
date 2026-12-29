import { TicketData } from '../types/ticket.types';
import { checkNearWins } from './win-checker';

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
  const waiting = new Set<number>();
  for (const ticket of tickets) {
    const marked = markedByTicket.get(ticket.id);
    if (!marked) continue;
    const effective = new Set([...marked].filter((n) => calledNumbers.has(n)));
    for (const { missingNumber } of checkNearWins(ticket, effective, enabledWinTypes)) {
      if (!calledNumbers.has(missingNumber)) waiting.add(missingNumber);
    }
  }
  return [...waiting].sort((a, b) => a - b);
}
