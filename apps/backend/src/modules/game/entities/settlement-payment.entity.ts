import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { SettlementStatus } from '@loto/shared';

@Entity('settlement_payments')
@Index('idx_settlement_room', ['roomId', 'status'])
export class SettlementPaymentEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'room_id', type: 'int' })
  roomId: number;

  @Column({ name: 'from_user_id', type: 'int' })
  fromUserId: number;

  @Column({ name: 'to_user_id', type: 'int' })
  toUserId: number;

  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: SettlementStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
