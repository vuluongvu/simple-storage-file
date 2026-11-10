import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { User } from './entities/user.entity.js';

describe('UsersService', () => {
  let service: UsersService;
  let mockRepository: any;

  beforeEach(async () => {
    mockRepository = {
      findOne: vi.fn(),
      find: vi.fn(),
      create: vi.fn().mockImplementation((dto) => dto),
      save: vi.fn().mockImplementation((user) => Promise.resolve({ id: 1, ...user })),
      createQueryBuilder: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should throw ConflictException if email exists', async () => {
      mockRepository.findOne.mockResolvedValueOnce({ id: 1, email: 'test@example.com' });

      await expect(
        service.create({ email: 'test@example.com', password: 'password123' }),
      ).rejects.toThrow(ConflictException);
    });

    it('should create and hash password for a new user', async () => {
      mockRepository.findOne.mockResolvedValueOnce(null);

      const result = await service.create({
        email: 'test@example.com',
        password: 'password123',
        fullName: 'Test User',
      });

      expect(result).toBeDefined();
      expect(result.email).toBe('test@example.com');
      expect(mockRepository.save).toHaveBeenCalled();
    });
  });

  describe('findById', () => {
    it('should return user if found', async () => {
      mockRepository.findOne.mockResolvedValueOnce({ id: 1, email: 'test@example.com' });

      const result = await service.findById(1);
      expect(result.id).toBe(1);
    });

    it('should throw NotFoundException if not found', async () => {
      mockRepository.findOne.mockResolvedValueOnce(null);

      await expect(service.findById(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('searchByEmail', () => {
    it('should return list of matching users', async () => {
      mockRepository.find.mockResolvedValueOnce([
        { id: 1, email: 'alice@example.com', fullName: 'Alice' },
      ]);

      const results = await service.searchByEmail('alice');
      expect(results).toHaveLength(1);
      expect(results[0].email).toBe('alice@example.com');
    });
  });

  describe('auth lookup helpers', () => {
    it('findByEmailWithAuthDetails should call query builder', async () => {
      const mockQb: any = {
        addSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue({ id: 1, email: 'test@example.com' }),
      };
      mockRepository.createQueryBuilder.mockReturnValue(mockQb);

      const user = await service.findByEmailWithAuthDetails('test@example.com');
      expect(user).toBeDefined();
      expect(mockQb.where).toHaveBeenCalled();
    });

    it('findByVerificationToken should call query builder', async () => {
      const mockQb: any = {
        addSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue({ id: 1, verificationToken: '123456' }),
      };
      mockRepository.createQueryBuilder.mockReturnValue(mockQb);

      const user = await service.findByVerificationToken('123456');
      expect(user).toBeDefined();
      expect(mockQb.where).toHaveBeenCalledWith('user.verificationToken = :token', { token: '123456' });
    });

    it('findByResetPasswordToken should call query builder', async () => {
      const mockQb: any = {
        addSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue({ id: 1, resetPasswordToken: '654321' }),
      };
      mockRepository.createQueryBuilder.mockReturnValue(mockQb);

      const user = await service.findByResetPasswordToken('654321');
      expect(user).toBeDefined();
      expect(mockQb.where).toHaveBeenCalledWith('user.resetPasswordToken = :token', { token: '654321' });
    });

    it('save should call userRepository.save', async () => {
      const userToSave = { id: 1, email: 'test@example.com' } as User;
      await service.save(userToSave);
      expect(mockRepository.save).toHaveBeenCalledWith(userToSave);
    });

    it('findByGoogleId should call findOne', async () => {
      mockRepository.findOne.mockResolvedValueOnce({ id: 1, googleId: 'g_123' });
      const user = await service.findByGoogleId('g_123');
      expect(user).toBeDefined();
      expect(mockRepository.findOne).toHaveBeenCalledWith({ where: { googleId: 'g_123' } });
    });

    it('findOrCreateGoogleUser should create user if not found', async () => {
      mockRepository.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
      const user = await service.findOrCreateGoogleUser({
        googleId: 'g_123',
        email: 'newgoogle@example.com',
        fullName: 'Google User',
      });
      expect(user).toBeDefined();
      expect(mockRepository.save).toHaveBeenCalled();
    });
  });
});
