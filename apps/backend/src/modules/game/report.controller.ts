import { Controller, ForbiddenException, Get, Param, UseGuards } from '@nestjs/common';
import { ReportService } from './report.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserEntity } from '../user/user.entity';
import { RoomService } from '../room/room.service';

@Controller('rooms/:code/report')
@UseGuards(JwtAuthGuard)
export class ReportController {
  constructor(
    private readonly reportService: ReportService,
    private readonly roomService: RoomService,
  ) {}

  @Get('personal')
  async getPersonalReport(
    @Param('code') roomCode: string,
    @CurrentUser() user: UserEntity,
  ) {
    const room = await this.findRoomAsMember(roomCode, user.id);
    return this.reportService.getPersonalReport(user.id, room.id);
  }

  @Get('leaderboard')
  async roomLeaderboard(@Param('code') roomCode: string, @CurrentUser() user: UserEntity) {
    const room = await this.findRoomAsMember(roomCode, user.id);
    return this.reportService.getLeaderboard(room.id);
  }

  @Get('room')
  async getRoomReport(@Param('code') roomCode: string, @CurrentUser() user: UserEntity) {
    const room = await this.findRoomAsMember(roomCode, user.id);
    return this.reportService.getRoomReport(room.id);
  }

  private async findRoomAsMember(roomCode: string, userId: number) {
    const room = await this.roomService.findByCode(roomCode);
    if (!room.players.some((p) => p.userId === userId)) {
      throw new ForbiddenException('Bạn không ở trong phòng này');
    }
    return room;
  }
}

/** Monday 00:00 in Vietnam (UTC+7), as an instant */
export function startOfVietnamWeek(now = new Date()): Date {
  const local = new Date(now.getTime() + 7 * 3600_000);
  const monday = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - ((local.getUTCDay() + 6) % 7));
  return new Date(monday - 7 * 3600_000);
}

@Controller('leaderboard')
@UseGuards(JwtAuthGuard)
export class LeaderboardController {
  constructor(private readonly reportService: ReportService) {}

  @Get('week')
  week(@CurrentUser() user: UserEntity) {
    const since = startOfVietnamWeek();
    const daysIn = Math.floor((Date.now() - since.getTime()) / 86_400_000);
    return this.reportService.getWeekBoard(user.id, since, Math.max(0, 6 - daysIn));
  }
}
