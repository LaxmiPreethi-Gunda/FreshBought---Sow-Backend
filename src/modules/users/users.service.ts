import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { UsersRepository } from './users.repository.js';
import type { CreateUser, UpdateProfile } from './users.schemas.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async findOne(userId: string) {
    const user = await this.usersRepository.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async create(body: CreateUser) {
    const passwordHash = await this.passwordHasher.hash(body.password);
    try {
      return await this.usersRepository.create({
        email: body.email,
        fullName: body.full_name,
        passwordHash,
        avatarUrl: body.avatar_url,
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw new ConflictException('A user with this email already exists');
      }
      throw error;
    }
  }

  async updateOne(userId: string, body: UpdateProfile) {
    return this.usersRepository.updateById(userId, body);
  }

  deleteOne(userId: string) {
    return this.usersRepository.deleteById(userId);
  }
}
