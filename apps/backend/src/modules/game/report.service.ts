import { BadRequestException, Injectable, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GameSessionEntity } from './entities/game-session.entity';
import { GameResultEntity } from './entities/game-result.entity';
import { PurchasedSheetEntity } from './entities/purchased-sheet.entity';
import { RoomService } from '../room/room.service';
import { UserEntity } from '../user/user.entity';
import {
  PersonalReport,
  RoomReport,
  PlayerDebt,
  RoomReportPlayer,
  SettlementPayment,
  SettlementStatus,
  LeaderboardRow, WeekBoard,
} from '@loto/shared';
import { In, MoreThanOrEqual } from 'typeorm';
import { SettlementPaymentEntity } from './entities/settlement-payment.entity';

@Injectable()
export class ReportService {
  constructor(
    @InjectRepository(GameSessionEntity)
    private sessionRepo: Repository<GameSessionEntity>,
    @InjectRepository(GameResultEntity)
    private resultRepo: Repository<GameResultEntity>,
    @InjectRepository(PurchasedSheetEntity)
    private purchasedSheetRepo: Repository<PurchasedSheetEntity>,
    @Inject(forwardRef(() => RoomService))
    private roomService: RoomService,
    @InjectRepository(UserEntity)
    private userRepo: Repository<UserEntity>,
    @InjectRepository(SettlementPaymentEntity)
    private paymentRepo: Repository<SettlementPaymentEntity>,
  ) {}

  /** One report at a time per room, so two taps cannot both create the same transfer. */
  private paymentQueues = new Map<number, Promise<unknown>>();

  /** The payer reports a transfer. The amount is whatever they still owe that person. */
  async reportPayment(roomId: number, fromUserId: number, toUserId: number) {
    const run = async (): Promise<SettlementPayment> => {
      const report = await this.getPersonalReport(fromUserId, roomId);
      if (report.payments.some((p) => p.status === 'pending' && p.fromUserId === fromUserId && p.toUserId === toUserId)) {
        throw new BadRequestException('Bạn đã báo chuyển rồi, đang chờ xác nhận');
      }
      const sum = (debts: PlayerDebt[]) =>
        debts.filter((d) => d.userId === toUserId).reduce((total, d) => total + d.amount, 0);
      let owed = sum(report.iOwe) - sum(report.owedToMe);
      for (const p of report.payments) {
        if (p.status !== 'confirmed') continue;
        if (p.fromUserId === fromUserId && p.toUserId === toUserId) owed -= p.amount;
        if (p.fromUserId === toUserId && p.toUserId === fromUserId) owed += p.amount;
      }
      if (owed <= 0) throw new BadRequestException('Bạn không còn nợ người này');

      const saved = await this.paymentRepo.save({ roomId, fromUserId, toUserId, amount: owed, status: 'pending' as const });
      return this.findPayment(saved.id);
    };
    const next = (this.paymentQueues.get(roomId) ?? Promise.resolve()).then(run, run);
    this.paymentQueues.set(roomId, next.catch(() => undefined));
    return next;
  }

  /** The receiver confirms or denies a transfer; the payer may take it back. */
  async answerPayment(roomId: number, paymentId: number, userId: number, status: SettlementStatus) {
    const who = status === 'cancelled' ? { fromUserId: userId } : { toUserId: userId };
    const result = await this.paymentRepo.update({ id: paymentId, roomId, status: 'pending', ...who }, { status });
    if (!result.affected) throw new BadRequestException('Khoản này không còn chờ xác nhận');
    return this.findPayment(paymentId);
  }

  private async findPayment(id: number): Promise<SettlementPayment> {
    const payment = await this.paymentRepo.findOneByOrFail({ id });
    return (await this.withNames([payment]))[0];
  }

  private async withNames(payments: SettlementPaymentEntity[]): Promise<SettlementPayment[]> {
    const ids = [...new Set(payments.flatMap((p) => [p.fromUserId, p.toUserId]))];
    const users = ids.length ? await this.userRepo.findBy({ id: In(ids) }) : [];
    const name = (id: number) => {
      const user = users.find((u) => u.id === id);
      return user?.displayName || user?.username || `User ${id}`;
    };
    return payments.map(({ id, fromUserId, toUserId, amount, status }) => ({
      id, fromUserId, toUserId, amount, status, fromName: name(fromUserId), toName: name(toUserId),
    }));
  }

