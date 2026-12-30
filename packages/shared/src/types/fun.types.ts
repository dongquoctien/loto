/** Side games around a round: lucky numbers, thrown stickers, play-money envelopes. */
export const LUCKY_WINDOW = 10;
export const LIXI_TOTALS = [50, 100, 200] as const;
export type LixiMode = 'random' | 'even';

export interface FunPlayer {
  userId: number;
  name: string;
  avatarUrl: string | null;
}

export interface LuckyPick extends FunPlayer {
  number: number;
}

export interface LuckyHit extends LuckyPick {
  /** 1-based position of the call */
  order: number;
}

export interface LixiShare extends FunPlayer {
  amount: number;
}

export interface LixiView {
  /** The finished round the envelope belongs to */
  sessionId: number;
  giver: FunPlayer;
  total: number;
  /** Envelopes not opened yet */
  unopened: number;
  /** Set once this player opened theirs (the giver sees it straight away) */
  shares: LixiShare[] | null;
  /** This player has an envelope waiting */
  mine: boolean;
}

export interface FunState {
  sessionId: number;
  picks: LuckyPick[];
  lixi: LixiView | null;
  /** This player won the last round and has not handed out an envelope */
  canGiveLixi: boolean;
}

export interface ThrownSticker {
  from: FunPlayer;
  to: FunPlayer | null;
  url: string;
}

export interface LeaderboardRow extends FunPlayer {
  net: number;
  wins: number;
  games: number;
}

/** This week's board: the three ahead, the places after them up to tenth, how big the week is, and where the viewer stands. */
export interface WeekBoard {
  top: LeaderboardRow[];
  /** Everyone placed after the podium up to tenth, behind or ahead */
  rest: (LeaderboardRow & { rank: number })[];
  games: number;
  players: number;
  /** Full days left after today; 0 on the last day */
  daysLeft: number;
  /** Null when the viewer has not played this week */
  me: (LeaderboardRow & { rank: number }) | null;
}
