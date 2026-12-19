import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';

import { Reflector } from '@nestjs/core';
import { RbacService } from './rbac.service.js';
import { PERMISSIONS_KEY } from './require-permissions.decorator.js';

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbacService: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions =
      this.reflector.getAllAndOverride<string[]>(
        PERMISSIONS_KEY,
        [context.getHandler(), context.getClass()],
      );

    // No permission requirement on this route.
    return this.checkPermissions(
      context,
      requiredPermissions ?? [],
    );
  }

  private async checkPermissions(
    context: ExecutionContext,
    requiredPermissions: string[],
  ): Promise<boolean> {
    if (requiredPermissions.length === 0) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<{ user?: { id: string } | null }>();

    // Set by the Better Auth global AuthGuard.
    const user = request.user;

    if (!user?.id) {
      throw new UnauthorizedException();
    }

    const roles = await this.rbacService.getUserPermissions(
      user.id,
    );

    const grantedPermissions = new Set<string>();

    for (const role of roles) {
      const permissions = role.permissions as Record<
        string,
        string[]
      >;

      for (const [resource, actions] of Object.entries(permissions ?? {})) {
        for (const action of actions) {
          grantedPermissions.add(`${resource}:${action}`);
        }
      }
    }

    const hasPermission = requiredPermissions.every(
      (permission) => grantedPermissions.has(permission),
    );

    if (!hasPermission) {
      throw new ForbiddenException(
        'You do not have permission to perform this action',
      );
    }

    return true;
  }
}