  async getPersonalReport(
    userId: number,
    roomId: number,
  ): Promise<PersonalReport> {
    // Room price is the fallback for rounds that did not store their own
    const room = await this.roomService.findById(roomId);
    const roomPrice = room?.pricePerSheet || 10000;

    // Get all finished sessions in this room
    const sessions = await this.sessionRepo.find({
      where: { roomId, status: 'finished' },
      relations: ['gameResults', 'purchasedSheets'],
    });

    const owedToMeMap = new Map<number, PlayerDebt>();
    const iOweMap = new Map<number, PlayerDebt>();
    let totalProfit = 0;
    let wins = 0;
    let losses = 0;

    for (const session of sessions) {
      const result = session.gameResults[0];
      if (!result) continue;

      const pricePerSheet = session.pricePerSheet ?? roomPrice;
      const mySheets = session.purchasedSheets.filter(
        (s) => s.userId === userId,
      );
      const winnerId = result.winnerId;

      if (winnerId === userId) {
        // I won - others owe me
        wins++;
        // Several sheets in one round are still one game
        const sheetCounts = new Map<number, number>();
        for (const sheet of session.purchasedSheets) {
          if (sheet.userId !== userId) {
            sheetCounts.set(sheet.userId, (sheetCounts.get(sheet.userId) ?? 0) + 1);
          }
        }
        for (const [loserId, count] of sheetCounts) {
          const amount = count * pricePerSheet;
          const existing = owedToMeMap.get(loserId);
          if (existing) {
            existing.amount += amount;
            existing.gameCount += 1;
          } else {
            owedToMeMap.set(loserId, {
              userId: loserId,
              displayName: '', // Will be filled later
              avatarUrl: null,
              amount,
              gameCount: 1,
            });
          }
          totalProfit += amount;
        }
      } else if (mySheets.length > 0) {
        // I lost - I owe the winner
        losses++;
        const amount = mySheets.length * pricePerSheet;
        totalProfit -= amount;

        const existing = iOweMap.get(winnerId);
        if (existing) {
          existing.amount += amount;
          existing.gameCount += 1;
        } else {
          iOweMap.set(winnerId, {
            userId: winnerId,
            displayName: '',
            avatarUrl: null,
            amount,
            gameCount: 1,
          });
        }
      }
    }

    // Fetch user details for all debtors/creditors
    const allUserIds = [
      ...new Set([...owedToMeMap.keys(), ...iOweMap.keys()]),
    ];
    if (allUserIds.length > 0) {
      const users = await this.userRepo.findByIds(allUserIds);
      const userMap = new Map(users.map((u) => [u.id, u]));

      for (const [uid, debt] of owedToMeMap) {
        const user = userMap.get(uid);
        if (user) {
          debt.displayName = user.displayName || user.username;
          debt.avatarUrl = user.avatarUrl;
        }
      }
      for (const [uid, debt] of iOweMap) {
        const user = userMap.get(uid);
        if (user) {
          debt.displayName = user.displayName || user.username;
          debt.avatarUrl = user.avatarUrl;
          debt.qrCodeUrl = user.qrCodeUrl;
        }
      }
    }

    const payments = await this.paymentRepo.find({
      where: [
        { roomId, fromUserId: userId, status: In(['pending', 'confirmed']) },
        { roomId, toUserId: userId, status: In(['pending', 'confirmed']) },
      ],
      order: { id: 'ASC' },
    });

    return {
      userId,
      totalProfit,
      totalWins: wins,
      totalLosses: losses,
      gamesPlayed: wins + losses,
      owedToMe: Array.from(owedToMeMap.values()).sort(
        (a, b) => b.amount - a.amount,
      ),
      iOwe: Array.from(iOweMap.values()).sort((a, b) => b.amount - a.amount),
      payments: await this.withNames(payments),
    };
  }

  /** The latest finished round that has a winner, with everyone who bought a sheet in it. */
  async getLastRound(roomId: number): Promise<{ sessionId: number; winnerId: number; playerIds: number[] } | null> {
    const session = await this.sessionRepo.findOne({
      where: { roomId, status: 'finished' },
      order: { id: 'DESC' },
      relations: ['gameResults', 'purchasedSheets'],
    });
    const result = session?.gameResults[0];
    if (!session || !result) return null;
    const playerIds = [...new Set(session.purchasedSheets.map((s) => s.userId))];
    return { sessionId: session.id, winnerId: result.winnerId, playerIds };
  }

  /** Who is ahead in one room since it opened, best first. */
  async getLeaderboard(roomId: number): Promise<LeaderboardRow[]> {
    const { ranked } = await this.standings({ roomId });
    return this.toRows(ranked.filter(([, t]) => t.net > 0).slice(0, 3));
  }

  /** Everything since `since`: the three ahead, the size of the week and the viewer's place. */
  async getWeekBoard(userId: number, since: Date, daysLeft: number): Promise<WeekBoard> {
    const { ranked, games } = await this.standings({ since });
    const top = ranked.filter(([, t]) => t.net > 0).slice(0, 3);
    const mine = ranked.findIndex(([id]) => id === userId);
    // Winners sort first, so the podium is a prefix of the ranking and the list simply carries on
    const shown = ranked.slice(0, 10);
    const rows = await this.toRows(mine < 0 ? shown : [...shown, ranked[mine]]);
    return {
      top: rows.slice(0, top.length),
      rest: rows.slice(top.length, shown.length).map((row, i) => ({ ...row, rank: top.length + i + 1 })),
      games,
      players: ranked.length,
      daysLeft,
      me: mine < 0 ? null : { ...rows[rows.length - 1], rank: mine + 1 },
    };
  }

