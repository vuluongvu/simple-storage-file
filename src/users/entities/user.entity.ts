import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Role } from '../../common/enums/role.enum.js';
import { Exclude } from 'class-transformer';
import { FileEntity } from '../../files/entities/file.entity.js';
import { FileShareEntity } from '../../file-shares/entities/file-share.entity.js';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Index({ unique: true })
  @Column({ unique: true })
  email: string;

  @Exclude()
  @Column({ select: false })
  password: string;

  @Column({ name: 'full_name', nullable: true })
  fullName?: string;

  @Column({ unique: true, nullable: true })
  username?: string;

  @Column({ name: 'google_id', unique: true, nullable: true })
  googleId?: string;

  @Column({ name: 'avatar_url', nullable: true })
  avatarUrl?: string;

  @Column({ type: 'enum', enum: Role, default: Role.USER })
  role: Role;

  @Column({ name: 'is_verified', type: 'boolean', default: false })
  isVerified: boolean;

  @Exclude()
  @Column({ name: 'verification_token', type: 'varchar', length: 255, nullable: true, select: false })
  verificationToken?: string | null;

  @Exclude()
  @Column({
    name: 'verification_token_expires',
    type: 'datetime',
    precision: 6,
    nullable: true,
    select: false,
  })
  verificationTokenExpires?: Date | null;

  @Exclude()
  @Column({ name: 'reset_password_token', type: 'varchar', length: 255, nullable: true, select: false })
  resetPasswordToken?: string | null;

  @Exclude()
  @Column({
    name: 'reset_password_expires',
    type: 'datetime',
    precision: 6,
    nullable: true,
    select: false,
  })
  resetPasswordExpires?: Date | null;

  @OneToMany(() => FileEntity, (file) => file.user)
  files: Relation<FileEntity[]>;

  @OneToMany(() => FileShareEntity, (share) => share.sharedWithUser)
  fileShares: Relation<FileShareEntity[]>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
