import { Body, Controller, ForbiddenException, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { IsInt, Min } from 'class-validator';
import type { SettlementPayment } from '@loto/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserEntity } from '../user/user.entity';
import { RoomService } from '../room/room.service';
import { ReportService } from '../game/report.service';
import { GameGateway } from './game.gateway';

class ReportPaymentDto {
  @IsInt()
  @Min(1)
  toUserId: number;
}

/** Transfers between players, reported from the ledger and confirmed by the receiver. */
@Controller('rooms/:code/payments')
@UseGuards(JwtAuthGuard)
export class PaymentController {
  constructor(
    private readonly reportService: ReportService,
    private readonly roomService: RoomService,
    private readonly gateway: GameGateway,
  ) {}

  @Post()
  async report(@Param('code') code: string, @Body() dto: ReportPaymentDto, @CurrentUser() user: UserEntity) {
    const room = await this.findRoomAsMember(code, user.id);
    const payment = await this.reportService.reportPayment(room.id, user.id, dto.toUserId);
    return this.tell(payment.toUserId, code, payment);
  }

  @Post(':id/confirm')
  async confirm(@Param('code') code: string, @Param('id', ParseIntPipe) id: number, @CurrentUser() user: UserEntity) {
    const room = await this.findRoomAsMember(code, user.id);
    const payment = await this.reportService.answerPayment(room.id, id, user.id, 'confirmed');
    return this.tell(payment.fromUserId, code, payment);
  }

  @Post(':id/reject')
  async reject(@Param('code') code: string, @Param('id', ParseIntPipe) id: number, @CurrentUser() user: UserEntity) {
    const room = await this.findRoomAsMember(code, user.id);
    const payment = await this.reportService.answerPayment(room.id, id, user.id, 'rejected');
    return this.tell(payment.fromUserId, code, payment);
  }

  @Post(':id/cancel')
  async cancel(@Param('code') code: string, @Param('id', ParseIntPipe) id: number, @CurrentUser() user: UserEntity) {
    const room = await this.findRoomAsMember(code, user.id);
    const payment = await this.reportService.answerPayment(room.id, id, user.id, 'cancelled');
    return this.tell(payment.toUserId, code, payment);
  }

  private tell(userId: number, roomCode: string, payment: SettlementPayment) {
    this.gateway.notifyPayment(userId, { roomCode, payment });
    return payment;
  }

  private async findRoomAsMember(roomCode: string, userId: number) {
    const room = await this.roomService.findByCode(roomCode);
    if (!room.players.some((p) => p.userId === userId)) {
      throw new ForbiddenException('Bạn không ở trong phòng này');
    }
    return room;
  }
}
