/**
 * Report Types for Cash Flow Statistics
 */

export interface PlayerDebt {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  amount: number; // Total amount owed
  gameCount: number; // Number of games
  qrCodeUrl?: string | null; // Set for the people I owe
}

export type SettlementStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';

/** A transfer the payer reported. It counts in the ledger once the receiver confirms it. */
export interface SettlementPayment {
  id: number;
  fromUserId: number;
  toUserId: number;
  fromName: string;
  toName: string;
  amount: number;
  status: SettlementStatus;
}

export interface PersonalReport {
  userId: number;
  totalProfit: number; // Positive = profit, Negative = loss
  totalWins: number;
  totalLosses: number;
  gamesPlayed: number;
  owedToMe: PlayerDebt[]; // Others owe me
  iOwe: PlayerDebt[]; // I owe others
  payments: SettlementPayment[]; // Mine, pending or confirmed
}

export interface RoomReportPlayer {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  totalProfit: number;
  wins: number;
  losses: number;
  gamesPlayed: number;
}

export interface RoomReport {
  roomCode: string;
  roomName: string;
  totalGames: number;
  pricePerSheet: number;
  players: RoomReportPlayer[];
}
