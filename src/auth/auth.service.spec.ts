import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { UsersService } from '../users/users.service.js';
import { MailService } from '../mail/mail.service.js';
import * as hashUtil from '../common/utils/hash.util.js';
import { Role } from '../common/enums/role.enum.js';

describe('AuthService', () => {
  let service: AuthService;
  let mockUsersService: any;
  let mockJwtService: any;
  let mockMailService: any;
  let mockConfigService: any;

  beforeEach(async () => {
    mockUsersService = {
      create: vi.fn(),
      findByEmail: vi.fn(),
      findByEmailWithPassword: vi.fn(),
      findByEmailWithAuthDetails: vi.fn(),
      findByVerificationToken: vi.fn(),
      findByResetPasswordToken: vi.fn(),
      findById: vi.fn(),
      findOrCreateGoogleUser: vi.fn(),
      save: vi.fn().mockImplementation((user) => Promise.resolve(user)),
    };

    mockJwtService = {
      signAsync: vi.fn().mockResolvedValue('jwt_token_sample'),
    };

    mockMailService = {
      sendVerificationEmail: vi.fn().mockResolvedValue(true),
      sendPreRegistrationOtp: vi.fn().mockResolvedValue(true),
      sendPasswordResetEmail: vi.fn().mockResolvedValue(true),
    };

    mockConfigService = {
      get: vi.fn().mockImplementation((key: string, defaultValue?: any) => {
        if (key === 'NODE_ENV') return 'development';
        return defaultValue;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
        {
          provide: JwtService,
          useValue: mockJwtService,
        },
        {
          provide: MailService,
          useValue: mockMailService,
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register', () => {
    it('should register an unverified user and send verification email', async () => {
      mockUsersService.create.mockResolvedValueOnce({
        id: 1,
        email: 'test@example.com',
        fullName: 'Test User',
        role: Role.USER,
        isVerified: false,
        createdAt: new Date(),
      });

      const result = await service.register({
        email: 'test@example.com',
        password: 'password123',
        fullName: 'Test User',
      });

      expect(result).toHaveProperty('isVerified', false);
      expect(result.email).toBe('test@example.com');
      expect(mockMailService.sendVerificationEmail).toHaveBeenCalled();
      expect(result).not.toHaveProperty('accessToken');
    });

    it('should register a verified user when valid pre-registration code is provided', async () => {
      // 1. Send pre-registration code first
      mockUsersService.findByEmail.mockResolvedValueOnce(null);
      const sendRes = await service.sendVerificationCode({ email: 'test@example.com' });
      const code = sendRes.verificationCode;

      mockUsersService.create.mockResolvedValueOnce({
        id: 1,
        email: 'test@example.com',
        fullName: 'Test User',
        role: Role.USER,
        isVerified: true,
        createdAt: new Date(),
      });

      // 2. Register with that verification code
      const result = await service.register({
        email: 'test@example.com',
        password: 'password123',
        fullName: 'Test User',
        verificationCode: code,
      });

      expect(result).toHaveProperty('accessToken', 'jwt_token_sample');
      expect(result.user.isVerified).toBe(true);
    });

    it('should throw BadRequestException if pre-registration code is invalid', async () => {
      await expect(
        service.register({
          email: 'test@example.com',
          password: 'password123',
          verificationCode: '000000',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('verifyAccount', () => {
    it('should verify account with valid code', async () => {
      const mockUser = {
        id: 1,
        email: 'test@example.com',
        role: Role.USER,
        isVerified: false,
        verificationToken: '123456',
        verificationTokenExpires: new Date(Date.now() + 60000),
      };

      mockUsersService.findByEmailWithAuthDetails.mockResolvedValueOnce(mockUser);

      const result = await service.verifyAccount({
        email: 'test@example.com',
        code: '123456',
      });

      expect(result.isVerified).toBe(true);
      expect(result).toHaveProperty('accessToken', 'jwt_token_sample');
      expect(mockUser.isVerified).toBe(true);
      expect(mockUsersService.save).toHaveBeenCalled();
    });

    it('should throw BadRequestException if code is invalid', async () => {
      mockUsersService.findByEmailWithAuthDetails.mockResolvedValueOnce({
        id: 1,
        email: 'test@example.com',
        verificationToken: '123456',
        verificationTokenExpires: new Date(Date.now() + 60000),
      });

      await expect(
        service.verifyAccount({ email: 'test@example.com', code: '999999' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if code is expired', async () => {
      mockUsersService.findByEmailWithAuthDetails.mockResolvedValueOnce({
        id: 1,
        email: 'test@example.com',
        verificationToken: '123456',
        verificationTokenExpires: new Date(Date.now() - 60000), // Expired
      });

      await expect(
        service.verifyAccount({ email: 'test@example.com', code: '123456' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('resendVerification', () => {
    it('should throw NotFoundException if user not found', async () => {
      mockUsersService.findByEmailWithAuthDetails.mockResolvedValueOnce(null);
      await expect(service.resendVerification({ email: 'unknown@example.com' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should resend code if user is unverified', async () => {
      const mockUser = {
        id: 1,
        email: 'test@example.com',
        isVerified: false,
      };
      mockUsersService.findByEmailWithAuthDetails.mockResolvedValueOnce(mockUser);

      const result = await service.resendVerification({ email: 'test@example.com' });
      expect(result).toHaveProperty('verificationCode');
      expect(mockMailService.sendVerificationEmail).toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('should throw UnauthorizedException if user not found', async () => {
      mockUsersService.findByEmailWithPassword.mockResolvedValueOnce(null);

      await expect(
        service.login({ email: 'unknown@example.com', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if password does not match', async () => {
      mockUsersService.findByEmailWithPassword.mockResolvedValueOnce({
        id: 1,
        email: 'test@example.com',
        password: 'hashed_password',
        isVerified: true,
      });
      vi.spyOn(hashUtil, 'comparePassword').mockResolvedValueOnce(false);

      await expect(
        service.login({ email: 'test@example.com', password: 'wrong_password' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if user account is not verified', async () => {
      mockUsersService.findByEmailWithPassword.mockResolvedValueOnce({
        id: 1,
        email: 'test@example.com',
        password: 'hashed_password',
        isVerified: false,
      });
      vi.spyOn(hashUtil, 'comparePassword').mockResolvedValueOnce(true);

      await expect(
        service.login({ email: 'test@example.com', password: 'correct_password' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should return access token on successful login for verified user', async () => {
      mockUsersService.findByEmailWithPassword.mockResolvedValueOnce({
        id: 1,
        email: 'test@example.com',
        password: 'hashed_password',
        role: Role.USER,
        isVerified: true,
        createdAt: new Date(),
      });
      vi.spyOn(hashUtil, 'comparePassword').mockResolvedValueOnce(true);

      const result = await service.login({
        email: 'test@example.com',
        password: 'correct_password',
      });

      expect(result).toHaveProperty('accessToken', 'jwt_token_sample');
      expect(result.user.email).toBe('test@example.com');
      expect(result.user.isVerified).toBe(true);
    });
  });

  describe('forgotPassword and resetPassword', () => {
    it('forgotPassword should generate token and send email if user exists', async () => {
      const mockUser = {
        id: 1,
        email: 'test@example.com',
      };
      mockUsersService.findByEmailWithAuthDetails.mockResolvedValueOnce(mockUser);

      const result = await service.forgotPassword({ email: 'test@example.com' });
      expect(result).toHaveProperty('resetToken');
      expect(mockMailService.sendPasswordResetEmail).toHaveBeenCalled();
      expect(mockUsersService.save).toHaveBeenCalled();
    });

    it('resetPassword should update password and reset tokens', async () => {
      const mockUser = {
        id: 1,
        email: 'test@example.com',
        password: 'old_hashed_password',
        resetPasswordToken: '654321',
        resetPasswordExpires: new Date(Date.now() + 60000),
        isVerified: false,
      };
      mockUsersService.findByResetPasswordToken.mockResolvedValueOnce(mockUser);

      const result = await service.resetPassword({
        token: '654321',
        newPassword: 'BrandNewPassword123!',
        confirmPassword: 'BrandNewPassword123!',
      });

      expect(result.message).toContain('thành công');
      expect(mockUser.resetPasswordToken).toBeNull();
      expect(mockUser.isVerified).toBe(true);
      expect(mockUsersService.save).toHaveBeenCalled();
    });

    it('resetPassword should throw BadRequestException if passwords do not match', async () => {
      await expect(
        service.resetPassword({
          token: '654321',
          newPassword: 'BrandNewPassword123!',
          confirmPassword: 'DifferentPassword!',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('resetPassword should throw BadRequestException if token is expired', async () => {
      mockUsersService.findByResetPasswordToken.mockResolvedValueOnce({
        id: 1,
        resetPasswordToken: '654321',
        resetPasswordExpires: new Date(Date.now() - 60000), // Expired
      });

      await expect(
        service.resetPassword({
          token: '654321',
          newPassword: 'BrandNewPassword123!',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('Google OAuth', () => {
    it('validateGoogleUser should call usersService.findOrCreateGoogleUser', async () => {
      const mockProfile = {
        googleId: 'g_123',
        email: 'google@example.com',
        fullName: 'Google User',
        avatarUrl: 'https://example.com/photo.jpg',
      };
      mockUsersService.findOrCreateGoogleUser.mockResolvedValueOnce({
        id: 1,
        ...mockProfile,
        role: Role.USER,
        isVerified: true,
      });

      const user = await service.validateGoogleUser(mockProfile);
      expect(user).toBeDefined();
      expect(mockUsersService.findOrCreateGoogleUser).toHaveBeenCalledWith(mockProfile);
    });

    it('googleLogin should sign token and return user details', async () => {
      const mockUser = {
        id: 1,
        email: 'google@example.com',
        role: Role.USER,
        fullName: 'Google User',
        isVerified: true,
      } as any;

      const result = await service.googleLogin(mockUser);
      expect(result).toHaveProperty('accessToken', 'jwt_token_sample');
      expect(result.user.email).toBe('google@example.com');
    });

    it('googleCredentialLogin should find or create user and return accessToken', async () => {
      mockUsersService.findOrCreateGoogleUser.mockResolvedValueOnce({
        id: 1,
        email: 'google@example.com',
        role: Role.USER,
        isVerified: true,
      });

      const result = await service.googleCredentialLogin({
        email: 'google@example.com',
        googleId: 'g_999',
        fullName: 'Google User',
      });

      expect(result).toHaveProperty('accessToken', 'jwt_token_sample');
      expect(result.user.email).toBe('google@example.com');
    });
  });
});
