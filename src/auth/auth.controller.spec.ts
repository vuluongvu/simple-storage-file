import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

describe('AuthController', () => {
  let controller: AuthController;
  let service: AuthService;

  beforeEach(async () => {
    const mockAuthService = {
      register: vi.fn().mockResolvedValue({
        message: 'Registration successful',
        isVerified: false,
        user: { id: 1, email: 'test@example.com' },
      }),
      login: vi.fn().mockResolvedValue({
        accessToken: 'token123',
        user: { id: 1, email: 'test@example.com' },
      }),
      sendVerificationCode: vi.fn().mockResolvedValue({
        message: 'Code sent',
        email: 'test@example.com',
      }),
      verifyAccount: vi.fn().mockResolvedValue({
        message: 'Account verified',
        isVerified: true,
        accessToken: 'token123',
      }),
      resendVerification: vi.fn().mockResolvedValue({
        message: 'Verification code resent',
      }),
      forgotPassword: vi.fn().mockResolvedValue({
        message: 'Password reset code sent',
      }),
      resetPassword: vi.fn().mockResolvedValue({
        message: 'Password reset successfully',
      }),
      changePassword: vi.fn().mockResolvedValue({
        message: 'Password changed successfully',
      }),
      getProfile: vi.fn().mockResolvedValue({ id: 1, email: 'test@example.com' }),
      googleLogin: vi.fn().mockResolvedValue({
        accessToken: 'google_token123',
        user: { id: 1, email: 'google@example.com' },
      }),
      googleCredentialLogin: vi.fn().mockResolvedValue({
        accessToken: 'google_token123',
        user: { id: 1, email: 'google@example.com' },
      }),
    };

    const mockConfigService = {
      get: vi.fn().mockImplementation((key: string) => {
        if (key === 'FRONTEND_URL') return 'http://localhost:4200';
        return undefined;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('sendVerificationCode should call authService.sendVerificationCode', async () => {
    const dto = { email: 'test@example.com' };
    const result = await controller.sendVerificationCode(dto);
    expect(result).toHaveProperty('message', 'Code sent');
    expect(service.sendVerificationCode).toHaveBeenCalledWith(dto);
  });

  it('register should call authService.register', async () => {
    const dto = { email: 'test@example.com', password: 'password123' };
    const result = await controller.register(dto);
    expect(result).toHaveProperty('isVerified', false);
    expect(service.register).toHaveBeenCalledWith(dto);
  });

  it('verifyAccount should call authService.verifyAccount', async () => {
    const dto = { email: 'test@example.com', code: '123456' };
    const result = await controller.verifyAccount(dto);
    expect(result).toHaveProperty('isVerified', true);
    expect(service.verifyAccount).toHaveBeenCalledWith(dto);
  });

  it('verifyEmail should call authService.verifyAccount', async () => {
    const dto = { email: 'test@example.com', code: '123456' };
    const result = await controller.verifyEmail(dto);
    expect(result).toHaveProperty('isVerified', true);
    expect(service.verifyAccount).toHaveBeenCalledWith(dto);
  });

  it('resendVerification should call authService.resendVerification', async () => {
    const dto = { email: 'test@example.com' };
    const result = await controller.resendVerification(dto);
    expect(result).toHaveProperty('message', 'Verification code resent');
    expect(service.resendVerification).toHaveBeenCalledWith(dto);
  });

  it('login should call authService.login', async () => {
    const dto = { email: 'test@example.com', password: 'password123' };
    const result = await controller.login(dto);
    expect(result).toHaveProperty('accessToken', 'token123');
    expect(service.login).toHaveBeenCalledWith(dto);
  });

  it('forgotPassword should call authService.forgotPassword', async () => {
    const dto = { email: 'test@example.com' };
    const result = await controller.forgotPassword(dto);
    expect(result).toHaveProperty('message', 'Password reset code sent');
    expect(service.forgotPassword).toHaveBeenCalledWith(dto);
  });

  it('resetPassword should call authService.resetPassword', async () => {
    const dto = { token: '123456', newPassword: 'NewPassword123!' };
    const result = await controller.resetPassword(dto);
    expect(result).toHaveProperty('message', 'Password reset successfully');
    expect(service.resetPassword).toHaveBeenCalledWith(dto);
  });

  it('changePassword should call authService.changePassword', async () => {
    const user = { userId: 1, email: 'test@example.com', role: 'USER' };
    const dto = { currentPassword: 'OldPassword123!', newPassword: 'NewPassword123!', confirmPassword: 'NewPassword123!' };
    const result = await controller.changePassword(user, dto);
    expect(result).toHaveProperty('message', 'Password changed successfully');
    expect(service.changePassword).toHaveBeenCalledWith(1, dto);
  });

  it('googleAuthCallback should redirect with accessToken', async () => {
    const mockReq = { user: { id: 1, email: 'google@example.com', role: 'USER' } };
    const mockRes: any = {
      redirect: vi.fn(),
    };

    await controller.googleAuthCallback(mockReq, mockRes);
    expect(service.googleLogin).toHaveBeenCalledWith(mockReq.user);
    expect(mockRes.redirect).toHaveBeenCalled();
  });

  it('loginWithGoogleCredential should call authService.googleCredentialLogin', async () => {
    const dto = { email: 'google@example.com', googleId: '123456789' };
    const result = await controller.loginWithGoogleCredential(dto);
    expect(result).toHaveProperty('accessToken', 'google_token123');
    expect(service.googleCredentialLogin).toHaveBeenCalledWith(dto);
  });

  it('getProfile should return current user profile', async () => {
    const user = { userId: 1, email: 'test@example.com', role: 'USER' };
    const result = await controller.getProfile(user);
    expect(result).toEqual({ id: 1, email: 'test@example.com' });
    expect(service.getProfile).toHaveBeenCalledWith(1);
  });
});