  /** Net money, wins and rounds of everyone in the finished rounds that match, best first. */
  private async standings(filter: { roomId: number } | { since: Date }) {
    const sessions = await this.sessionRepo.find({
      where: 'roomId' in filter
        ? { roomId: filter.roomId, status: 'finished' }
        : { status: 'finished', gameResults: { createdAt: MoreThanOrEqual(filter.since) } },
      relations: ['gameResults', 'purchasedSheets', 'room'],
    });

    const totals = new Map<number, { net: number; wins: number; games: number }>();
    let games = 0;
    for (const session of sessions) {
      const result = session.gameResults[0];
      if (!result) continue;
      games++;
      const price = session.pricePerSheet ?? session.room?.pricePerSheet ?? 10000;
      const sheets = session.purchasedSheets;
      for (const userId of new Set(sheets.map((s) => s.userId))) {
        const total = totals.get(userId) ?? { net: 0, wins: 0, games: 0 };
        total.games++;
        if (userId === result.winnerId) {
          total.wins++;
          total.net += sheets.filter((s) => s.userId !== userId).length * price;
        } else {
          total.net -= sheets.filter((s) => s.userId === userId).length * price;
        }
        totals.set(userId, total);
      }
    }

    const ranked = [...totals].sort(([, a], [, b]) => b.net - a.net || b.wins - a.wins);
    return { ranked, games };
  }

  private async toRows(entries: [number, { net: number; wins: number; games: number }][]): Promise<LeaderboardRow[]> {
    const users = entries.length ? await this.userRepo.findBy({ id: In(entries.map(([id]) => id)) }) : [];
    return entries.map(([userId, total]) => {
      const user = users.find((u) => u.id === userId);
      return { userId, name: user?.displayName || user?.username || `User ${userId}`, avatarUrl: user?.avatarUrl ?? null, ...total };
    });
  }

  async getRoomReport(roomId: number): Promise<RoomReport> {
    const room = await this.roomService.findById(roomId);
    if (!room) {
      throw new Error('Room not found');
    }

    const pricePerSheet = room.pricePerSheet || 10000;

    // Get all finished sessions
    const sessions = await this.sessionRepo.find({
      where: { roomId, status: 'finished' },
      relations: ['gameResults', 'purchasedSheets'],
    });

    // Aggregate stats per player
    const playerStats = new Map<
      number,
      {
        totalProfit: number;
        wins: number;
        losses: number;
        gamesPlayed: Set<number>;
      }
    >();

    for (const session of sessions) {
      const result = session.gameResults[0];
      if (!result) continue;

      const winnerId = result.winnerId;
      const sessionPrice = session.pricePerSheet ?? pricePerSheet;

      // Track all participants in this session
      const participants = new Set<number>();
      for (const sheet of session.purchasedSheets) {
        participants.add(sheet.userId);
      }

      for (const participantId of participants) {
        if (!playerStats.has(participantId)) {
          playerStats.set(participantId, {
            totalProfit: 0,
            wins: 0,
            losses: 0,
            gamesPlayed: new Set(),
          });
        }

        const stats = playerStats.get(participantId)!;
        stats.gamesPlayed.add(session.id);

        if (participantId === winnerId) {
          // Winner gains from all losers
          stats.wins++;
          const winnings = session.purchasedSheets.filter(
            (s) => s.userId !== winnerId,
          ).length;
          stats.totalProfit += winnings * sessionPrice;
        } else {
          // Loser pays per sheet owned
          stats.losses++;
          const sheetsOwned = session.purchasedSheets.filter(
            (s) => s.userId === participantId,
          ).length;
          stats.totalProfit -= sheetsOwned * sessionPrice;
        }
      }
    }

    // Money already confirmed as received no longer counts as owed
    for (const payment of await this.paymentRepo.findBy({ roomId, status: 'confirmed' })) {
      const from = playerStats.get(payment.fromUserId);
      const to = playerStats.get(payment.toUserId);
      if (!from || !to) continue;
      from.totalProfit += payment.amount;
      to.totalProfit -= payment.amount;
    }

    // Fetch user details
    const userIds = Array.from(playerStats.keys());
    const users =
      userIds.length > 0 ? await this.userRepo.findByIds(userIds) : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    const players: RoomReportPlayer[] = Array.from(playerStats.entries())
      .map(([uId, stats]) => {
        const user = userMap.get(uId);
        return {
          userId: uId,
          displayName: user?.displayName || user?.username || `User ${uId}`,
          avatarUrl: user?.avatarUrl || null,
          totalProfit: stats.totalProfit,
          wins: stats.wins,
          losses: stats.losses,
          gamesPlayed: stats.gamesPlayed.size,
        };
      })
      .sort((a, b) => b.totalProfit - a.totalProfit);

    return {
      roomCode: room.roomCode,
      roomName: room.name,
      totalGames: sessions.length,
      pricePerSheet,
      players,
    };
  }
}
