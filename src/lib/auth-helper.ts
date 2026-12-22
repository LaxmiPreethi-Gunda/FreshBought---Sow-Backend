import { QueryConfigValues, QueryResult, QueryResultRow } from 'pg';

export const UsersFeilds = {
  id: 'id',
  name: 'full_name',
  emailVerified: 'email_verified',
  image: 'avatar_url',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
};

export const SessionFeilds = {
  userId: 'user_id',
  expiresAt: 'expires_at',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  ipAddress: 'ip_address',
  userAgent: 'user_agent',
};

export const AccountFeilds = {
  accountId: 'account_id',
  providerId: 'provider_id',
  userId: 'user_id',
  accessToken: 'access_token',
  refreshToken: 'refresh_token',
  accessTokenExpiresAt: 'access_token_expires_at',
  refreshTokenExpiresAt: 'refresh_token_expires_at',
  idToken: 'id_token',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
};

export const VerificationFeilds = {
  expiresAt: 'expires_at',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
};

export const E164_PHONE_NUMBER_PATTERN = /^\+[1-9]\d{6,14}$/;

export function isValidPhoneNumber(phoneNumber: string): boolean {
  return E164_PHONE_NUMBER_PATTERN.test(phoneNumber);
}

export async function AddRoles(user: User, query: Query) {
  await query(
    `
          INSERT INTO user_roles (user_id, role_id)
          SELECT $1, role_id
          FROM roles
          WHERE role_name = 'customer'
          ON CONFLICT (user_id, role_id) DO NOTHING
          `,
    [user.id],
  );
}

export async function MarkEmailVerified(userId: string, query: Query) {
  await query(
    `
          UPDATE users
          SET email_verified_at = COALESCE(email_verified_at, CURRENT_TIMESTAMP)
          WHERE id = $1
          `,
    [userId],
  );
}

export async function MarkPhoneVerified(userId: string, query: Query) {
  await query(
    `
          UPDATE users
          SET phone_verified_at = CURRENT_TIMESTAMP
          WHERE id = $1
          `,
    [userId],
  );
}

export interface User {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  email: string;
  emailVerified: boolean;
  name: string;
  image?: string | null | undefined;
}

export type Query<T extends QueryResultRow = QueryResultRow> = (
  test: string,
  values?: QueryConfigValues<unknown[]>,
) => Promise<QueryResult<T>>;
