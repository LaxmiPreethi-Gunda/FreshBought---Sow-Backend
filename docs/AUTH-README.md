# Authentication

FreshBought authentication is implemented with Better Auth through the
`@thallesp/nestjs-better-auth` NestJS integration.

All authentication routes are mounted under `/api/auth` and are handled by
Better Auth rather than `AuthController`, `AuthService`, or custom NestJS route
handlers.

## What is implemented

- Email and password signup with **email OTP verification required** before login
- Email and password login (unverified accounts are rejected with `EMAIL_NOT_VERIFIED`
  and a fresh OTP email is sent automatically)
- Google OAuth signup and login
- Phone number collection and **SMS OTP verification** for both email signups and
  Google signups (using Better Auth's `phoneNumber` plugin)
- Forgot / reset password:
  - **OTP flow**: request a code by email, then reset with the code
  - **Link flow**: request a reset link, then reset with the token
  - **Phone OTP flow** (optional): request a code by SMS for accounts with a
    verified phone number
- Pluggable email and SMS delivery with Resend / Brevo / Twilio support and a
  development log fallback (no extra npm dependencies; uses `fetch`)

## Recommended providers

### Email (free tier)

| Provider                 | Free allowance (checked December 2026) | Notes                                                                                                                                                                                  |
| ------------------------ | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Resend** (recommended) | 3,000 emails/month, 100/day            | Simple HTTP API, great deliverability. Verify your sending domain to send from your own address; the default `onboarding@resend.dev` sender only delivers to the Resend account owner. |
| **Brevo**                | 300 emails/day (about 9,000/month)     | Larger daily limit; sending is enabled after account approval.                                                                                                                         |

This repo ships adapters for both. `EMAIL_PROVIDER=log` prints the full email
(including the OTP/link) to the server log and is for local development only.

### SMS

| Provider          | Free allowance                                                       | Notes                                                                                                                                                                                                                              |
| ----------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Twilio**        | Trial: 100 SMS, trial expires after 30 days, no credit card required | A trial account still needs a Twilio sender number (`TWILIO_FROM_NUMBER`) or Messaging Service (`TWILIO_MESSAGING_SERVICE_SID`) before it can send SMS. Upgrade for production; Indian numbers require DLT/sender-ID registration. |
| Log (development) | n/a                                                                  | Prints the SMS body (including the OTP) to the server log.                                                                                                                                                                         |

To add another provider, implement the `EmailSender` interface in
`src/lib/mailer.ts` or the `SmsSender` interface in `src/lib/sms.ts` and wire it
into the factory function.

## Environment variables

Add these to your `.env` (see `.env.example`):

```dotenv
PORT=5000
DATABASE_URL=postgresql://admin:change-me@localhost:5432/freshbought
BETTER_AUTH_URL=http://localhost:5000
BETTER_AUTH_SECRET=replace-with-a-long-random-secret
FRONTEND_URL=http://localhost:3000

# Register http://localhost:5000/api/auth/callback/google with the Google OAuth client.
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Email: resend | brevo | log
EMAIL_PROVIDER=log
EMAIL_FROM=FreshBought <onboarding@resend.dev>
RESEND_API_KEY=
BREVO_API_KEY=

# SMS: twilio | log
SMS_PROVIDER=log
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
# Optional alternative to TWILIO_FROM_NUMBER:
TWILIO_MESSAGING_SERVICE_SID=
```

Provider selection rules:

- If `EMAIL_PROVIDER` / `SMS_PROVIDER` is set, it must be a supported value or
  startup throws a configuration error.
- If omitted, the email provider is auto-detected from `RESEND_API_KEY`
  (Resend) or `BREVO_API_KEY` (Brevo), otherwise `log`. The SMS provider is
  auto-detected from `TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN` + a sender
  (`TWILIO_FROM_NUMBER` or `TWILIO_MESSAGING_SERVICE_SID`), otherwise `log`.
  Twilio credentials without a sender stay in `log` mode, so no Twilio number is
  required for local development. Setting `SMS_PROVIDER=twilio` explicitly still
  requires a sender and fails fast if it is missing.
- Real providers require their API keys and `EMAIL_FROM` (email) or a Twilio
  sender (`TWILIO_FROM_NUMBER` or `TWILIO_MESSAGING_SERVICE_SID`).
- In `NODE_ENV=production`, the `log` provider throws an explicit error instead
  of silently dropping verification codes.

Use a strong, unique `BETTER_AUTH_SECRET` in every deployed environment. Never
commit secrets or OAuth credentials.

## Database schema and migration

Better Auth reuses the existing `users`, `session`, `account`, and `verification`
tables with snake_case field mappings.

The `phoneNumber` plugin adds two user fields. They are mapped in
`src/lib/auth.ts` through the plugin's schema option:

| Better Auth field          | Database column        |
| -------------------------- | ---------------------- |
| `user.name`                | `users.full_name`      |
| `user.emailVerified`       | `users.email_verified` |
| `user.image`               | `users.avatar_url`     |
| `user.phoneNumber`         | `users.phone`          |
| `user.phoneNumberVerified` | `users.phone_verified` |
| `session.userId`           | `session.user_id`      |
| `account.accountId`        | `account.account_id`   |

`users.phone_verified BOOLEAN NOT NULL DEFAULT FALSE` is new. Fresh databases
created from `src/database/sql_quries/all_schemas_in_one.sql` (or
`01_users.sql`) already include it.

For an existing database, run the migration once:

```powershell
psql "$env:DATABASE_URL" `
  -v ON_ERROR_STOP=1 `
  -f src/database/sql_quries/migrations/20261221_add_phone_verified.sql
```

The migration is idempotent and backfills `phone_verified = TRUE` where
`phone_verified_at` is already set.

The auth hooks also maintain the audit timestamps:

- `users.email_verified_at` is set when an email is verified (or when a new
  Google user is created with a verified email).
- `users.phone_verified_at` is set when a phone number is verified.

## Flow 1: Email signup → verify email → verify phone

All requests below go to `/api/auth`. Browser clients must send cookies with
credentials enabled (`credentials: "include"` or the Better Auth client).

### 1. Sign up

```text
POST /api/auth/sign-up/email
Content-Type: application/json

{ "name": "Asha Rao", "email": "asha@example.com", "password": "minimum-8-chars" }
```

- Passwords must be at least 8 characters.
- The account is created with `email_verified = false` and the `customer` role.
- **No session is created yet** (`token: null` in the response). Because
  `requireEmailVerification` is enabled, this response is deliberately generic
  if the email is already registered (anti-enumeration behavior).
- A 6-digit OTP is emailed to the user. It is valid for **5 minutes**, stored
  hashed in `verification`, and requesting a new code rotates the old one.

### 2. Resend the email OTP (if needed)

```text
POST /api/auth/email-otp/send-verification-otp
Content-Type: application/json

{ "email": "asha@example.com", "type": "email-verification" }
```

### 3. Verify the email

```text
POST /api/auth/email-otp/verify-email
Content-Type: application/json

{ "email": "asha@example.com", "otp": "123456" }
```

- Marks `email_verified = true` and sets `email_verified_at`.
- `autoSignInAfterVerification` is enabled, so a session is created and the
  session cookie is set on this response.
- Response includes `{ status: true, token, user }`. The user now has
  `emailVerified: true`, `phoneNumber: null`, `phoneNumberVerified: false`.

### 4. Collect and verify the mobile number

Requires the session cookie from step 3.

```text
POST /api/auth/phone-number/send-otp
Content-Type: application/json

{ "phoneNumber": "+919876543210" }
```

- Phone numbers must be in E.164 format (`+` followed by 7–15 digits, no spaces
  or dashes).
- Sends an SMS with a 6-digit code valid for **5 minutes** (max **5** wrong
  attempts before the code is invalidated).

```text
POST /api/auth/phone-number/verify
Content-Type: application/json

{ "phoneNumber": "+919876543210", "code": "123456", "updatePhoneNumber": true }
```

- `updatePhoneNumber: true` attaches the verified number to the logged-in user
  (`users.phone = "+919876543210"`, `phone_verified = true`,
  `phone_verified_at = now()`).
- Returns `{ status: true, token, user }` with `phoneNumber` and
  `phoneNumberVerified: true`.
- If another account already has that number, the endpoint returns
  `PHONE_NUMBER_EXIST`.

### 5. Gate the frontend onboarding

`GET /api/auth/get-session` returns the user with `phoneNumber` and
`phoneNumberVerified`. The frontend should keep users on the phone-collection
screen while `user.phoneNumberVerified` is `false` and send them to the app
once it is `true`.

### Login before email verification

```text
POST /api/auth/sign-in/email
Content-Type: application/json

{ "email": "asha@example.com", "password": "minimum-8-chars", "rememberMe": true }
```

Unverified users receive `403` with code `EMAIL_NOT_VERIFIED`. Because
`sendOnSignIn` is enabled, a fresh email OTP is sent automatically; the user
must verify it before a session is created.

## Flow 2: Google signup → verify phone

1. The frontend starts the OAuth flow:

   ```text
   POST /api/auth/sign-in/social
   { "provider": "google", "callbackURL": "http://localhost:3000/" }
   ```

2. Google redirects back to
   `http://localhost:5000/api/auth/callback/google`. Register this URI in the
   Google OAuth client.

3. Better Auth creates/links the user and account in `users` / `account` and
   sets the session cookie. Google accounts arrive with `emailVerified: true`
   (email OTP verification is skipped), but `phoneNumberVerified` is `false`.

4. Collect and verify the phone number with the same endpoints as Flow 1,
   steps 4–5 while the Google session cookie is active:

   ```text
   POST /api/auth/phone-number/send-otp   { "phoneNumber": "+919876543210" }
   POST /api/auth/phone-number/verify     { "phoneNumber": "+919876543210", "code": "123456", "updatePhoneNumber": true }
   ```

## Flow 3: Forgot and reset password

### Option A — Email OTP (recommended for API/SPA clients)

```text
POST /api/auth/email-otp/request-password-reset
{ "email": "asha@example.com" }
```

Always returns `{ "success": true }` so accounts cannot be enumerated. If the
account exists, a 6-digit code is emailed (valid 5 minutes).

```text
POST /api/auth/email-otp/reset-password
{ "email": "asha@example.com", "otp": "123456", "password": "new-password-8+" }
```

Resets the password, verifies the email if it was still unverified, and revokes
all existing sessions for the user.

### Option B — Reset link

```text
POST /api/auth/request-password-reset
{ "email": "asha@example.com" }
```

Always returns a generic success response. If the account exists, an email is
sent with a link to:

```text
${FRONTEND_URL}/reset-password?token=<single-use-token>
```

The token is valid for **60 minutes**. The frontend page at `/reset-password`
reads `token` from the query string and submits:

```text
POST /api/auth/reset-password
{ "token": "<token>", "newPassword": "new-password-8+" }
```

The token is single-use and all existing sessions are revoked on success.

### Option C — Phone OTP (accounts with a verified phone number)

```text
POST /api/auth/phone-number/request-password-reset
{ "phoneNumber": "+919876543210" }
```

Sends an SMS code (valid 5 minutes) when the account exists and its phone
number is verified; otherwise the response is still generic.

```text
POST /api/auth/phone-number/reset-password
{ "phoneNumber": "+919876543210", "otp": "123456", "newPassword": "new-password-8+" }
```

## Session and logout

- `GET /api/auth/get-session` — returns the current user and session. When
  testing with Postman, send the requests to the same host and make sure it
  stores/sends the session cookie; a session row in PostgreSQL alone does not
  authenticate a request.
- `POST /api/auth/sign-out` — invalidates the active session. Discard cached
  user state on the client.
- The frontend and backend must share compatible origins and credentials:
  CORS must allow credentials and `BETTER_AUTH_URL` must be the public backend
  origin. Currently, for local integration, `main.ts` reflects any request
  origin and Better Auth sets `trustedOrigins: ['*']` so login/signup work from
  all origins; tighten both before production. `FRONTEND_URL` still controls
  the origin used in password-reset link emails.

## OTP and rate-limit behavior

| Mechanism                   | Validity   | Attempts               | Notes                                            |
| --------------------------- | ---------- | ---------------------- | ------------------------------------------------ |
| Email verification OTP      | 5 minutes  | Email OTP plugin limit | 6 digits, stored hashed; resend rotates the code |
| Email password-reset OTP    | 5 minutes  | Email OTP plugin limit | 6 digits, stored hashed                          |
| Phone verification OTP      | 5 minutes  | 5 wrong attempts       | 6 digits; stored in `verification`               |
| Phone password-reset OTP    | 5 minutes  | 5 wrong attempts       | 6 digits                                         |
| Password reset token (link) | 60 minutes | Single use             | Revokes all sessions on reset                    |

Better Auth's plugin rate limits apply (for example, 3 requests/minute per IP for
email OTP send/verify endpoints and 10 requests/minute per IP for
`/phone-number/*` paths). Better Auth's rate limiter uses in-memory storage by
default; for multi-instance production deployments, configure shared rate-limit
storage or add an edge/gateway limiter.

