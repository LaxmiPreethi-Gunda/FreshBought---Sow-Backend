import { Controller, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import { ReservationsService } from './reservations.service.js';

@ApiTags('Reservations')
@UseGuards(RbacGuard)
@RequirePermissions('inventory:update')
@Controller('admin/reservations')
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  /** Manually trigger reservation expiry (also runs automatically every minute). */
  @Post('expire')
  async expire() {
    return { expired: await this.reservations.expireStale() };
  }
}
