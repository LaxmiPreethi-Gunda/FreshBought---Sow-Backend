import { Module } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { DatabaseModule } from '../../database/database.module.js';
import { UsersRepository } from './users.repository.js';

@Module({
  imports: [DatabaseModule],
  controllers: [UsersController],
  providers: [
    UsersService,
    UsersRepository,
    { provide: PasswordHasher, useFactory: () => new PasswordHasher() },
  ],
})
export class UsersModule {}
