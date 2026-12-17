import { Body, Controller, Delete, Get, Param, Patch, Req } from '@nestjs/common';
import { UsersService } from './users.service.js';
import {
  updateprofileSchema,
  userIdSchema,
  type UpdateProfile,
} from './users.schemas.js';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('/me')
  getMe(@Session() session: UserSession) {
    return {
      user: session.user
    }
  }

  @Patch('/me/:id')
  updateOne(
    @Session() session: UserSession,
    @Body({ schema: updateprofileSchema }) body: UpdateProfile,
  ) {
    return this.usersService.updateOne(session.user.id, body);
  }

  @Delete('/me/:id')
  deleteOne(@Session() session: UserSession) {
    return this.usersService.deleteOne(session.user.id);
  }
}
