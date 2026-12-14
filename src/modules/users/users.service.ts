
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { UsersRepository } from './users.repository.js';

@Injectable()
export class UsersService {
    //userRepository contains all sql quries/ fn to perform db operations
  constructor(private readonly usersRepository: UsersRepository) {}

  //services like find add delete are seprate from req,res cycle 
//these are examples of how to use srvices
  findAll() {
    return this.usersRepository.findAll();
  }

  async findOne(id: number) {
    //call fn from user.repository.ts
    const user = await this.usersRepository.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async create(data: { email: string; name: string }) {
    try {
      return await this.usersRepository.create(data);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw new ConflictException('Email already exists');
      }
      throw error;
    }
  }
  test() {
    return "<h1>Hi there!</h1>"
  }
}