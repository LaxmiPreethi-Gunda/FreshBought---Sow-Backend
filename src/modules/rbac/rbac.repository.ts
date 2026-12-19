import { DatabaseService } from '../../database/database.service.js';
import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Roles, EmailSchema } from './types/controller.types.js';

@Injectable()
export class RbacRepository {
  constructor(private readonly db: DatabaseService) {}

  async getUserRoles(email: EmailSchema) {
    try {
      const result = await this.db.withTransaction(async (client) => {
        const userId = await client.query(
          `SELECT u.id
    FROM users u
    WHERE u.email = $1`,
          [email],
        );
        const result = await client.query(
          `SELECT r.role_id, r.role_name
     FROM user_roles ur
     JOIN roles r ON ur.role_id = r.role_id
     WHERE ur.user_id = $1`,
          [userId],
        );
        return result;
      });

      const permissions: Record<string, string[]> = {};

      for (const row of result.rows) {
        const rolePermissions = row.permissions as Record<string, string[]>;

        for (const resource in rolePermissions) {
          permissions[resource] = [
            ...new Set([
              ...(permissions[resource] ?? []),
              ...rolePermissions[resource],
            ]),
          ];
        }
      }
      return permissions;
    } catch (error) {
      throw new InternalServerErrorException('Something went wrong');
    }
  }

  async getUserPermissions(userId: string) {
    try {
      const result = await this.db.query(
        `
      SELECT r.role_name, r.permissions
      FROM roles r
      INNER JOIN user_roles ur
        ON ur.role_id = r.role_id
      WHERE ur.user_id = $1
      `,
        [userId],
      );

      return result.rows;
    } catch (error) {
      throw new InternalServerErrorException('Something went wrong');
    }
  }

  async assignRoles(body: Roles) {
    try {
      const result = await this.db.query(
        `INSERT INTO user_roles (user_id, role_id)
    SELECT $1, role_id
    FROM roles
    WHERE role_name = $2
    ON CONFLICT (user_id, role_id) DO NOTHING
    RETURNING user_id, role_id`,
        [body.id, body.role],
      );

      if (result.rowCount === 0) {
        const check = await this.db.pool.query(
          `SELECT role_id FROM roles WHERE role_name = $1`,
          [body.role],
        );

        if (check.rowCount === 0) {
          throw new NotFoundException('Role not found');
        }

        return { message: 'Role already assigned' };
      }

      return { sucess: 'Role assigned sucessfully' };
    } catch (error) {
      throw new InternalServerErrorException('Something went wrong');
    }
  }

  async removeRole(body: Roles) {
    try {
      const result = await this.db.query(
        `DELETE FROM user_roles
     WHERE user_id = $1
     AND role_id = (SELECT role_id FROM roles WHERE role_name = $2);`,
        [body.id, body.role],
      );
      if (result.rowCount === 0) {
        const check = await this.db.pool.query(
          `SELECT role_id FROM roles WHERE role_name = $1`,
          [body.role],
        );

        if (check.rowCount === 0) {
          throw new NotFoundException('Role not found');
        }

        return { message: 'Role already deleted' };
      }
      return { message: 'Role deleted sucessfully' };
    } catch (error) {
      throw new InternalServerErrorException('Something went wrong');
    }
  }
}
