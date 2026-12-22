# FreshBought Backend

NestJS backend API for FreshBought. The application uses PostgreSQL through
parameterized SQL queries with the `pg` driver; it does not use an ORM.

## Requirements

- Node.js 20 or newer
- npm
- Docker for the local PostgreSQL setup below, or access to another PostgreSQL database

## Getting started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and set `DATABASE_URL`. Keep `.env` out of
   version control.

3. Start PostgreSQL and initialize its schema. See [Database setup](#database-setup).

4. Start the API:

   ```bash
   npm run start:dev
   ```

The API listens on port `5000` by default. Set `PORT` in `.env` to change it.
The `GET /users/testing` route is available as a basic test route.

## Database setup

The following PowerShell commands start a local PostgreSQL 17 container. Change
the example password before using it outside local development:

```powershell
docker run --name freshbought-postgres `
  -e POSTGRES_USER=admin `
  -e POSTGRES_PASSWORD=change-me `
  -e POSTGRES_DB=freshbought `
  -p 5432:5432 `
  -d postgres:17
```

Set this connection string in `.env`:

```dotenv
DATABASE_URL=postgresql://admin:change-me@localhost:5432/freshbought
```

Install the PostgreSQL command-line client (`psql`) and run the complete schema
against the newly created database:

```powershell
psql "postgresql://admin:change-me@localhost:5432/freshbought" `
  -v ON_ERROR_STOP=1 `
  -f src/database/sql_quries/all_schemas_in_one.sql
```

Run this schema script once against an empty database. It creates the tables
defined in `src/database/sql_quries/`.

For a hosted PostgreSQL database, use its connection string as `DATABASE_URL`
and run the same schema file against that database.

## Project structure

Features live under `src/modules/<feature>/`. A typical feature has a module,
controller, service, and repository:

| Component  | Responsibility                                   |
| ---------- | ------------------------------------------------ |
| Module     | Connects the feature's controllers and providers |
| Controller | Handles HTTP requests and delegates to services  |
| Service    | Contains application and business logic          |
| Repository | Runs database queries                            |

`src/database/database.module.ts` exports the shared `DatabaseService` and
PostgreSQL connection pool. Feature modules should import `DatabaseModule`
instead of creating their own pool. Repositories should use parameterized
PostgreSQL placeholders such as `$1` and `$2`; never interpolate
user-supplied values into SQL.

To scaffold a feature (replace `<feature>` with its name):

```bash
npx nest g module modules/<feature>
npx nest g controller modules/<feature>
npx nest g service modules/<feature>
```

Create the repository file yourself and register it in the feature module.

## Environment variables

| Variable                                     | Purpose                                |
| -------------------------------------------- | -------------------------------------- |
| `DATABASE_URL`                               | PostgreSQL connection string           |
| `PORT`                                       | HTTP port; defaults to `5000`          |
| `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET`      | Optional NestJS Observe credentials    |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe configuration placeholders      |
| `FRONTEND_URL`                               | Frontend URL configuration placeholder |

To enable NestJS Observe, run `npx @nestjs/observe link` and follow the
instructions. It writes the Observe credentials to `.env`. Never commit these
credentials; provide them as environment variables in production.

## Authentication

See [Authentication documentation](docs/AUTH-README.md) for the Better Auth
configuration, routes, session flow, OAuth setup, database mappings,
and verification plans.

## Products and public catalog

See [Products documentation](docs/PRODUCTS-README.md) for the product,
variant, preparation-option, and public catalog endpoints, permissions, and
pricing rules.

## Support

See [Support documentation](docs/SUPPORT-README.md) for the support case and
message endpoints, customer/staff scoping, status transitions, and permissions.

## Role-based access control

See [RBAC documentation](docs/RBAC-README.md) for role setup, database
permissions, route guards, and assignment examples. The seed script is
[rbac.sql](src/database/sql_quries/rbac.sql).

## Useful commands

```bash
npm run build       # Build the application
npm run start       # Start the application
npm run start:dev   # Start in watch mode
npm run start:prod  # Start the production build
npm test            # Run unit tests
npm run test:e2e    # Run end-to-end tests
npm run test:cov    # Run tests with coverage
npm run lint        # Lint TypeScript sources
```
