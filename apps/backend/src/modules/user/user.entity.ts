import {
  AfterInsert,
  AfterUpdate,
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { RoomEntity } from '../room/entities/room.entity';
import { RoomPlayerEntity } from '../room/entities/room-player.entity';
import { maskProfanity } from '@loto/shared';
import { maskedColumn } from '../../common/masked-column';

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true, length: 50, transformer: maskedColumn })
  username: string;

  @Column({ unique: true, length: 100 })
  email: string;

  @Column({ name: 'password_hash', length: 255 })
  passwordHash: string;

  @Column({ name: 'display_name', length: 100, nullable: true, transformer: maskedColumn })
  displayName: string;

  /**
   * Applies whenever a user is serialised (REST or socket), including users nested in rooms.
   * Endpoints that show someone their own email, or the admin list, build their own objects.
   */
  toJSON() {
    const { passwordHash, email, ...safe } = this;
    return safe;
  }

  /** A freshly saved entity still holds the raw text; mask it before it is returned. */
  @AfterInsert()
  @AfterUpdate()
  maskName() {
    if (this.username) this.username = maskProfanity(this.username);
    if (this.displayName) this.displayName = maskProfanity(this.displayName);
  }

  @Column({ name: 'avatar_url', length: 500, nullable: true })
  avatarUrl: string;

  @Column({ name: 'qr_code_url', length: 500, nullable: true })
  qrCodeUrl: string;

  @Column({ name: 'win_count', default: 0 })
  winCount: number;

  @Column({ type: 'enum', enum: ['user', 'admin'], default: 'user' })
  role: 'user' | 'admin';

  @Column({ name: 'is_banned', default: false })
  isBanned: boolean;

  @Column({ name: 'banned_at', type: 'timestamp', nullable: true })
  bannedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => RoomEntity, (room) => room.owner)
  ownedRooms: RoomEntity[];

  @OneToMany(() => RoomPlayerEntity, (rp) => rp.user)
  roomPlayers: RoomPlayerEntity[];
}
