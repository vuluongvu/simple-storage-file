import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service.js';

describe('MailService', () => {
  let service: MailService;
  let mockConfigService: any;

  beforeEach(async () => {
    mockConfigService = {
      get: vi.fn().mockImplementation((key: string, defaultValue?: any) => {
        if (key === 'SMTP_HOST') return undefined; // console mode
        return defaultValue;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailService,
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    service = module.get<MailService>(MailService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('sendVerificationEmail should return true', async () => {
    const result = await service.sendVerificationEmail('test@example.com', '123456');
    expect(result).toBe(true);
  });

  it('sendPreRegistrationOtp should return true', async () => {
    const result = await service.sendPreRegistrationOtp('test@example.com', '123456');
    expect(result).toBe(true);
  });

  it('sendPasswordResetEmail should return true', async () => {
    const result = await service.sendPasswordResetEmail('test@example.com', '654321');
    expect(result).toBe(true);
  });
});
