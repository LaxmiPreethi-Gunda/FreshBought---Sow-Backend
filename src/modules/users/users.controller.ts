import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { UsersService } from './users.service.js';
import {
  createUserSchema,
  updateprofileSchema,
  userIdSchema,
  type CreateUser,
  type UpdateProfile
} from './users.schemas.js';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('/me/:id')
  findOne(@Param('id', { schema: userIdSchema }) userId: string) {
    return this.usersService.findOne(userId);
  }

  @Patch('/me/:id')
  updateOne(
    @Param('id', {schema: userIdSchema}) userId: string,
    @Body({schema: updateprofileSchema}) body: UpdateProfile
  )
  {
    return this.usersService.updateOne(userId,body);
  }

  @Delete('/me/:id')
  deleteOne(@Param('id', {schema: userIdSchema}) userId: string) {
    //find one and delete
  }

}