The `email-otp` plugin also exposes passwordless sign-in endpoints
(`/email-otp/send-verification-otp` with `type: "sign-in"` and
`/sign-in/email-otp`) for existing accounts. Account creation through those
endpoints is disabled (`disableSignUp: true`).

## Code map

| File                                                                 | Purpose                                                                         |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `src/lib/auth.ts`                                                    | Better Auth configuration, plugins, hooks, and email/SMS callbacks              |
| `src/lib/auth-helper.ts`                                             | Snake_case field mappings, role assignment, timestamp helpers, E.164 validation |
| `src/lib/auth-templates.ts`                                          | HTML/text email templates and SMS copy builders                                 |
| `src/lib/mailer.ts`                                                  | `EmailSender` interface, Resend/Brevo/log adapters                              |
| `src/lib/sms.ts`                                                     | `SmsSender` interface, Twilio/log adapters                                      |
| `src/modules/auth/`                                                  | Placeholder NestJS module; auth HTTP routes are owned by Better Auth            |
| `src/database/sql_quries/migrations/20261221_add_phone_verified.sql` | Migration for existing databases                                                |

## Not implemented yet

- MFA and step-up authentication
- Account status (`suspended`, `inactive`) checks during login
- A server-side guard requiring `phoneNumberVerified` on protected business
  routes (the session exposes the flag so guards can be added with the order,
  cart, and checkout modules)
- Additional SMS providers beyond Twilio
- Custom branding/domain setup and SPF/DKIM/DMARC instructions for the chosen
  email provider

See [RBAC documentation](RBAC-README.md) for route permissions and role
assignment.
