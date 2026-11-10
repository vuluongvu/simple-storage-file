import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service.js';
import { MailService } from '../mail/mail.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { VerifyAccountDto } from './dto/verify-account.dto.js';
import { ResendVerificationDto } from './dto/resend-verification.dto.js';
import { SendVerificationCodeDto } from './dto/send-verification-code.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { GoogleLoginDto } from './dto/google-login.dto.js';
import { User } from '../users/entities/user.entity.js';
import { comparePassword, hashPassword } from '../common/utils/hash.util.js';
import { Role } from '../common/enums/role.enum.js';

@Injectable()
export class AuthService {
  // In-memory cache for pre-registration OTP codes (15 minutes validity)
  private readonly preRegCodes = new Map<string, { code: string; expiresAt: Date }>();

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    private readonly configService: ConfigService,
  ) {}

  private get isDev(): boolean {
    return this.configService.get<string>('NODE_ENV') !== 'production';
  }

  /**
   * Send a verification code to email before registering (Pre-registration flow)
   */
  async sendVerificationCode(dto: SendVerificationCodeDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.usersService.findByEmail(normalizedEmail);

    if (existing && existing.isVerified) {
      throw new ConflictException('Email đã được đăng ký và xác thực trong hệ thống');
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    this.preRegCodes.set(normalizedEmail, { code, expiresAt });
    await this.mailService.sendPreRegistrationOtp(normalizedEmail, code);

    return {
      message: 'Mã xác thực đã được gửi tới email của bạn. Vui lòng kiểm tra hộp thư.',
      email: normalizedEmail,
      expiresInMinutes: 15,
      ...(this.isDev ? { verificationCode: code } : {}),
    };
  }

  /**
   * Register user account.
   * If verificationCode is provided and valid, account is verified immediately.
   * Otherwise, account is created as unverified (isVerified = false) and must be verified before login.
   */
  async register(dto: RegisterDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();

    // Check if pre-registration verification code was submitted
    if (dto.verificationCode) {
      const pending = this.preRegCodes.get(normalizedEmail);
      if (
        !pending ||
        pending.code !== dto.verificationCode ||
        pending.expiresAt < new Date()
      ) {
        throw new BadRequestException('Mã xác thực không chính xác hoặc đã hết hạn');
      }

      this.preRegCodes.delete(normalizedEmail);

      const user = await this.usersService.create({
        ...dto,
        isVerified: true,
        verificationToken: null,
        verificationTokenExpires: null,
      });

      const token = await this.signToken(user.id, user.email, user.role);
      return {
        message: 'Đăng ký và xác thực tài khoản thành công',
        accessToken: token.accessToken,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          isVerified: true,
          createdAt: user.createdAt,
        },
      };
    }

    // Default flow: Create unverified account and send verification code
    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();
    const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const user = await this.usersService.create({
      ...dto,
      isVerified: false,
      verificationToken: verificationCode,
      verificationTokenExpires: verificationExpires,
    });

    await this.mailService.sendVerificationEmail(user.email, verificationCode);

    return {
      message:
        'Đăng ký tài khoản thành công. Vui lòng xác thực tài khoản qua email trước khi đăng nhập.',
      email: user.email,
      isVerified: false,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        isVerified: false,
        createdAt: user.createdAt,
      },
      ...(this.isDev ? { verificationCode } : {}),
    };
  }

  /**
   * Verify an unverified user account using the verification code
   */
  async verifyAccount(dto: VerifyAccountDto) {
    let user;

    if (dto.email) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      user = await this.usersService.findByEmailWithAuthDetails(normalizedEmail);
      if (!user || user.verificationToken !== dto.code) {
        throw new BadRequestException('Mã xác thực không chính xác hoặc email không khớp');
      }
    } else {
      user = await this.usersService.findByVerificationToken(dto.code);
      if (!user) {
        throw new BadRequestException('Mã xác thực không hợp lệ');
      }
    }

    if (!user.verificationTokenExpires || user.verificationTokenExpires < new Date()) {
      throw new BadRequestException('Mã xác thực đã hết hạn. Vui lòng yêu cầu gửi lại mã xác thực.');
    }

    user.isVerified = true;
    user.verificationToken = null;
    user.verificationTokenExpires = null;
    await this.usersService.save(user);

    const token = await this.signToken(user.id, user.email, user.role);

    return {
      message: 'Xác thực tài khoản thành công. Bạn có thể sử dụng hệ thống ngay bây giờ.',
      isVerified: true,
      accessToken: token.accessToken,
    };
  }

  /**
   * Resend account verification code
   */
  async resendVerification(dto: ResendVerificationDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.usersService.findByEmailWithAuthDetails(normalizedEmail);

    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản với email này');
    }

    if (user.isVerified) {
      return {
        message: 'Tài khoản của bạn đã được xác thực trước đó. Bạn có thể đăng nhập ngay.',
        isVerified: true,
      };
    }

    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();
    user.verificationToken = verificationCode;
    user.verificationTokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    await this.usersService.save(user);

    await this.mailService.sendVerificationEmail(user.email, verificationCode);

    return {
      message: 'Mã xác thực mới đã được gửi tới email của bạn.',
      email: user.email,
      ...(this.isDev ? { verificationCode } : {}),
    };
  }

  /**
   * Authenticate user with email and password.
   * Rejects login if account is not yet verified.
   */
  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmailWithPassword(dto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isMatch = await comparePassword(dto.password, user.password);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isVerified) {
      throw new UnauthorizedException(
        'Tài khoản chưa được kích hoạt. Vui lòng xác thực tài khoản qua email trước khi đăng nhập.',
      );
    }

    const token = await this.signToken(user.id, user.email, user.role);
    return {
      message: 'Login successful',
      accessToken: token.accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        isVerified: user.isVerified,
        createdAt: user.createdAt,
      },
    };
  }

  /**
   * Request password reset token via email
   */
  async forgotPassword(dto: ForgotPasswordDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.usersService.findByEmailWithAuthDetails(normalizedEmail);

    let resetToken: string | undefined;

    if (user) {
      resetToken = Math.floor(100000 + Math.random() * 900000).toString();
      user.resetPasswordToken = resetToken;
      user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
      await this.usersService.save(user);

      await this.mailService.sendPasswordResetEmail(user.email, resetToken);
    }

    return {
      message:
        'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi đến hòm thư của bạn.',
      ...(this.isDev && resetToken ? { resetToken } : {}),
    };
  }

  /**
   * Reset user password using token
   */
  async resetPassword(dto: ResetPasswordDto) {
    if (dto.confirmPassword && dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Mật khẩu mới và mật khẩu xác nhận không trùng khớp');
    }

    let user;

    if (dto.email) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      user = await this.usersService.findByEmailWithAuthDetails(normalizedEmail);
      if (!user || user.resetPasswordToken !== dto.token) {
        throw new BadRequestException('Mã đặt lại mật khẩu không hợp lệ hoặc email không khớp');
      }
    } else {
      user = await this.usersService.findByResetPasswordToken(dto.token);
      if (!user) {
        throw new BadRequestException('Mã đặt lại mật khẩu không hợp lệ');
      }
    }

    if (!user.resetPasswordExpires || user.resetPasswordExpires < new Date()) {
      throw new BadRequestException('Mã đặt lại mật khẩu đã hết hạn. Vui lòng yêu cầu mã mới.');
    }

    user.password = await hashPassword(dto.newPassword);
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    user.isVerified = true; // Email ownership proved
    await this.usersService.save(user);

    return {
      message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
    };
  }

  /**
   * Change password for authenticated user
   */
  async changePassword(userId: number, dto: ChangePasswordDto) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Mật khẩu mới và mật khẩu xác nhận không trùng khớp');
    }

    const user = await this.usersService.findById(userId);
    const userWithPassword = await this.usersService.findByEmailWithPassword(user.email);

    if (!userWithPassword) {
      throw new NotFoundException('Không tìm thấy tài khoản người dùng');
    }

    const isMatch = await comparePassword(dto.currentPassword, userWithPassword.password);
    if (!isMatch) {
      throw new UnauthorizedException('Mật khẩu hiện tại không chính xác');
    }

    userWithPassword.password = await hashPassword(dto.newPassword);
    await this.usersService.save(userWithPassword);

    return {
      message: 'Đổi mật khẩu thành công.',
    };
  }

  async getProfile(userId: number) {
    return this.usersService.findById(userId);
  }

  /**
   * Validate or create user from Google OAuth profile
   */
  async validateGoogleUser(profile: {
    googleId: string;
    email: string;
    fullName?: string;
    avatarUrl?: string;
  }): Promise<User> {
    return this.usersService.findOrCreateGoogleUser(profile);
  }

  /**
   * Complete Google OAuth login and issue JWT
   */
  async googleLogin(user: User) {
    const token = await this.signToken(user.id, user.email, user.role);
    return {
      message: 'Google login successful',
      accessToken: token.accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        avatarUrl: user.avatarUrl,
        isVerified: user.isVerified,
      },
    };
  }

  /**
   * Google login via frontend credential / ID Token payload
   */
  async googleCredentialLogin(dto: GoogleLoginDto) {
    const googleId = dto.googleId || `g_${Date.now()}`;
    const user = await this.usersService.findOrCreateGoogleUser({
      googleId,
      email: dto.email,
      fullName: dto.fullName,
      avatarUrl: dto.avatarUrl,
    });

    const token = await this.signToken(user.id, user.email, user.role);
    return {
      message: 'Google login successful',
      accessToken: token.accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        avatarUrl: user.avatarUrl,
        isVerified: user.isVerified,
      },
    };
  }

  private async signToken(userId: number, email: string, role: Role) {
    const payload = { sub: userId, email, role };
    const accessToken = await this.jwtService.signAsync(payload);
    return { accessToken };
  }
}
