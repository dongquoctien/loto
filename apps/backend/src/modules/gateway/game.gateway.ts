import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger, OnModuleInit } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { GameService } from '../game/game.service';
import { RoomService } from '../room/room.service';
import { RoomEntity } from '../room/entities/room.entity';
import { ChatService } from '../room/chat.service';
import { TicketService } from '../ticket/ticket.service';
import { UserService } from '../user/user.service';
import { WinType, LineDetails, getWaitingLines, TicketData, ChatSendPayload, ChatMessagePayload, ChatTypingPayload, PaymentTogglePaidPayload, PaymentReportData, FunPlayer, FunState, LixiMode, LixiView, LUCKY_WINDOW, LIXI_TOTALS } from '@loto/shared';
import { ReportService } from '../game/report.service';
import { Envelope, RoomFun } from './room-fun';
import { StickerService } from '../sticker/sticker.service';

interface AuthenticatedSocket extends Socket {
  userId?: number;
  username?: string;
  currentRoomId?: number;
}

// Grace period before notifying room about disconnect (allows reconnect)
const DISCONNECT_GRACE_MS = 15_000;
const CHALLENGE_TIMEOUT_SECONDS = 30;
const WIN_TYPES: string[] = ['horizontal', 'vertical', 'diagonal'];

/** Every tab of a user joins this socket.io room, so private messages reach all of them */
const userChannel = (userId: number) => `user:${userId}`;

const isId = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;

interface ActionOptions {
  /** Refuse anyone but the room owner, with this message */
  ownerOnly?: string;
  /** Must be the current session of the sender's room */
  sessionId?: number;
}

@WebSocketGateway({
  cors: {
    origin: '*',
  },
  namespace: '/game',
  pingInterval: 10000,
  pingTimeout: 15000,
  transports: ['websocket', 'polling'],
})
export class GameGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleInit
{
  private readonly logger = new Logger(GameGateway.name);

  @WebSocketServer()
  server: Server;

