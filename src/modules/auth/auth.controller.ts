import { Controller } from '@nestjs/common';

@Controller('auth')
export class AuthController {}

// All authentication HTTP routes are handled by Better Auth under /api/auth.
//
// Email + password
//   POST /api/auth/sign-up/email
//   POST /api/auth/sign-in/email
//   POST /api/auth/sign-out
//   GET  /api/auth/get-session
//
// Email verification (OTP)
//   POST /api/auth/email-otp/send-verification-otp  { email, type: "email-verification" }
//   POST /api/auth/email-otp/verify-email           { email, otp }
//
// Forgot / reset password (OTP)
//   POST /api/auth/email-otp/request-password-reset { email }
//   POST /api/auth/email-otp/reset-password         { email, otp, password }
//
// Forgot / reset password (link)
//   POST /api/auth/request-password-reset           { email, redirectTo? }
//   POST /api/auth/reset-password                   { token, newPassword }
//
// Phone number verification (works for email and Google accounts after login)
//   POST /api/auth/phone-number/send-otp            { phoneNumber }
//   POST /api/auth/phone-number/verify              { phoneNumber, code, updatePhoneNumber: true }
//   POST /api/auth/phone-number/request-password-reset { phoneNumber }
//   POST /api/auth/phone-number/reset-password      { phoneNumber, otp, newPassword }
//
// Google OAuth (browser flow)
//   POST /api/auth/sign-in/social                   { provider: "google", callbackURL }
//   GET  /api/auth/callback/google
//
// See docs/AUTH-README.md for the full flow, environment variables, and schema notes.
