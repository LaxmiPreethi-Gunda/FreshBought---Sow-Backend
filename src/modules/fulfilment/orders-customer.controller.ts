import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import { SubstitutionAnswerDto } from './dto/fulfilment.dto.js';
import { SubstitutionService } from './substitution.service.js';

@ApiTags('Substitution')
@UseGuards(RbacGuard)
@RequirePermissions('orders:read')
@Controller('me/orders')
export class OrdersCustomerController {
  constructor(private readonly substitution: SubstitutionService) {}

  @Post(':orderId/items/:itemId/substitution')
  answer(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: SubstitutionAnswerDto,
    @Session() session: UserSession,
  ) {
    return this.substitution.respond(
      orderId,
      itemId,
      dto.approve,
      session.user.id,
    );
  }
}
