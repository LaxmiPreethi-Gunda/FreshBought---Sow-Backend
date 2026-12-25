import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import {
  AddCartItemDto,
  MergeCartDto,
  SetSubstitutionDto,
  UpdateCartItemDto,
} from './cart.dto.js';
import { CartService } from './cart.service.js';

const uuid = new ParseUUIDPipe();

@ApiTags('Cart')
@UseGuards(RbacGuard)
@RequirePermissions('cart:read')
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  get(@Session() session: UserSession) {
    return this.cart.getCart(session.user.id);
  }

  @Post('items')
  @RequirePermissions('cart:create')
  add(@Session() session: UserSession, @Body() d: AddCartItemDto) {
    return this.cart.addItem(session.user.id, d);
  }

  @Patch('items/:id')
  @RequirePermissions('cart:update')
  update(
    @Session() session: UserSession,
    @Param('id', uuid) id: string,
    @Body() d: UpdateCartItemDto,
  ) {
    return this.cart.updateItem(session.user.id, id, d);
  }

  @Delete('items/:id')
  @HttpCode(200)
  @RequirePermissions('cart:delete')
  remove(@Session() session: UserSession, @Param('id', uuid) id: string) {
    return this.cart.removeItem(session.user.id, id);
  }

  @Delete()
  @HttpCode(200)
  @RequirePermissions('cart:delete')
  clear(@Session() session: UserSession) {
    return this.cart.clear(session.user.id);
  }

  @Patch('substitution')
  @RequirePermissions('cart:update')
  substitution(@Session() session: UserSession, @Body() d: SetSubstitutionDto) {
    return this.cart.setSubstitutionForAll(
      session.user.id,
      d.substitutionPreference,
    );
  }

  @Post('merge')
  @HttpCode(200)
  @RequirePermissions('cart:create')
  merge(@Session() session: UserSession, @Body() d: MergeCartDto) {
    return this.cart.merge(session.user.id, d.items);
  }
}
