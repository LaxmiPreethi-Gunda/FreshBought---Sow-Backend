# Authentication

FreshBought authentication is implemented with Better Auth through the
`@thallesp/nestjs-better-auth` NestJS integration.

The authentication routes are mounted under `/api/auth`; they are handled by
Better Auth rather than `AuthController`, `AuthService`, or custom NestJS route
handlers.

## Authentication flow

### Email and password signup

The frontend sends a signup request to the Better Auth client:

```text
POST /api/auth/sign-up/email
```

The request contains:

- `name`
- `email`
- `password`
- `callbackURL`

The Better Auth configuration creates or updates the account through the
existing `users` table and stores authentication credentials in the `account`
table.

Password signups require at least 8 characters. Email verification is currently
disabled by configuration:

```ts
emailAndPassword: {
  enabled: true,
  minPasswordLength: 8,
  requireEmailVerification: false,
}
```

### Email and password login

The frontend sends login requests to:

```text
POST /api/auth/sign-in/email
```

The frontend may include `rememberMe`, and successful login creates a session
in the `session` table.

### Google OAuth

Google sign-in is available when both Google environment variables are set:

```dotenv
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
```

The frontend requests:

```text
POST /api/auth/sign-in/social
```

Google is configured as the `google` social provider. OAuth account information
is stored in the `account` table.

Register this local callback URI in the Google OAuth provider configuration:

```text
http://localhost:5000/api/auth/callback/google
```

The callback URI must also match the configured backend URL and environment.

### Session

The frontend retrieves the current session with:

```text
GET /api/auth/get-session
```

Session records contain the user ID, token, expiry, IP address, user agent,
creation time, and update time. Better Auth cookies and session records are
used to determine whether a request belongs to the current user.

When testing with Postman, send the login request and then the session request
to the same host (for example, use `localhost` for both). The login response
sets a session cookie; Postman must save and send that cookie with
`GET /api/auth/get-session`. If Postman does not send it automatically, use
Postman's cookie manager for `localhost` or send the cookie name/value from the
login response as a `Cookie` header. A session row in PostgreSQL alone does
not authenticate a request without its corresponding cookie.

The frontend and backend must allow shared credentials and a matching trusted
origin.

### Logout

The frontend signs out with:

```text
POST /api/auth/sign-out
```

The active session is invalidated and the client should discard or refresh its
cached current-user state.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection used by Better Auth and the NestJS database service |
| `PORT` | Backend port; defaults to `5000` |
| `BETTER_AUTH_URL` | Public backend origin, for example `http://localhost:5000` |
| `BETTER_AUTH_SECRET` | Secret used to sign and encrypt authentication data |
| `FRONTEND_URL` | Frontend origin and trusted origin, for example `http://localhost:3000` |
| `GOOGLE_CLIENT_ID` | Optional Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Optional Google OAuth client secret |

Use a strong, unique `BETTER_AUTH_SECRET` in every deployed environment. Never
commit secrets or OAuth credentials.

Example local configuration:

```dotenv
PORT=5000
DATABASE_URL=postgresql://admin:change-me@localhost:5432/freshbought
BETTER_AUTH_URL=http://localhost:5000
BETTER_AUTH_SECRET=replace-with-a-long-random-secret
FRONTEND_URL=http://localhost:3000
```

## Database mapping

Better Auth is configured to use the existing FreshBought schema.

| Better Auth model | Database table |
| --- | --- |
| User | `users` |
| Session | `session` |
| Account | `account` |
| Verification | `verification` |

Important field mappings include:

| Better Auth field | Existing column |
| --- | --- |
| `user.name` | `users.full_name` |
| `user.emailVerified` | `users.email_verified` |
| `user.image` | `users.avatar_url` |
| `session.userId` | `session.user_id` |
| `session.expiresAt` | `session.expires_at` |
| `account.accountId` | `account.account_id` |
| `account.providerId` | `account.provider_id` |
| `account.userId` | `account.user_id` |

The auth implementation uses UUID IDs and joins for the Better Auth models.
The database schema must include `users`, `session`, `account`, and
`verification` before authentication is enabled.

## Frontend integration

The frontend uses `better-auth/react` with the shared Better Auth client in
`lib/auth-client.ts`.

In Next.js development and production, `/api/auth/*` is intended to be
rewritten or proxied to the backend origin so the browser receives same-origin
authentication requests.

The frontend helper functions provide:

- `signUpWithEmail`
- `signInWithEmail`
- `signInWithGoogle`
- `getCurrentUser`
- `logoutUser`

Cookies must use compatible frontend/backend origins and CORS settings.
In particular:

- `FRONTEND_URL` must exactly describe the frontend origin.
- CORS must allow credentials.
- `BETTER_AUTH_URL` must be the public backend origin.
- OAuth callback URLs must be registered with the provider.

## Verification

Email verification is planned. The implementation already has the
`verification` table and Better Auth verification support, but
`requireEmailVerification` is currently `false`.

Before enabling verification, decide and implement:

- Whether verification is required for signup or only for sensitive actions.
- Which signup and verification emails are sent.
- The password reset and forgot-password flow.
- Verification expiry and resend limits.
- Whether unverified users can sign in or only complete an unverified session.
- Verification checks for OAuth-created accounts.
- Rate limiting and abuse protection.

Phone verification fields also exist in `users`, but no phone verification flow
is currently implemented.

## Role-based access control

The database already contains role support:

- `roles`
- `user_roles`
- `users.status`
- `users.mfa_enabled`
- `driver_profiles.verification_status`

Role-based access control is planned but is not yet enforced. Authentication
only proves who the user is; authorization must separately determine what that
authenticated user may do.

A future role implementation should:

1. Load the user's assigned roles and permissions after session lookup.
2. Deny access when no matching role or permission exists.
3. Apply guards or permissions to NestJS controllers and routes.
4. Keep admin, driver, supplier, and customer permissions server-side.
5. Validate account status for every protected request.
6. Require MFA for staff roles where policy requires it.
7. Protect every write operation, not only frontend navigation.
8. Log role assignments and permission changes for auditing.

Recommended initial roles:

- `customer`
- `driver`
- `admin`
- `supplier`

The `permissions` JSON column is available for feature permissions, but a
permission format and enforcement policy should be documented before it is
used. Avoid trusting role or permission values supplied directly by the
client.

## Current implementation summary

Working now:

- Email/password signup
- Email/password login
- Google OAuth signup and login
- Session lookup
- Logout
- Existing PostgreSQL user and auth-table integration
- Frontend trusted-origin and CORS configuration

Not yet implemented or fully enforced:

- Email verification flow
- Password reset and password-change policy
- Phone verification
- MFA
- Server-side role and permission guards
- Driver verification workflow enforcement
- Account suspension checks for protected routes
- Verification, signup, login, and password-reset rate limits
