# Addresses

## Data model

- A user can have multiple delivery addresses. Each `addresses` row belongs to one user through `user_id`; deleting the user cascades to their addresses.
- `recipient_name` and `recipient_phone` identify who should receive a delivery at that address. They are separate from the user's account contacts.
- The user's primary email and optional phone are stored on `users`.
- An address can be marked as the user's default. The partial unique index allows at most one default address per user.

The schema is defined in `src/database/sql_quries/01_users.sql` and `src/database/sql_quries/02_addresses.sql`.

## Endpoints

Replace `{id}` with the address UUID. Each route uses the authenticated user's ID and only operates on addresses owned by that user.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/addresses` | Add a delivery address |
| `GET` | `/addresses` | List the user's addresses |
| `GET` | `/addresses/{id}` | Get one address |
| `PATCH` | `/addresses/{id}` | Update an address |
| `DELETE` | `/addresses/{id}` | Delete an address |
| `PATCH` | `/addresses/{id}/default` | Set the default address |

## Contacts table

`user_contacts` still exists in the current SQL and seed data. If each user has only one primary email and phone, those values belong on `users`; keep `user_contacts` only if separate or multiple verified contact records are needed. This README does not remove that table from the schema.