  // Maps userId -> ids of that user's live sockets (one per tab)
  private userSockets = new Map<number, Set<string>>();
  // Maps userId -> roomId (persists across reconnections)
  private userRooms = new Map<number, number>();
  // Maps userId -> disconnect timer (grace period)
  private disconnectTimers = new Map<number, ReturnType<typeof setTimeout>>();
  // Maps sessionId -> active auto-call interval
  private autoCallTimers = new Map<number, ReturnType<typeof setInterval>>();
  // Maps sessionId -> the owner's auto-call switch, once it differs from "not set"
  private autoCallWanted = new Map<number, boolean>();
  // Maps roomId -> tail of the queue of state changes for that room
  private roomQueues = new Map<number, Promise<unknown>>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly gameService: GameService,
    private readonly roomService: RoomService,
    private readonly chatService: ChatService,
    private readonly ticketService: TicketService,
    private readonly userService: UserService,
    private readonly stickerService: StickerService,
    private readonly reportService: ReportService,
  ) {}

  /** Broadcast room creation to all connected clients (for lobby updates) */
  broadcastRoomCreated(room: unknown) {
    this.server.emit('room:created', room);
  }

  /** Get current online user count (excludes users in grace period) */
  getOnlineCount(): number {
    return this.userSockets.size;
  }

  /** Broadcast online count to all connected clients */
  private broadcastOnlineCount() {
    this.server.emit('users:online-count', { count: this.getOnlineCount() });
  }

  onModuleInit() {
    // A ban takes effect at once, not at the next login
    this.userService.banned$.subscribe((userId) => {
      this.server.in(userChannel(userId)).disconnectSockets(true);
    });
  }

  afterInit(server: Server) {
    // Runs before the connection is accepted, so no event can slip in while the user is looked up
    server.use((socket, next) => {
      void (async () => {
        const token = this.readToken(socket);
        if (!token) return next();

        let userId: number;
        try {
          userId = this.jwtService.verify(token).sub;
        } catch {
          return next(); // handleConnection drops invalid tokens
        }

        const user = await this.userService.findById(userId);
        next(user.isBanned ? new Error('unauthorized: banned') : undefined);
      })().catch(() => next(new Error('unauthorized')));
    });
  }

  private readToken(client: Socket): string | undefined {
    return (
      client.handshake.auth?.token ||
      client.handshake.headers?.authorization?.replace('Bearer ', '')
    );
  }

  handleConnection(client: AuthenticatedSocket) {
    try {
      const token = this.readToken(client);

      if (!token) {
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token);
      client.userId = payload.sub;
      client.username = payload.username;
      client.join(userChannel(payload.sub));

      // Cancel any pending disconnect grace period for this user
      const pendingTimer = this.disconnectTimers.get(payload.sub);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        this.disconnectTimers.delete(payload.sub);
        this.logger.log(`User ${payload.sub} reconnected within grace period`);
      }

      const sockets = this.userSockets.get(payload.sub);
      if (sockets) {
        sockets.add(client.id);
      } else {
        this.userSockets.set(payload.sub, new Set([client.id]));
      }

      client.emit('authenticated', { userId: payload.sub });

      // Broadcast updated online count if this is a new user (not reconnect)
      if (!sockets) {
        this.broadcastOnlineCount();
      }
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(client: AuthenticatedSocket) {
    if (!client.userId) return;

    const userId = client.userId;
    const sockets = this.userSockets.get(userId);
    sockets?.delete(client.id);

    // Another tab is still open: the user has not gone anywhere
    if (!sockets || sockets.size > 0) return;

    // Start grace period — don't immediately notify room
    clearTimeout(this.disconnectTimers.get(userId));
    const timer = setTimeout(() => {
      try {
        this.disconnectTimers.delete(userId);
        this.userSockets.delete(userId);

        // Broadcast updated online count
        this.broadcastOnlineCount();

        // Notify room about player going offline after grace period
        const roomId = this.userRooms.get(userId);
        if (roomId) {
          this.server.to(`room:${roomId}`).emit('room:player-left', {
            userId,
          });
          // Keep userRooms mapping so rejoin can restore state
        }

        this.logger.log(`User ${userId} disconnected (grace period expired)`);
      } catch (err) {
        this.logger.error('Failed to handle disconnect', err);
      }
    }, DISCONNECT_GRACE_MS);

    this.disconnectTimers.set(userId, timer);
  }

  /** Run state changes of one room one after another, so two of them cannot interleave */
  private inRoom<T>(roomId: number, task: () => Promise<T>): Promise<T> {
    const run = (this.roomQueues.get(roomId) ?? Promise.resolve()).then(task);
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    this.roomQueues.set(roomId, tail);
    void tail.then(() => {
      if (this.roomQueues.get(roomId) === tail) this.roomQueues.delete(roomId);
    });
    return run;
  }

  private emitError(client: Socket, error: unknown, fallback: string): void {
    client.emit('error', { message: error instanceof Error ? error.message : fallback });
  }

  /**
   * The one gate for everything a player does inside a room: they must be a member of it,
   * the owner where required, and any session they name must be that room's own.
   */
  private async roomAction(
    client: AuthenticatedSocket,
    options: ActionOptions,
    task: (room: RoomEntity, userId: number) => Promise<void>,
  ): Promise<void> {
    const userId = client.userId;
    if (!userId) return;
    const roomId = client.currentRoomId ?? this.userRooms.get(userId);
    if (!roomId) return;

    try {
      await this.inRoom(roomId, async () => {
        const room = await this.requireMember(roomId, userId);
        if (options.ownerOnly && room.ownerId !== userId) {
          throw new Error(options.ownerOnly);
        }
        if ('sessionId' in options) {
          await this.requireSession(options.sessionId, roomId);
        }
        await task(room, userId);
      });
    } catch (error: unknown) {
      this.emitError(client, error, 'Thao tác không thực hiện được');
    }
  }

  private async requireMember(roomId: number, userId: number): Promise<RoomEntity> {
    const room = await this.roomService.findById(roomId);
    if (room.status === 'closed' || !room.players.some((p) => p.userId === userId)) {
      throw new Error('Bạn không còn ở trong phòng này');
    }
    return room;
  }

  private async requireSession(sessionId: unknown, roomId: number): Promise<void> {
    // After a restart the session may not be in memory yet
    await this.gameService.recoverSessionForRoom(roomId);
    if (!isId(sessionId) || !this.gameService.isCurrentSession(sessionId, roomId)) {
      throw new Error('Ván này không còn hiệu lực, hãy tải lại phòng');
    }
  }

  /** sessionId -> userId -> how many numbers that player is waiting for */
  private nearWinCounts = new Map<number, Map<number, number>>();
  private nearWinLines = new Map<number, Set<string>>();
  /** sessionId -> userId -> the numbers themselves; only their count and union leave the server */
  private nearWinNumbers = new Map<number, Map<number, number[]>>();
  private readonly fun = new RoomFun();
  private nearWinQueues = new Map<number, Promise<void>>();

  @SubscribeMessage('room:join')
  async handleJoinRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { roomCode: string; password?: string },
  ) {
    if (!client.userId) return;

    try {
      const joined = await this.roomService.joinRoom(
        data.roomCode,
        client.userId,
        data.password,
      );
      await this.inRoom(joined.id, () => this.sendRoomState(client, joined.id));
    } catch (error: unknown) {
      this.emitError(client, error, 'Failed to join room');
    }
  }

  private async sendRoomState(client: AuthenticatedSocket, roomId: number): Promise<void> {
    const userId = client.userId!;
    // Read again: the room may have been closed or changed while this join waited its turn
    const room = await this.roomService.findById(roomId);
    if (room.status === 'closed') {
      throw new Error('Phòng đã đóng');
    }

    client.currentRoomId = room.id;
    client.join(`room:${room.id}`);

    // Track user-room mapping for reconnection
    this.userRooms.set(userId, room.id);

    // Get current game session state if any
    const user = await this.userService.findById(userId);
    const rawSheets = await this.ticketService.getAllSheets();

    // Transform sheets to include tickets array (frontend expects this format)
    const sheets = rawSheets.map((s) => ({
      id: s.id,
      sheetNumber: s.sheetNumber,
      colorGroup: s.colorGroup,
      tickets: [s.ticket1, s.ticket2, s.ticket3].filter(Boolean).map((t) => ({
        id: t.id,
        ticketNumber: t.ticketNumber,
        colorGroup: t.colorGroup,
        rows: [t.row1, t.row2, t.row3],
      })),
    }));

    // The room's latest session (in memory, recovered from DB, or a first one). A finished
    // round stays current until the owner starts a new one, so everyone sees the same state.
    const { sessionId, state } = await this.gameService.getOrCreateSessionForRoom(room.id);

    // A restart loses the auto-call timer; pick it up again
    if (state.status === 'active') {
      this.ensureAutoCall(sessionId, room);
      await this.setRoomStatus(room, 'playing');
    }

    const purchasedSheetsMap: Record<string, number> = {};
    for (const [sheetId, ownerId] of state.purchasedSheets) {
      purchasedSheetsMap[String(sheetId)] = ownerId;
    }

    // Restore user's marked cells from database (for reconnection after sleep/refresh)
    const userMarkedCells =
      state.status === 'preparing'
        ? []
        : await this.gameService.getUserMarkedCells(sessionId, userId);

    // Load recent chat history
    const recentMessages = await this.chatService.getRecentMessages(room.id, 50);
    const chatHistory = recentMessages.reverse().map((msg) => ({
      id: String(msg.id),
      senderId: msg.senderId,
      senderName: msg.sender?.displayName || msg.sender?.username || 'Unknown',
      senderAvatar: msg.sender?.avatarUrl || null,
      senderWinCount: msg.sender?.winCount ?? 0,
      content: msg.content,
      timestamp: msg.createdAt,
      type: msg.type,
      paymentData: msg.paymentData || undefined,
      stickerId: msg.stickerId || undefined,
    }));

    client.emit('room:joined', {
      room: {
        id: room.id,
        roomCode: room.roomCode,
        name: room.name,
        ownerId: room.ownerId,
        callMode: room.callMode,
        callVoice: room.callVoice,
        autoCallInterval: room.autoCallInterval,
        pricePerSheet: room.pricePerSheet,
        winHorizontal: room.winHorizontal,
        winVertical: room.winVertical,
        winDiagonal: room.winDiagonal,
        allowHandsFree: room.allowHandsFree,
        backgroundMusicUrl: room.backgroundMusicUrl,
        status: room.status,
      },
      players: room.players.map((p) => ({
        userId: p.userId,
        displayName: p.user?.displayName || p.user?.username,
        avatarUrl: p.user?.avatarUrl,
        isOnline: p.isOnline,
        isReady: p.isReady,
        winCount: p.user?.winCount ?? 0,
      })),
      sheets,
      session: {
        id: sessionId,
        status: state.status,
        calledNumbers: state.calledNumbers,
        penalizedUserIds: [...state.penalizedPlayers],
        autoCallEnabled: this.isAutoCallEnabled(sessionId, room),
      },
      purchasedSheets: purchasedSheetsMap,
      markedCells: userMarkedCells,
      chatHistory,
      nearWins: Object.fromEntries(this.nearWinCounts.get(sessionId) ?? []),
      nearWinUnion: this.waitingUnion(sessionId),
    });

    // If game is paused for kinh, send claims to reconnecting client
    if (state.status === 'paused_for_kinh' && state.kinhClaims.length > 0) {
      const claimsPayload = await this.buildClaimsPayload(sessionId);
      client.emit('kinh:claims-updated', claimsPayload);

      // If client is owner, also send verify data
      if (room.ownerId === userId) {
        const verifyPayload = await this.buildVerifyPayloads(sessionId);
        client.emit('kinh:verify-request', verifyPayload);
      }

      await this.resendChallenge(client, sessionId);
    }

    // Notify others
    const isReady = room.players.find((p) => p.userId === userId)?.isReady ?? false;
    client.to(`room:${room.id}`).emit('room:player-joined', {
      userId,
      displayName: user.displayName || user.username,
      avatarUrl: user.avatarUrl,
      winCount: user.winCount ?? 0,
      isReady,
    });
    // The join event alone resets the badge to "not ready" on the client
    if (isReady) {
      client.to(`room:${room.id}`).emit('player:ready-changed', { userId, isReady });
    }
  }

  /** Bring a rejoining client back into a running card draw, using the normal challenge events */
  private async resendChallenge(client: AuthenticatedSocket, sessionId: number): Promise<void> {
    const challenge = this.gameService.getState(sessionId).challenge;
    if (!challenge) return;

    const participants = await this.buildParticipants(challenge.participantIds);
    client.emit('challenge:started', {
      cardCount: challenge.cards.length,
      participants,
      timeoutSeconds: Math.max(0, Math.ceil((challenge.endsAt - Date.now()) / 1000)),
    });

    for (const [userId, pick] of challenge.picks) {
      client.emit('challenge:card-picked', {
        userId,
        displayName: participants.find((p) => p.userId === userId)?.displayName ?? '',
        cardIndex: pick.cardIndex,
      });
      if (userId === client.userId) {
        client.emit('challenge:your-pick', { cardIndex: pick.cardIndex, value: pick.value });
      }
    }

    if (challenge.result) {
      client.emit('challenge:result', challenge.result);
    }
  }

  private async buildParticipants(userIds: number[]) {
    return Promise.all(
      userIds.map(async (uid) => {
        const u = await this.userService.findById(uid);
        return {
          userId: uid,
          displayName: u.displayName || u.username,
          avatarUrl: u.avatarUrl,
        };
      }),
    );
  }

  @SubscribeMessage('room:leave')
  async handleLeaveRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { roomId: number },
  ) {
    const userId = client.userId;
    if (!userId || !isId(data?.roomId)) return;
    const roomId = data.roomId;

    try {
      await this.inRoom(roomId, async () => {
        const room = await this.requireMember(roomId, userId);
        if (room.ownerId === userId) {
          await this.dissolveRoom(roomId);
        } else {
          await this.leaveAsPlayer(client, roomId, userId);
        }
      });
    } catch (error: unknown) {
      this.emitError(client, error, 'Failed to leave room');
    }
  }

  /** Admin closed or deleted the room: end the live game the same way the owner leaving does */
  async adminDissolveRoom(roomId: number): Promise<void> {
    await this.inRoom(roomId, () => this.dissolveRoom(roomId, 'Quản trị viên đã đóng phòng này.'));
  }

  /** Admin removed a player: take them out of the live round and send them to the lobby */
  async adminRemovePlayer(roomId: number, userId: number): Promise<void> {
    await this.inRoom(roomId, async () => {
      const sockets = await this.server.in(`room:${roomId}`).fetchSockets();
      for (const sock of sockets) {
        if ((sock as any).userId !== userId) continue;
        sock.emit('room:dissolved', { reason: 'Quản trị viên đã mời bạn ra khỏi phòng.' });
        sock.leave(`room:${roomId}`);
        (sock as any).currentRoomId = undefined;
      }
      if (this.userRooms.get(userId) === roomId) this.userRooms.delete(userId);

      const session = this.gameService.findSessionForRoom(roomId);
      if (session) {
        const { sessionId } = session;
        const { claimDropped, resumed, drawComplete } =
          await this.gameService.dropPlayerFromRound(sessionId, userId);

        const sheetIds = await this.gameService.releaseUserSheets(sessionId, userId);
        if (sheetIds.length > 0) {
          this.server.to(`room:${roomId}`).emit('sheet:released', { sheetIds, userId });
        }
        this.nearWinCounts.get(sessionId)?.delete(userId);
        this.nearWinNumbers.get(sessionId)?.delete(userId);
        this.server.to(`room:${roomId}`).emit('player:near-win', { userId, displayName: '', avatarUrl: null, nearWinCount: 0 });

        const room = await this.roomService.findById(roomId);
        if (claimDropped) {
          this.server
            .to(`room:${roomId}`)
            .emit('kinh:claims-updated', await this.buildClaimsPayload(sessionId));
          this.server
            .to(userChannel(room.ownerId))
            .emit('kinh:verify-request', await this.buildVerifyPayloads(sessionId));
        }
        if (resumed) {
          this.server.to(`room:${roomId}`).emit('game:resumed');
          this.ensureAutoCall(sessionId, room);
        }
        if (drawComplete) await this.resolveChallenge(sessionId, roomId);
      }

      this.server.to(`room:${roomId}`).emit('room:player-left', { userId });
    });
  }

  /** Owner leaving: stop any active game, kick all players, close the room */
  private async dissolveRoom(
    roomId: number,
    reason = 'Chủ phòng đã rời phòng. Phòng đã bị xóa.',
  ): Promise<void> {
    const current = this.gameService.getCurrentSession(roomId);
    if (current) {
      this.forgetSession(current.sessionId);
    }
    this.gameService.cleanupRoom(roomId);

    // Notify all players to leave
    this.server.to(`room:${roomId}`).emit('room:dissolved', { reason });

    // Force disconnect all sockets from the room + cleanup userRooms
    const sockets = await this.server.in(`room:${roomId}`).fetchSockets();
    for (const sock of sockets) {
      sock.leave(`room:${roomId}`);
      (sock as any).currentRoomId = undefined;
      if ((sock as any).userId) {
        this.userRooms.delete((sock as any).userId);
      }
    }

    // Close room (preserves historical data for statistics)
    await this.roomService.closeRoom(roomId);

    // Notify all clients (lobby) that room was closed
    this.server.emit('room:closed', { roomId });
  }

  private async leaveAsPlayer(
    client: AuthenticatedSocket,
    roomId: number,
    userId: number,
  ): Promise<void> {
    const activeSession = this.gameService.findSessionForRoom(roomId);

    if (activeSession) {
      const status = activeSession.state.status;
      const hasSheets = [...activeSession.state.purchasedSheets.values()].includes(userId);

      // Block leaving only if user has purchased sheets and game is in progress
      if (hasSheets && status !== 'preparing') {
        client.emit('error', {
          message: 'Không thể rời phòng khi trò chơi đang diễn ra.',
        });
        return;
      }

      // Remove any active kinh claims from the leaving player
      this.gameService.removeClaimForUser(activeSession.sessionId, userId);

      // Release purchased sheets
      const freedSheetIds = await this.gameService.releaseUserSheets(
        activeSession.sessionId,
        userId,
      );

      // Notify remaining players which sheets are now available again
      if (freedSheetIds.length > 0) {
        this.server.to(`room:${roomId}`).emit('sheet:released', {
          sheetIds: freedSheetIds,
          userId,
        });
      }
    }

    await this.roomService.leaveRoom(roomId, userId);
    client.leave(`room:${roomId}`);
    client.currentRoomId = undefined;
    this.userRooms.delete(userId);

    this.server.to(`room:${roomId}`).emit('room:player-left', { userId });
  }

  @SubscribeMessage('sheet:purchase')
  async handlePurchaseSheet(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: number; sheetId: number },
  ) {
    let done = false;
    await this.roomAction(client, { sessionId: data?.sessionId }, async (room, userId) => {
      const sheet = isId(data.sheetId)
        ? await this.ticketService.getSheetById(data.sheetId)
        : null;
      if (!sheet) throw new Error('Tờ vé không hợp lệ');

      await this.gameService.purchaseSheet(data.sessionId, userId, data.sheetId);
      done = true;

      // Get sheet's tickets to send to clients
      const tickets = [sheet.ticket1, sheet.ticket2, sheet.ticket3]
        .filter(Boolean)
        .map((t) => ({
          id: t.id,
          ticketNumber: t.ticketNumber,
          colorGroup: t.colorGroup,
          rows: [t.row1, t.row2, t.row3],
        }));

      // Notify all in room that sheet is taken (including the buyer for confirmation)
      this.server.to(`room:${room.id}`).emit('sheet:taken', {
        sheetId: data.sheetId,
        userId,
        tickets,
      });

      // Also send acknowledgment directly to the buyer
      client.emit('sheet:purchase-confirmed', {
        sheetId: data.sheetId,
        success: true,
      });
    });

    if (!done) {
      client.emit('sheet:purchase-confirmed', { sheetId: data?.sheetId, success: false });
    }
  }

  @SubscribeMessage('sheet:return')
  async handleReturnSheet(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: number; sheetId: number },
  ) {
    await this.roomAction(client, { sessionId: data?.sessionId }, async (room, userId) => {
      if (!isId(data.sheetId)) throw new Error('Tờ vé không hợp lệ');
      await this.gameService.returnSheet(data.sessionId, userId, data.sheetId);

      this.server.to(`room:${room.id}`).emit('sheet:released', {
        sheetIds: [data.sheetId],
        userId,
      });

      // Auto-unready when player returns a sheet and has no sheets left
      const state = this.gameService.getState(data.sessionId);
      if (![...state.purchasedSheets.values()].includes(userId)) {
        await this.roomService.setPlayerReady(room.id, userId, false);
        this.server.to(`room:${room.id}`).emit('player:ready-changed', {
          userId,
          isReady: false,
        });
      }
    });
  }

  @SubscribeMessage('player:set-ready')
  async handleSetReady(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { ready: boolean },
  ) {
    await this.roomAction(client, {}, async (room, userId) => {
      const ready = data?.ready === true;

      // Owner không cần ready (họ có nút start)
      if (room.ownerId === userId) throw new Error('Chủ phòng không cần sẵn sàng');

      // Chỉ cho phép khi room đang waiting
      if (room.status !== 'waiting') throw new Error('Game đã bắt đầu');

      // Kiểm tra player đã mua tờ vé chưa
      if (ready) {
        const session = this.gameService.findSessionForRoom(room.id);
        if (session && ![...session.state.purchasedSheets.values()].includes(userId)) {
          throw new Error('Bạn cần mua ít nhất 1 tờ vé để sẵn sàng');
        }
      }

      // Update database
      await this.roomService.setPlayerReady(room.id, userId, ready);

      // Broadcast tới cả phòng
      this.server.to(`room:${room.id}`).emit('player:ready-changed', {
        userId,
        isReady: ready,
      });
    });
  }

  /** For owner actions that name the room rather than rely on the socket having joined it */
  private async ownerRoomAction(
    client: AuthenticatedSocket,
    roomId: number,
    refusal: string,
    task: (room: RoomEntity) => Promise<void>,
  ): Promise<void> {
    const userId = client.userId;
    if (!userId || !isId(roomId)) return;

    try {
      await this.inRoom(roomId, async () => {
        const room = await this.requireMember(roomId, userId);
        if (room.ownerId !== userId) throw new Error(refusal);
        await task(room);
      });
    } catch (error: unknown) {
      this.emitError(client, error, 'Thao tác không thực hiện được');
    }
  }

  @SubscribeMessage('game:start')
  async handleStartGame(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { roomId: number },
  ) {
    await this.ownerRoomAction(client, data?.roomId, 'Only room owner can start the game', async (room) => {
      // Find existing 'preparing' session (created on room:join) instead of making a new one
      await this.gameService.recoverSessionForRoom(room.id);
      const existing = this.gameService.findSessionForRoom(room.id);

      // A double click must not start a second round on top of a running one
      if (existing && existing.state.status !== 'preparing') {
        throw new Error('Ván đang diễn ra');
      }

      let sessionId: number;
      let sessionNumber: number;
      if (existing) {
        sessionId = existing.sessionId;
        // Fetch session number from DB
        const sessionEntity = await this.gameService.getSessionById(sessionId);
        sessionNumber = sessionEntity?.sessionNumber ?? 1;
      } else {
        // Fallback: create a new session if none exists
        const session = await this.gameService.createSession(room.id);
        sessionId = session.id;
        sessionNumber = session.sessionNumber;
      }

      // The price is fixed for this round; later changes to the room do not touch it
      await this.gameService.startGame(sessionId, room.pricePerSheet);
      await this.setRoomStatus(room, 'playing');

      // Reset all players' ready status when game starts
      await this.roomService.resetAllPlayersReady(room.id);

      this.server.to(`room:${room.id}`).emit('game:started', {
        sessionId,
        sessionNumber,
      });

      // Start auto-call if configured
      if (room.callMode === 'auto') {
        this.autoCallWanted.set(sessionId, true);
        this.startAutoCall(sessionId, room.id, room.autoCallInterval);
      }
    });
  }

  @SubscribeMessage('game:call-number')
  async handleCallNumber(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: number },
  ) {
    await this.roomAction(
      client,
      { ownerOnly: 'Only room owner can call numbers', sessionId: data?.sessionId },
      async (room) => this.callAndBroadcastNumber(data.sessionId, room.id),
    );
  }

  @SubscribeMessage('game:toggle-auto-call')
  async handleToggleAutoCall(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: number; enabled: boolean },
  ) {
    await this.roomAction(
      client,
      { ownerOnly: 'Only room owner can call numbers', sessionId: data?.sessionId },
      async (room) => {
        const enabled = data.enabled === true;
        this.autoCallWanted.set(data.sessionId, enabled);
        if (enabled && this.gameService.getState(data.sessionId).status === 'active') {
          this.startAutoCall(data.sessionId, room.id, room.autoCallInterval);
        } else {
          this.stopAutoCall(data.sessionId);
        }
      },
    );
  }

  @SubscribeMessage('ticket:mark-cell')
  async handleMarkCell(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      sessionId: number;
      ticketId: number;
      row: number;
      col: number;
      number: number;
    },
  ) {
    try {
      const roomId = await this.cellRoom(client, data);
      if (!roomId) return;

      const ticket = await this.ticketService.getTicketById(data.ticketId);
      const rows = ticket ? [ticket.row1, ticket.row2, ticket.row3] : [];
      if (!isId(data.number) || rows[data.row]?.[data.col] !== data.number) return;

      await this.gameService.markCell(
        data.sessionId,
        client.userId!,
        data.ticketId,
        data.row,
        data.col,
        data.number,
      );
      this.refreshNearWins(data.sessionId, roomId, client.userId);
    } catch (error: unknown) {
      // Silently ignore duplicate mark errors (user clicked twice)
      if (error instanceof Error && error.message?.includes('ER_DUP_ENTRY')) {
        return;
      }
      this.logger.error(`Failed to mark cell: ${error}`);
    }
  }

  @SubscribeMessage('ticket:unmark-cell')
  async handleUnmarkCell(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      sessionId: number;
      ticketId: number;
      row: number;
      col: number;
    },
  ) {
    try {
      const roomId = await this.cellRoom(client, data);
      if (!roomId) return;

      await this.gameService.unmarkCell(
        data.sessionId,
        client.userId!,
        data.ticketId,
        data.row,
        data.col,
      );
      this.refreshNearWins(data.sessionId, roomId, client.userId);
    } catch (error: unknown) {
      this.logger.error(`Failed to unmark cell: ${error}`);
    }
  }

  /**
   * Room of a cell the client may tick: a real grid position on a ticket they hold in that
   * room's current session. Marks buffered while offline arrive before the rejoin, so this
   * does not depend on the socket having joined.
   */
  private async cellRoom(
    client: AuthenticatedSocket,
    data: { sessionId: number; ticketId: number; row: number; col: number },
  ): Promise<number | null> {
    const userId = client.userId;
    if (!userId || !isId(data?.sessionId) || !isId(data.ticketId)) return null;
    if (![0, 1, 2].includes(data.row)) return null;
    if (!Number.isInteger(data.col) || data.col < 0 || data.col > 8) return null;

    let roomId = this.gameService.getRoomId(data.sessionId);
    if (!roomId) {
      // Not in memory: the server restarted
      const lastRoomId = client.currentRoomId ?? this.userRooms.get(userId);
      roomId = lastRoomId ?? (await this.gameService.getSessionById(data.sessionId))?.roomId;
      if (!roomId) return null;
      const id = roomId;
      await this.inRoom(id, () => this.gameService.recoverSessionForRoom(id));
    }

    if (!this.gameService.isCurrentSession(data.sessionId, roomId)) return null;
    if (!(await this.gameService.ownsTicket(data.sessionId, userId, data.ticketId))) return null;
    return roomId;
  }

  @SubscribeMessage('kinh:claim')
  async handleKinhClaim(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      sessionId: number;
      ticketId: number;
      winType: WinType;
      lineDetails: LineDetails;
    },
  ) {
    await this.roomAction(client, { sessionId: data?.sessionId }, async (room, userId) => {
      if (
        !isId(data.ticketId) ||
        !WIN_TYPES.includes(data.winType) ||
        !data.lineDetails ||
        typeof data.lineDetails !== 'object'
      ) {
        throw new Error('Kinh không hợp lệ');
      }

      const { isFirstClaim } = await this.gameService.handleKinhClaim(
        data.sessionId,
        userId,
        data.ticketId,
        data.winType,
        data.lineDetails,
      );

      // On first claim: stop auto-call and pause game
      if (isFirstClaim) {
        this.stopAutoCall(data.sessionId);
        this.server.to(`room:${room.id}`).emit('game:paused');
      }

      // Build and broadcast updated claims to all players
      const claimsPayload = await this.buildClaimsPayload(data.sessionId);
      this.server.to(`room:${room.id}`).emit('kinh:claims-updated', claimsPayload);

      // Send verify request to owner
      const verifyPayload = await this.buildVerifyPayloads(data.sessionId);
      this.server.to(userChannel(room.ownerId)).emit('kinh:verify-request', verifyPayload);
    });
  }

  @SubscribeMessage('kinh:approve')
  async handleKinhApprove(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: number; userId: number },
  ) {
    await this.roomAction(
      client,
      { ownerOnly: 'Chỉ chủ phòng được duyệt Kinh', sessionId: data?.sessionId },
      (room) => this.announceWinner(data.sessionId, data.userId, room),
    );
  }

  @SubscribeMessage('kinh:reject')
  async handleKinhReject(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: number; userId: number },
  ) {
    await this.roomAction(
      client,
      { ownerOnly: 'Chỉ chủ phòng được bác Kinh', sessionId: data?.sessionId },
      async (room) => {
        const { remainingClaims } = await this.gameService.rejectKinhForUser(data.sessionId, data.userId);

        // Notify the rejected player
        this.server.to(userChannel(data.userId)).emit('kinh:rejected-you', {
          reason: 'Kinh sai - bạn bị phạt!',
        });

        // Notify everyone
        this.server.to(`room:${room.id}`).emit('kinh:rejected', {
          userId: data.userId,
        });
        this.refreshNearWins(data.sessionId, room.id, data.userId);

        if (remainingClaims > 0) {
          // Update claims for all players
          const claimsPayload = await this.buildClaimsPayload(data.sessionId);
          this.server.to(`room:${room.id}`).emit('kinh:claims-updated', claimsPayload);

          // Update verify for owner
          const verifyPayload = await this.buildVerifyPayloads(data.sessionId);
          this.server.to(userChannel(room.ownerId)).emit('kinh:verify-request', verifyPayload);
        } else {
          // No claims left — resume game
          this.server.to(`room:${room.id}`).emit('game:resumed');
          this.ensureAutoCall(data.sessionId, room);
        }
      },
    );
  }

  @SubscribeMessage('kinh:start-challenge')
  async handleStartChallenge(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: number },
  ) {
    await this.roomAction(
      client,
      { ownerOnly: 'Chỉ chủ phòng được mở bốc thăm', sessionId: data?.sessionId },
      async (room) => {
        const challenge = this.gameService.startChallenge(data.sessionId, CHALLENGE_TIMEOUT_SECONDS);

        this.server.to(`room:${room.id}`).emit('challenge:started', {
          cardCount: challenge.cards.length,
          participants: await this.buildParticipants(challenge.participantIds),
          timeoutSeconds: CHALLENGE_TIMEOUT_SECONDS,
        });

        // Start timeout timer
        challenge.timeoutTimer = setTimeout(() => {
          void this.resolveChallengeTimeout(data.sessionId, room.id);
        }, CHALLENGE_TIMEOUT_SECONDS * 1000);
      },
    );
  }

  @SubscribeMessage('challenge:pick-card')
  async handleChallengePickCard(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: number; cardIndex: number },
  ) {
    await this.roomAction(client, { sessionId: data?.sessionId }, async (room, userId) => {
      const { value, allPicked } = this.gameService.pickChallengeCard(
        data.sessionId,
        userId,
        data.cardIndex,
      );

      const user = await this.userService.findById(userId);

      // Broadcast card picked (no value) to room
      this.server.to(`room:${room.id}`).emit('challenge:card-picked', {
        userId,
        displayName: user.displayName || user.username,
        cardIndex: data.cardIndex,
      });

      // Send value privately to picker
      client.emit('challenge:your-pick', {
        cardIndex: data.cardIndex,
        value,
      });

      if (allPicked) {
        await this.resolveChallenge(data.sessionId, room.id);
      }
    });
  }

  @SubscribeMessage('game:pause')
  async handleGamePause(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: number },
  ) {
    await this.roomAction(
      client,
      { ownerOnly: 'Only room owner can pause the game', sessionId: data?.sessionId },
      async (room) => {
        await this.gameService.pauseGame(data.sessionId);
        this.stopAutoCall(data.sessionId);

        this.server.to(`room:${room.id}`).emit('game:paused', {
          reason: 'owner',
        });
      },
    );
  }

  @SubscribeMessage('game:resume')
  async handleGameResume(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: number },
  ) {
    await this.roomAction(
      client,
      { ownerOnly: 'Only room owner can resume the game', sessionId: data?.sessionId },
      async (room) => {
        await this.gameService.resumeGame(data.sessionId);

        this.server.to(`room:${room.id}`).emit('game:resumed', {
          reason: 'owner',
        });

        // Resume auto-call if applicable
        this.ensureAutoCall(data.sessionId, room);
      },
    );
  }

  @SubscribeMessage('users:get-online-count')
  handleGetOnlineCount(@ConnectedSocket() client: AuthenticatedSocket) {
    client.emit('users:online-count', { count: this.getOnlineCount() });
  }

  @SubscribeMessage('game:reset')
  async handleGameReset(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { roomId: number },
  ) {
    await this.ownerRoomAction(client, data?.roomId, 'Chỉ chủ phòng được mở ván mới', async (room) => {
      // Stop any auto-call timers for the existing session
      const current = this.gameService.getCurrentSession(room.id);
      if (current) {
        this.forgetSession(current.sessionId);
      }

      // Full reset: cleanup old session + create fresh one
      const session = await this.gameService.resetGame(room.id);
      await this.setRoomStatus(room, 'waiting');

      // Reset all players' ready status when game resets
      await this.roomService.resetAllPlayersReady(room.id);

      this.server.to(`room:${room.id}`).emit('game:reset', {
        sessionId: session.id,
        sessionNumber: session.sessionNumber,
      });
    });
  }

  private forgetSession(sessionId: number): void {
    this.stopAutoCall(sessionId);
    this.autoCallWanted.delete(sessionId);
    this.nearWinCounts.delete(sessionId);
    this.nearWinLines.delete(sessionId);
    this.nearWinNumbers.delete(sessionId);
    this.fun.picks.delete(sessionId);
    this.nearWinQueues.delete(sessionId);
  }

  private async setRoomStatus(room: RoomEntity, status: 'waiting' | 'playing'): Promise<void> {
    if (room.status === status) return;
    await this.roomService.setStatus(room.id, status);
    room.status = status;
  }

  @SubscribeMessage('chat:send')
  async handleChatSend(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: ChatSendPayload,
  ) {
    await this.roomAction(client, {}, async (room, userId) => {
      const user = await this.userService.findById(userId);

      // Check if it's a sticker message
      if (data.stickerId) {
        // Check sticker exists in database (supports both DB stickers and legacy hardcoded stickers)
        const sticker = await this.stickerService.getByStickerId(data.stickerId);
        if (!sticker || !sticker.isActive) {
          throw new Error('Sticker không tồn tại');
        }

        // Save sticker message to database
        const savedMessage = await this.chatService.saveStickerMessage(
          room.id,
          userId,
          data.stickerId,
        );

        const message: ChatMessagePayload = {
          id: String(savedMessage.id),
          senderId: userId,
          senderName: user.displayName || user.username,
          senderAvatar: user.avatarUrl,
          senderWinCount: user.winCount ?? 0,
          content: '',
          timestamp: savedMessage.createdAt,
          type: 'sticker',
          stickerId: data.stickerId,
          roomCode: data.roomCode,
        };

        this.server.to(`room:${room.id}`).emit('chat:message', message);
        return;
      }

      // Regular text message
      const content = typeof data.content === 'string' ? data.content.trim() : '';
      if (!content) return;

      // Save message to database
      const savedMessage = await this.chatService.saveMessage(
        room.id,
        userId,
        content,
        'text',
      );

      const message: ChatMessagePayload = {
        id: String(savedMessage.id),
        senderId: userId,
        senderName: user.displayName || user.username,
        senderAvatar: user.avatarUrl,
        senderWinCount: user.winCount ?? 0,
        content,
        timestamp: savedMessage.createdAt,
        type: 'text',
        roomCode: data.roomCode,
      };

      // Broadcast to all players in the room
      this.server.to(`room:${room.id}`).emit('chat:message', message);
    });
  }

  // ----- Just for fun: lucky numbers, thrown stickers, play-money envelopes -----

  @SubscribeMessage('fun:state')
  async handleFunState(@ConnectedSocket() client: AuthenticatedSocket) {
    await this.roomAction(client, {}, async (room, userId) => {
      client.emit('fun:state', await this.buildFunState(room, userId));
    });
  }

  @SubscribeMessage('fun:lucky')
  async handleLuckyPick(@ConnectedSocket() client: AuthenticatedSocket, @MessageBody() data: { number: number }) {
    await this.roomAction(client, {}, async (room, userId) => {
      const session = this.gameService.findSessionForRoom(room.id);
      if (!session || session.state.status !== 'preparing') {
        throw new Error('Chỉ chọn số hên trước khi ván bắt đầu');
      }
      const number = data?.number;
      if (!Number.isInteger(number) || number < 1 || number > 90) throw new Error('Số hên phải từ 1 đến 90');
      this.fun.setPick(session.sessionId, { ...(await this.funPlayer(userId)), number });
      this.server.to(`room:${room.id}`).emit('fun:picks', { sessionId: session.sessionId, picks: this.fun.picksOf(session.sessionId) });
    });
  }

  @SubscribeMessage('fun:throw')
  async handleThrow(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { stickerId: string; targetUserId?: number | null },
  ) {
    await this.roomAction(client, {}, async (room, userId) => {
      const sticker = await this.stickerService.getByStickerId(String(data?.stickerId));
      if (!sticker || !sticker.isActive) throw new Error('Sticker không tồn tại');
      const target = data.targetUserId ?? null;
      if (target !== null && (target === userId || !room.players.some((p) => p.userId === target))) {
        throw new Error('Người này không ở trong phòng');
      }
      if (!this.fun.canThrow(userId)) return;
      this.server.to(`room:${room.id}`).emit('fun:thrown', {
        from: await this.funPlayer(userId),
        to: target === null ? null : await this.funPlayer(target),
        url: sticker.url,
      });
    });
  }

  @SubscribeMessage('fun:lixi-give')
  async handleLixiGive(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { total: number; mode: LixiMode },
  ) {
    await this.roomAction(client, {}, async (room, userId) => {
      const last = await this.reportService.getLastRound(room.id);
      if (!last || last.winnerId !== userId) throw new Error('Chỉ người thắng ván vừa rồi mới phát lì xì được');
      if (this.fun.envelopes.has(last.sessionId)) throw new Error('Ván này đã phát lì xì rồi');
      if (!(LIXI_TOTALS as readonly number[]).includes(data?.total)) throw new Error('Mức lộc không hợp lệ');
      const receivers = last.playerIds.filter((id) => id !== userId);
      if (!receivers.length) throw new Error('Không có ai để nhận lì xì');
      this.fun.envelopes.set(last.sessionId, {
        giverId: userId,
        total: data.total,
        shares: RoomFun.split(data.total, receivers, data.mode === 'even' ? 'even' : 'random'),
        opened: new Set(),
      });
      await this.sendFunStateToRoom(room);
    });
  }

  @SubscribeMessage('fun:lixi-open')
  async handleLixiOpen(@ConnectedSocket() client: AuthenticatedSocket, @MessageBody() data: { sessionId: number }) {
    await this.roomAction(client, {}, async (room, userId) => {
      const envelope = this.fun.envelopes.get(data?.sessionId);
      const last = await this.reportService.getLastRound(room.id);
      if (!envelope || last?.sessionId !== data.sessionId || !envelope.shares.has(userId)) {
        throw new Error('Không có bao lì xì cho bạn');
      }
      envelope.opened.add(userId);
      client.emit('fun:state', await this.buildFunState(room, userId));
    });
  }

  private async funPlayer(userId: number): Promise<FunPlayer> {
    const user = await this.userService.findById(userId);
    return { userId, name: user.displayName || user.username, avatarUrl: user.avatarUrl };
  }

  private async buildFunState(room: RoomEntity, userId: number): Promise<FunState> {
    const session = this.gameService.findSessionForRoom(room.id);
    const sessionId = session?.sessionId ?? 0;
    const last = await this.reportService.getLastRound(room.id);
    const envelope = last ? this.fun.envelopes.get(last.sessionId) : undefined;
    return {
      sessionId,
      picks: this.fun.picksOf(sessionId),
      lixi: last && envelope ? await this.lixiView(last.sessionId, envelope, userId) : null,
      canGiveLixi: !!last && !envelope && last.winnerId === userId && last.playerIds.some((id) => id !== userId),
    };
  }

  private async lixiView(sessionId: number, envelope: Envelope, userId: number): Promise<LixiView> {
    const sees = envelope.giverId === userId || envelope.opened.has(userId);
    const shares = sees
      ? await Promise.all([...envelope.shares].map(async ([id, amount]) => ({ ...(await this.funPlayer(id)), amount })))
      : null;
    return {
      sessionId,
      giver: await this.funPlayer(envelope.giverId),
      total: envelope.total,
      unopened: envelope.shares.size - envelope.opened.size,
      shares: shares?.sort((a, b) => b.amount - a.amount) ?? null,
      mine: envelope.shares.has(userId) && !envelope.opened.has(userId),
    };
  }

  /** Each player sees a different envelope, so it goes out on their own channels */
  private async sendFunStateToRoom(room: RoomEntity): Promise<void> {
    for (const player of room.players) {
      this.server.to(userChannel(player.userId)).emit('fun:state', await this.buildFunState(room, player.userId));
    }
  }

  private waitingUnion(sessionId: number): number {
    return new Set([...(this.nearWinNumbers.get(sessionId)?.values() ?? [])].flat()).size;
  }

  @SubscribeMessage('chat:typing')
  async handleChatTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: ChatTypingPayload,
  ) {
    if (!client.userId || !client.currentRoomId) return;

    try {
      const user = await this.userService.findById(client.userId);

      // Broadcast typing status to other players in the room (not sender)
      client.to(`room:${client.currentRoomId}`).emit('chat:typing', {
        roomCode: data.roomCode,
        user: {
          userId: client.userId,
          displayName: user.displayName || user.username,
        },
        isTyping: data.isTyping,
      });
    } catch {
      // Silently ignore typing errors
    }
  }

  notifyPayment(userId: number, payload: { roomCode: string; payment: unknown }): void {
    this.server.to(userChannel(userId)).emit('payment:settlement', payload);
  }

  @SubscribeMessage('payment:toggle-paid')
  async handlePaymentTogglePaid(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: PaymentTogglePaidPayload,
  ) {
    // Queued per room, so two payers ticking at once cannot overwrite each other
    await this.roomAction(client, {}, async (room, userId) => {
      const messageId = parseInt(data?.messageId, 10);
      const message = isId(messageId) ? await this.chatService.findMessageById(messageId) : null;

      if (!message || message.roomId !== room.id || message.type !== 'payment_report' || !message.paymentData) {
        throw new Error('Không tìm thấy tin nhắn báo cáo');
      }

      // Only winner or the specific payer can toggle paid status
      const isWinner = userId === message.paymentData.winnerId;
      const isPayer = data.payerUserId === userId;

      if (!isWinner && !isPayer) {
        throw new Error('Bạn không có quyền thay đổi trạng thái này');
      }

      // Update the payment status
      const updatedMessage = await this.chatService.updatePaymentStatus(
        messageId,
        data.payerUserId,
        data.paid === true,
      );

      if (!updatedMessage) {
        throw new Error('Không thể cập nhật trạng thái thanh toán');
      }

      // Broadcast the update to all players in the room
      this.server.to(`room:${room.id}`).emit('payment:status-updated', {
        roomCode: data.roomCode,
        messageId: data.messageId,
        payerUserId: data.payerUserId,
        paid: data.paid === true,
        updatedBy: userId,
      });
    });
  }

  private callAndBroadcastNumber(sessionId: number, roomId: number): void {
    // Not active (paused, claimed, finished) is not the same as out of numbers
    if (this.gameService.getState(sessionId).status !== 'active') return;

    const number = this.gameService.callNextNumber(sessionId);
    if (number === null) {
      this.stopAutoCall(sessionId);
      this.server.to(`room:${roomId}`).emit('game:all-numbers-called');
      return;
    }

    const state = this.gameService.getState(sessionId);
    this.server.to(`room:${roomId}`).emit('game:number-called', {
      number,
      calledNumbers: state.calledNumbers,
      remaining: state.remainingNumbers.length,
    });

    const order = state.calledNumbers.length;
    if (order <= LUCKY_WINDOW) {
      for (const pick of this.fun.picksOf(sessionId)) {
        if (pick.number === number) this.server.to(`room:${roomId}`).emit('fun:lucky-hit', { ...pick, order });
      }
    }

    this.refreshNearWins(sessionId, roomId);
  }

  /**
   * Recompute who is "đang đợi" and tell the room about every change, including back to 0.
   * Runs after a call, a tick, an untick or a penalty. Queued per session so that an older,
   * slower run cannot overwrite a newer result.
   */
  private refreshNearWins(sessionId: number, roomId: number, onlyUserId?: number): void {
    const previous = this.nearWinQueues.get(sessionId) ?? Promise.resolve();
    const next = previous
      .then(() => this.broadcastNearWinChanges(sessionId, roomId, onlyUserId))
      .catch((err) => {
        // Non-critical: don't break the game flow
        this.logger.warn(`Near-win check failed: ${err}`);
      });
    this.nearWinQueues.set(sessionId, next);
  }

  private async broadcastNearWinChanges(sessionId: number, roomId: number, onlyUserId?: number): Promise<void> {
    const state = this.gameService.getState(sessionId);
    const calledSet = new Set(state.calledNumbers);

    const room = await this.roomService.findById(roomId);
    const enabledWinTypes = {
      horizontal: room.winHorizontal,
      vertical: room.winVertical,
      diagonal: room.winDiagonal,
    };

    // Collect userId -> sheetIds from purchased sheets
    const userSheets = new Map<number, number[]>();
    for (const [sheetId, userId] of state.purchasedSheets) {
      if (onlyUserId !== undefined && userId !== onlyUserId) continue;
      if (!userSheets.has(userId)) userSheets.set(userId, []);
      userSheets.get(userId)!.push(sheetId);
    }

    let counts = this.nearWinCounts.get(sessionId);
    if (!counts) this.nearWinCounts.set(sessionId, (counts = new Map()));

    for (const [userId, sheetIds] of userSheets) {
      let count = 0;
      let newLine = false;
      let numbers: number[] = [];
      if (!state.penalizedPlayers.has(userId)) {
        const tickets: TicketData[] = [];
        const marked = new Map<number, Set<number>>();
        for (const sheetId of sheetIds) {
          const sheet = await this.ticketService.getSheetById(sheetId);
          if (!sheet) continue;
          for (const ticket of [sheet.ticket1, sheet.ticket2, sheet.ticket3].filter(Boolean)) {
            tickets.push({
              id: ticket.id,
              ticketNumber: ticket.ticketNumber,
              colorGroup: ticket.colorGroup as TicketData['colorGroup'],
              rows: [ticket.row1, ticket.row2, ticket.row3] as TicketData['rows'],
            });
            marked.set(ticket.id, await this.gameService.getMarkedNumbersForTicket(sessionId, userId, ticket.id));
          }
        }
        const lines = getWaitingLines(tickets, calledSet, marked, enabledWinTypes);
        numbers = [...new Set(lines.map((line) => line.missingNumber))].sort((a, b) => a - b);
        count = numbers.length;

        // A line is announced once: unticking and ticking it again is not news
        let seen = this.nearWinLines.get(sessionId);
        if (!seen) this.nearWinLines.set(sessionId, (seen = new Set()));
        for (const { key } of lines) {
          if (seen.has(`${userId}:${key}`)) continue;
          seen.add(`${userId}:${key}`);
          newLine = true;
        }
      }

      let waiting = this.nearWinNumbers.get(sessionId);
      if (!waiting) this.nearWinNumbers.set(sessionId, (waiting = new Map()));
      const unchanged = numbers.join() === (waiting.get(userId) ?? []).join();
      if (!newLine && unchanged && count === (counts.get(userId) ?? 0)) continue;
      counts.set(userId, count);
      waiting.set(userId, numbers);

      const user = await this.userService.findById(userId);
      this.server.to(`room:${roomId}`).emit('player:near-win', {
        userId,
        displayName: user.displayName || user.username,
        avatarUrl: user.avatarUrl,
        nearWinCount: count,
        newLine,
        union: this.waitingUnion(sessionId),
      });
    }
  }

  private isAutoCallEnabled(sessionId: number, room: RoomEntity): boolean {
    const { status } = this.gameService.getState(sessionId);
    if (status === 'preparing' || status === 'finished') return false;
    return this.autoCallWanted.get(sessionId) ?? room.callMode === 'auto';
  }

  /** Start the timer of a running game if auto-call is wanted and none is running */
  private ensureAutoCall(sessionId: number, room: RoomEntity): void {
    if (this.autoCallTimers.has(sessionId)) return;
    if (this.gameService.getState(sessionId).status !== 'active') return;
    if (!this.isAutoCallEnabled(sessionId, room)) return;
    this.startAutoCall(sessionId, room.id, room.autoCallInterval);
  }

  private startAutoCall(sessionId: number, roomId: number, intervalSeconds: number): void {
    this.stopAutoCall(sessionId);

    const timer = setInterval(() => {
      // Queued behind the room's other actions: a Kinh still being checked must stop this call
      this.inRoom(roomId, async () => {
        if (this.autoCallTimers.get(sessionId) !== timer) return;
        if (this.gameService.getState(sessionId).status !== 'active') {
          this.stopAutoCall(sessionId);
          return;
        }
        this.callAndBroadcastNumber(sessionId, roomId);
      }).catch((error) => {
        this.logger.warn(`Auto-call for session ${sessionId} stopped: ${error}`);
        this.stopAutoCall(sessionId);
      });
    }, Math.max(1, intervalSeconds || 0) * 1000);

    this.autoCallTimers.set(sessionId, timer);
  }

  private stopAutoCall(sessionId: number): void {
    const timer = this.autoCallTimers.get(sessionId);
    if (timer) {
      clearInterval(timer);
      this.autoCallTimers.delete(sessionId);
    }
  }

  private async buildClaimsPayload(sessionId: number) {
    const state = this.gameService.getState(sessionId);
    const claims = await Promise.all(
      state.kinhClaims.map(async (claim) => {
        const user = await this.userService.findById(claim.userId);
        const ticket = await this.ticketService.getTicketById(claim.ticketId);
        const ticketRows = ticket ? [ticket.row1, ticket.row2, ticket.row3] : null;
        const winningNumbers = this.extractWinningNumbers(ticketRows, claim.winType, claim.lineDetails);
        return {
          userId: claim.userId,
          displayName: user.displayName || user.username,
          avatarUrl: user.avatarUrl,
          winType: claim.winType,
          winningNumbers,
          claimOrder: claim.claimOrder,
        };
      }),
    );
    return { claims };
  }

  private async buildVerifyPayloads(sessionId: number) {
    const state = this.gameService.getState(sessionId);
    const claims = await Promise.all(
      state.kinhClaims.map(async (claim) => {
        const user = await this.userService.findById(claim.userId);
        const ticket = await this.ticketService.getTicketById(claim.ticketId);
        const markedCells = ticket
          ? await this.buildMarkedCellsForTicket(sessionId, claim.userId, ticket)
          : [];
        return {
          userId: claim.userId,
          displayName: user.displayName || user.username,
          ticket: ticket
            ? {
                id: ticket.id,
                ticketNumber: ticket.ticketNumber,
                colorGroup: ticket.colorGroup,
                rows: [ticket.row1, ticket.row2, ticket.row3],
              }
            : null,
          markedCells,
          calledNumbers: state.calledNumbers,
          winType: claim.winType,
          lineDetails: claim.lineDetails,
          preValidated: claim.preValidated,
        };
      }),
    );
    return { claims };
  }

  private async buildMarkedCellsForTicket(
    sessionId: number,
    userId: number,
    ticket: any,
  ): Promise<{ ticketId: number; rowIndex: number; colIndex: number; numberValue: number }[]> {
    const calledSet = new Set(this.gameService.getState(sessionId).calledNumbers);
    const rows = [ticket.row1, ticket.row2, ticket.row3];
    const result: { ticketId: number; rowIndex: number; colIndex: number; numberValue: number }[] = [];
    for (let ri = 0; ri < rows.length; ri++) {
      for (let ci = 0; ci < rows[ri].length; ci++) {
        const cell = rows[ri][ci];
        if (cell !== null && calledSet.has(cell)) {
          result.push({ ticketId: ticket.id, rowIndex: ri, colIndex: ci, numberValue: cell });
        }
      }
    }
    return result;
  }

  private extractWinningNumbers(
    ticketRows: ((number | null)[])[] | null,
    winType: string,
    lineDetails: LineDetails | null,
  ): number[] {
    if (!ticketRows || !lineDetails) return [];
    const nums: number[] = [];
    if (winType === 'horizontal' && lineDetails.rowIndex !== undefined) {
      const row = ticketRows[lineDetails.rowIndex];
      if (row) {
        for (const cell of row) {
          if (cell !== null && cell !== 0) nums.push(cell);
        }
      }
    } else if (winType === 'vertical' && lineDetails.colIndex !== undefined) {
      for (const row of ticketRows) {
        if (row) {
          const cell = row[lineDetails.colIndex!];
          if (cell !== null && cell !== 0) nums.push(cell);
        }
      }
    } else if (winType === 'diagonal') {
      const startCol = lineDetails.startCol ?? 0;
      const isMain = lineDetails.direction === 'main';
      for (let r = 0; r < ticketRows.length; r++) {
        const c = isMain ? startCol + r : startCol - r;
        if (c >= 0 && c < (ticketRows[r]?.length ?? 0)) {
          const cell = ticketRows[r][c];
          if (cell !== null && cell !== 0) nums.push(cell);
        }
      }
    }
    return nums;
  }

  private async announceWinner(
    sessionId: number,
    winnerId: number,
    room: RoomEntity,
  ): Promise<void> {
    const roomId = room.id;
    const state = this.gameService.getState(sessionId);
    const result = await this.gameService.approveKinhForUser(sessionId, winnerId, room.pricePerSheet);
    this.stopAutoCall(sessionId);
    await this.setRoomStatus(room, 'waiting');
    await this.userService.incrementWinCount(winnerId);
    const winner = await this.userService.findById(winnerId);
    const payments = this.gameService.calculatePayments(
      sessionId,
      state.pricePerSheet ?? room.pricePerSheet,
      winnerId,
    );

    const paymentReport: {
      userId: number;
      displayName: string;
      avatarUrl: string | null;
      sheetCount: number;
      amount: number;
    }[] = [];

    const userSheetCounts = new Map<number, number>();
    for (const [, userId] of state.purchasedSheets) {
      userSheetCounts.set(userId, (userSheetCounts.get(userId) || 0) + 1);
    }

    for (const payment of payments) {
      const paymentUser = await this.userService.findById(payment.userId);
      paymentReport.push({
        userId: payment.userId,
        displayName: paymentUser.displayName || paymentUser.username,
        avatarUrl: paymentUser.avatarUrl,
        sheetCount: userSheetCounts.get(payment.userId) || 0,
        amount: payment.amount,
      });
    }

    const totalWinAmount = paymentReport.reduce((sum, p) => sum + p.amount, 0);

    this.server.to(`room:${roomId}`).emit('kinh:winner-announcement', {
      winnerId,
      displayName: winner.displayName || winner.username,
      avatarUrl: winner.avatarUrl,
      qrCodeUrl: winner.qrCodeUrl,
      winType: result.winType,
      ticketId: result.winningTicketId,
      paymentReport,
      totalWinAmount,
    });

    this.server.to(userChannel(winnerId)).emit('kinh:you-won', {
      winType: result.winType,
      ticketId: result.winningTicketId,
    });

    for (const payment of payments) {
      this.server.to(userChannel(payment.userId)).emit('payment:required', {
        amount: payment.amount,
        winnerId,
        winnerDisplayName: winner.displayName || winner.username,
        winnerQrCodeUrl: winner.qrCodeUrl,
      });
    }

    // Auto-send payment report chat message
    if (paymentReport.length > 0) {
      const paymentData: PaymentReportData = {
        winnerId,
        winnerName: winner.displayName || winner.username,
        winnerAvatar: winner.avatarUrl,
        winnerQrCodeUrl: winner.qrCodeUrl,
        winType: result.winType as 'horizontal' | 'vertical' | 'diagonal',
        totalAmount: totalWinAmount,
        payers: paymentReport.map((p) => ({
          userId: p.userId,
          displayName: p.displayName,
          avatarUrl: p.avatarUrl,
          sheetCount: p.sheetCount,
          amount: p.amount,
          paid: false,
        })),
      };

      const savedPaymentMsg = await this.chatService.savePaymentReportMessage(
        roomId,
        winnerId,
        paymentData,
      );

      // Broadcast to room
      this.server.to(`room:${roomId}`).emit('chat:message', {
        id: String(savedPaymentMsg.id),
        senderId: winnerId,
        senderName: winner.displayName || winner.username,
        senderAvatar: winner.avatarUrl,
        content: '📋 Kết quả Lô Tô',
        timestamp: savedPaymentMsg.createdAt,
        type: 'payment_report',
        paymentData,
        roomCode: room.roomCode,
      });
    }
  }

  private async resolveChallenge(sessionId: number, roomId: number): Promise<void> {
    this.gameService.clearChallengeTimer(sessionId);
    const challenge = this.gameService.getState(sessionId).challenge;
    const { winnerId, picks, allCardValues } = this.gameService.resolveChallengeWinner(sessionId);

    // Build picks with display names
    const picksWithNames = await Promise.all(
      picks.map(async (p) => {
        const u = await this.userService.findById(p.userId);
        return {
          userId: p.userId,
          displayName: u.displayName || u.username,
          cardIndex: p.cardIndex,
          value: p.value,
        };
      }),
    );

    const winnerUser = winnerId > 0 ? await this.userService.findById(winnerId) : null;

    const result = {
      winnerId,
      winnerDisplayName: winnerUser ? (winnerUser.displayName || winnerUser.username) : '',
      picks: picksWithNames,
      allCardValues,
    };
    if (challenge) challenge.result = result;
    this.server.to(`room:${roomId}`).emit('challenge:result', result);

    // Auto-approve winner after 4s delay
    if (winnerId > 0) {
      setTimeout(() => {
        this.inRoom(roomId, async () => {
          // The owner may have approved, rejected or reset in the meantime
          if (!this.gameService.isCurrentSession(sessionId, roomId)) return;
          const { kinhClaims } = this.gameService.getState(sessionId);
          if (!kinhClaims.some((c) => c.userId === winnerId)) return;
          await this.announceWinner(sessionId, winnerId, await this.roomService.findById(roomId));
        }).catch((err) => this.logger.error('Failed to auto-approve challenge winner', err));
      }, 4000);
    }
  }

  private async resolveChallengeTimeout(sessionId: number, roomId: number): Promise<void> {
    try {
      await this.inRoom(roomId, async () => {
        if (!this.gameService.isCurrentSession(sessionId, roomId)) return;
        const state = this.gameService.getState(sessionId);
        if (!state.challenge || state.challenge.status !== 'picking') return;

        // Auto-pick cards for non-pickers, sorted by username alphabetically
        const nonPickerIds = state.challenge.participantIds.filter(
          (id) => !state.challenge!.picks.has(id),
        );

        if (nonPickerIds.length > 0) {
          // Get usernames for sorting
          const nonPickerUsers = await Promise.all(
            nonPickerIds.map(async (uid) => {
              const u = await this.userService.findById(uid);
              return { userId: uid, username: (u.displayName || u.username).toLowerCase() };
            }),
          );
          nonPickerUsers.sort((a, b) => a.username.localeCompare(b.username));

          // Find available card indices (not already taken)
          const takenIndices = new Set(
            Array.from(state.challenge.picks.values()).map((p) => p.cardIndex),
          );
          const availableIndices: number[] = [];
          for (let i = 0; i < state.challenge.cards.length; i++) {
            if (!takenIndices.has(i)) availableIndices.push(i);
          }

          // Auto-assign cards in order
          for (let i = 0; i < nonPickerUsers.length && i < availableIndices.length; i++) {
            const cardIndex = availableIndices[i];
            const value = state.challenge.cards[cardIndex];
            state.challenge.picks.set(nonPickerUsers[i].userId, { cardIndex, value });
          }
        }

        // Resolve with all picks (manual + auto-assigned)
        await this.resolveChallenge(sessionId, roomId);
      });
    } catch (err) {
      this.logger.error('Failed to resolve challenge timeout', err);
    }
  }
}
