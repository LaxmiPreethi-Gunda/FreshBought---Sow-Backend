import { betterAuth } from 'better-auth';
import { emailOTP, phoneNumber } from 'better-auth/plugins';
import { Pool } from 'pg';
import {
  AccountFeilds,
  AddRoles,
  isValidPhoneNumber,
  MarkEmailVerified,
  MarkPhoneVerified,
  Query,
  SessionFeilds,
  UsersFeilds,
  VerificationFeilds,
} from './auth-helper.js';
import {
  buildOtpEmail,
  buildOtpSms,
  buildPasswordResetLinkEmail,
} from './auth-templates.js';
import { createEmailSender, type EmailSender } from './mailer.js';
import { createSmsSender, type SmsSender } from './sms.js';

const OTP_LENGTH = 6;
const EMAIL_OTP_EXPIRES_IN_SECONDS = 5 * 60;
const PHONE_OTP_EXPIRES_IN_SECONDS = 5 * 60;
const PASSWORD_RESET_TOKEN_EXPIRES_IN_SECONDS = 60 * 60;
const PHONE_OTP_ALLOWED_ATTEMPTS = 5;

export interface CreateAuthOptions {
  emailSender?: EmailSender;
  smsSender?: SmsSender;
  env?: NodeJS.ProcessEnv;
}

export const createAuth = (
  pool: Pool,
  query: Query,
  options: CreateAuthOptions = {},
) => {
  const env = options.env ?? process.env;
  const emailSender = options.emailSender ?? createEmailSender(env);
  const smsSender = options.smsSender ?? createSmsSender(env);
  const frontendUrl = (env.FRONTEND_URL ?? 'http://localhost:3000').replace(
    /\/+$/,
    '',
  );

  return betterAuth({
    appName: 'FreshBought',

    baseURL: env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,

    database: pool,

    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await AddRoles(user, query);
            if (user.emailVerified) {
              await MarkEmailVerified(user.id, query);
            }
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
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: PASSWORD_RESET_TOKEN_EXPIRES_IN_SECONDS,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        const url = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
        const content = buildPasswordResetLinkEmail({
          name: user.name,
          url,
          expiresInMinutes: PASSWORD_RESET_TOKEN_EXPIRES_IN_SECONDS / 60,
        });
        await emailSender.send({
          to: user.email,
          ...content,
        });
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      afterEmailVerification: async (user) => {
        await MarkEmailVerified(user.id, query);
      },
    },

    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID ?? '',
        clientSecret: env.GOOGLE_CLIENT_SECRET ?? '',
      },
    },

    plugins: [
      emailOTP({
        otpLength: OTP_LENGTH,
        expiresIn: EMAIL_OTP_EXPIRES_IN_SECONDS,
        storeOTP: 'hashed',
        overrideDefaultEmailVerification: true,
        disableSignUp: true,
        changeEmail: {
          enabled: true,
          verifyCurrentEmail: true,
        },
        sendVerificationOTP: async ({ email, otp, type }) => {
          const content = buildOtpEmail({
            otp,
            type,
            expiresInMinutes: EMAIL_OTP_EXPIRES_IN_SECONDS / 60,
          });
          await emailSender.send({
            to: email,
            ...content,
          });
        },
      }),
      phoneNumber({
        otpLength: OTP_LENGTH,
        expiresIn: PHONE_OTP_EXPIRES_IN_SECONDS,
        allowedAttempts: PHONE_OTP_ALLOWED_ATTEMPTS,
        requireVerification: true,
        phoneNumberValidator: isValidPhoneNumber,
        schema: {
          user: {
            fields: {
              phoneNumber: 'phone',
              phoneNumberVerified: 'phone_verified',
            },
          },
        },
        sendOTP: async ({ phoneNumber, code }) => {
          await smsSender.send({
            to: phoneNumber,
            body: buildOtpSms(
              code,
              'verification',
              PHONE_OTP_EXPIRES_IN_SECONDS / 60,
            ),
          });
        },
        sendPasswordResetOTP: async ({ phoneNumber, code }) => {
          await smsSender.send({
            to: phoneNumber,
            body: buildOtpSms(
              code,
              'password-reset',
              PHONE_OTP_EXPIRES_IN_SECONDS / 60,
            ),
          });
        },
        callbackOnVerification: async ({ user }) => {
          await MarkPhoneVerified(user.id, query);
        },
      }),
    ],

    // Temporary: allow login/signup and other auth calls from any origin.
    trustedOrigins: ['*'],
  });
};
