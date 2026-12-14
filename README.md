# FreshBought Backend

NestJS backend API for FreshBought.

## Requirements

- Node.js 20 or newer
- Access to the project `.env` values (ask a teammate if needed; never commit `.env`)

## Getting started

```bash
npm install
npm run start:dev
```

The API listens on port `3000` by default. You can check the users test route at
`http://localhost:3000/users/testing`.

## Useful commands

```bash
npm run build       # Build the application
npm run start       # Start the application
npm run start:dev   # Start in watch mode
npm run start:prod  # Start the production build
npm test            # Run unit tests
npm run test:e2e    # Run end-to-end tests
npm run test:cov    # Run tests with coverage
```

## Project structure

The code is organized by feature. A feature's module, controller, service, and
repository live together under `src/modules/<feature>/`.

| Component | Responsibility |
| --- | --- |
| Module | Registers and connects the feature's providers and controller |
| Controller | Handles HTTP requests and delegates work |
| Service | Contains business logic |
| Repository | Runs database queries |

Requests flow from the controller to the service, then to the repository and
database. Keep business logic out of controllers and database queries in
repositories. Use `?` placeholders for SQL parameters; never interpolate
user-supplied values into queries.

To scaffold a feature, run the Nest CLI from the project directory (replace
`<feature>` with its name):

```bash
npx nest g module modules/<feature>
npx nest g controller modules/<feature>
npx nest g service modules/<feature>
```

Create the repository file yourself and register it in the feature module.

## Observability

This application uses NestJS Observe. To link the project, run
`npx @nestjs/observe link` and follow the instructions. The command writes
`OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` to `.env`; do not commit these
credentials. In production, provide them as environment variables.
