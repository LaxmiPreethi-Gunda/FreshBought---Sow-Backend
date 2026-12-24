import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { UsersService } from './users.service.js';
import { updateprofileSchema, type UpdateProfile } from './users.schemas.js';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RbacService } from '../rbac/rbac.service.js';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly rbacService: RbacService,
  ) {}

  @Get('/me')
  getMe(@Session() session: UserSession) {
    return {
      user: session.user,
    };
  }

  @Get('/me/access')
  getMyAccess(@Session() session: UserSession) {
    return this.rbacService.getUserPermissions(session.user.id);
  }

  @Patch('/me')
  updateOne(
    @Session() session: UserSession,
    @Body({ schema: updateprofileSchema }) body: UpdateProfile,
  ) {
    return this.usersService.updateOne(session.user.id, body);
  }

  @Post('/me/avatar-upload-signature')
  createAvatarUploadSignature(@Session() session: UserSession) {
    void session;
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Profile image uploads are not configured yet. Set the Cloudinary cloud name, API key, and API secret on the backend.',
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'freshbought/profiles';
    const signature = createHash('sha1')
      .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
      .digest('hex');
    return { cloudName, apiKey, timestamp, folder, signature };
  }

  @Post('/me/support-upload-signature')
  createSupportUploadSignature(@Session() session: UserSession) {
    void session;
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Support image uploads are not configured yet. Set the Cloudinary cloud name, API key, and API secret on the backend.',
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'freshbought/support';
    const signature = createHash('sha1')
      .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
      .digest('hex');
    return { cloudName, apiKey, timestamp, folder, signature };
  }

  @Delete('/me')
  deleteOne(@Session() session: UserSession) {
    return this.usersService.deleteOne(session.user.id);
  }
}
