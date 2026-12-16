import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { UsersController } from '../users.controller.js';
import { UsersService } from '../users.service.js';

describe('UsersController', () => {
  let controller: UsersController;
  const usersService = {
    test: vi.fn(),
    findAll: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: usersService }],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('passes UUID user IDs to the service', async () => {
    const userId = '690ef8d8-9946-4f82-a89d-d40d19c3a231';

    await controller.findOne(userId);

    expect(usersService.findOne).toHaveBeenCalledWith(userId);
  });
});
