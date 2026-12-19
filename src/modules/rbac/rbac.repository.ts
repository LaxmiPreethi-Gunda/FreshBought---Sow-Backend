import { QueryResultRow } from "pg";
import { DatabaseService } from "../../database/database.service.js";
import { Injectable } from "@nestjs/common";

export interface UserRole extends QueryResultRow{
    role_id: string,
    role_name: string
}
export interface Role {
    role_id: string,
    role_name: string
}
function mapRole(user:Role): UserRole {
    return {
        role_id: user.role_id,
        role_name: user.role_name
    }
}
@Injectable()
export class RbacRepository {
    constructor (private readonly db:DatabaseService){}

async getUserRoles(userId: string) {

  const result = await this.db.query(
    `SELECT r.role_id, r.role_name
     FROM user_roles ur
     JOIN roles r ON ur.role_id = r.role_id
     WHERE ur.user_id = $1`,
    [userId],
  );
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
}

  async getUserPermissions(userId: string) {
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
  } 
}