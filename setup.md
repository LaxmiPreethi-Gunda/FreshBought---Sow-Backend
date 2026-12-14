# Backend Guide (NestJS)

We use a **feature-based architecture**: each feature (users, products, orders) gets its own folder with all its code.

## 1. Setup

You need [Node.js](https://nodejs.org) (version 20 or newer).

Install the NestJS CLI (a tool that creates files for you):

```bash
npm install -g @nestjs/cli
```

Then, inside the project folder:

```bash
npm install
npm run start:dev
```

Then, visti

```bash
localhost:3000/users/testing
```

output --> Hi, there!

Ask a teammate for the `.env` values. Never commit `.env` to Git.

## 2. Adding a new feature

Use the CLI commands instead of creating these files by hand. Replace `users` with your feature name:

```bash
nest g module modules/users
nest g controller modules/users
nest g service modules/users
```

The CLI has no repository command, so create `users.repository.ts` yourself.

## 3. Folder structure

```
src/modules/users/
  users.module.ts
  users.controller.ts
  users.service.ts
  users.repository.ts
```

## 4. What each file does

| File | Job | Example |
|---|---|---|
| **Module** | Connects the feature's files together | Registers the controller, service and repository |
| **Controller** | Receives requests and sends responses. Keep it thin | `GET /users` |
| **Service** | All business logic (the app's rules) | "Show an error if the user doesn't exist" |
| **Repository** | All database queries | `SELECT * FROM users` |

## 5. How a request flows

`Request → Controller → Service → Repository → Database`

## Rules

- No business logic in controllers.
- No database queries in controllers or services.
- Add your repository (and the database service) to `providers` in the module:

```ts
providers: [UsersService, UsersRepository, DatabaseService],
```

- Use `?` placeholders in SQL. Never paste user input into a query.