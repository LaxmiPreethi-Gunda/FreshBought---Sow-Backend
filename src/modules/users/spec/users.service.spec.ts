import { ConflictException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { UsersRepository } from '../users.repository.js';
import { UsersService } from '../users.service.js';

describe('UsersService', () => {
  let service: UsersService;
  const usersRepository = {
    findAll: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
  };
  const passwordHasher = {
    hash: vi.fn().mockResolvedValue('stored-hash'),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: UsersRepository, useValue: usersRepository },
        { provide: PasswordHasher, useValue: passwordHasher },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('hashes the password before creating a user', async () => {
    const user = {
      id: '690ef8d8-9946-4f82-a89d-d40d19c3a231',
      fullName: 'Sample User',
      email: 'user@example.com',
      phone: null,
      status: 'active',
      mfaEnabled: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    usersRepository.create.mockResolvedValue(user);

    await expect(
      service.create({
        email: user.email,
        fullName: user.fullName,
        password: 'a-secure-password',
      }),
    ).resolves.toEqual(user);

    expect(passwordHasher.hash).toHaveBeenCalledWith('a-secure-password');
    expect(usersRepository.create).toHaveBeenCalledWith({
      email: user.email,
      fullName: user.fullName,
      passwordHash: 'stored-hash',
    });
  });

  it('maps PostgreSQL unique constraint violations to a conflict', async () => {
    usersRepository.create.mockRejectedValue({ code: '23505' });

    await expect(
      service.create({
        email: 'user@example.com',
        fullName: 'Sample User',
        password: 'a-secure-password',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
