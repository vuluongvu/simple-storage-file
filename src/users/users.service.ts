import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { User } from './entities/user.entity.js';
import { RegisterDto } from '../auth/dto/register.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { hashPassword } from '../common/utils/hash.util.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(
    dto: RegisterDto & {
      isVerified?: boolean;
      verificationToken?: string | null;
      verificationTokenExpires?: Date | null;
    },
  ): Promise<User> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.userRepository.findOne({
      where: { email: normalizedEmail },
    });

    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const hashedPassword = await hashPassword(dto.password);
    const user = this.userRepository.create({
      email: normalizedEmail,
      password: hashedPassword,
      fullName: dto.fullName?.trim(),
      username: normalizedEmail,
      isVerified: dto.isVerified ?? false,
      verificationToken: dto.verificationToken ?? null,
      verificationTokenExpires: dto.verificationTokenExpires ?? null,
    });

    return this.userRepository.save(user);
  }

  async findById(id: number): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalizedEmail = email.trim().toLowerCase();
    return this.userRepository.findOne({ where: { email: normalizedEmail } });
  }

  async findByEmailWithPassword(email: string): Promise<User | null> {
    const normalizedEmail = email.trim().toLowerCase();
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('LOWER(user.email) = :email', { email: normalizedEmail })
      .getOne();
  }

  async findByEmailWithAuthDetails(email: string): Promise<User | null> {
    const normalizedEmail = email.trim().toLowerCase();
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect([
        'user.password',
        'user.verificationToken',
        'user.verificationTokenExpires',
        'user.resetPasswordToken',
        'user.resetPasswordExpires',
      ])
      .where('LOWER(user.email) = :email', { email: normalizedEmail })
      .getOne();
  }

  async findByVerificationToken(token: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect(['user.verificationToken', 'user.verificationTokenExpires'])
      .where('user.verificationToken = :token', { token })
      .getOne();
  }

  async findByResetPasswordToken(token: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect([
        'user.password',
        'user.resetPasswordToken',
        'user.resetPasswordExpires',
      ])
      .where('user.resetPasswordToken = :token', { token })
      .getOne();
  }

  async save(user: User): Promise<User> {
    return this.userRepository.save(user);
  }

  async findByGoogleId(googleId: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { googleId } });
  }

  async findOrCreateGoogleUser(profile: {
    googleId: string;
    email: string;
    fullName?: string;
    avatarUrl?: string;
  }): Promise<User> {
    const normalizedEmail = profile.email.trim().toLowerCase();

    // 1. Try to find user by googleId
    let user = await this.findByGoogleId(profile.googleId);
    if (user) {
      if (profile.avatarUrl && !user.avatarUrl) {
        user.avatarUrl = profile.avatarUrl;
      }
      if (profile.fullName && !user.fullName) {
        user.fullName = profile.fullName;
      }
      return this.userRepository.save(user);
    }

    // 2. Try to find user by email to link Google account
    user = await this.findByEmail(normalizedEmail);
    if (user) {
      user.googleId = profile.googleId;
      user.isVerified = true; // Google account emails are pre-verified
      if (profile.avatarUrl && !user.avatarUrl) {
        user.avatarUrl = profile.avatarUrl;
      }
      if (profile.fullName && !user.fullName) {
        user.fullName = profile.fullName;
      }
      return this.userRepository.save(user);
    }

    // 3. Create new user with Google OAuth credentials
    const randomPassword = randomBytes(32).toString('hex');
    const hashedPassword = await hashPassword(randomPassword);

    const newUser = this.userRepository.create({
      email: normalizedEmail,
      username: normalizedEmail,
      fullName: profile.fullName || normalizedEmail.split('@')[0],
      avatarUrl: profile.avatarUrl,
      googleId: profile.googleId,
      password: hashedPassword,
      isVerified: true,
    });

    return this.userRepository.save(newUser);
  }

  async update(userId: number, dto: UpdateUserDto): Promise<User> {
    const user = await this.findById(userId);

    if (dto.fullName !== undefined) {
      user.fullName = dto.fullName.trim();
    }

    return this.userRepository.save(user);
  }

  async searchByEmail(queryEmail: string): Promise<User[]> {
    const normalized = queryEmail.trim().toLowerCase();
    const users = await this.userRepository.find({
      where: { email: Like(`%${normalized}%`) },
      select: { id: true, email: true, fullName: true, createdAt: true },
      take: 20,
    });
    return users;
  }
}
