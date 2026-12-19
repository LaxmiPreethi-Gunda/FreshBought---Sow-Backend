import { betterAuth } from 'better-auth';
import { Pool, QueryResultRow } from 'pg';
import {
  AccountFeilds,
  AddRoles,
  Query,
  SessionFeilds,
  UsersFeilds,
  VerificationFeilds,
} from './auth-helper.js';

export const createAuth = (pool: Pool, query: Query) => {
  return betterAuth({
    appName: 'FreshBought',

    baseURL: process.env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    secret: process.env.BETTER_AUTH_SECRET,

    database: pool,

    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await AddRoles(user, query);
          },
        },
      },
    },

    user: {
      modelName: 'users',
      fields: UsersFeilds,
    },

    session: {
      modelName: 'session',
      fields: SessionFeilds,
    },

    account: {
      modelName: 'account',
      fields: AccountFeilds,
    },

    verification: {
      modelName: 'verification',
      fields: VerificationFeilds,
    },

    advanced: {
      database: {
        generateId: 'uuid',
        joins: true,
      },
    },

    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      requireEmailVerification: false,
    },

    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      },
    },

    trustedOrigins: [process.env.FRONTEND_URL!],
  });
};
