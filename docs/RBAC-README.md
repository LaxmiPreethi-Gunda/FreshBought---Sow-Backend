# Role-Based Access Control (RBAC)

FreshBought uses RBAC to decide whether an authenticated user may perform an
action on a route. Permissions are stored in PostgreSQL and are checked by the
`RbacGuard`.

## How it works

1. Better Auth authenticates the request and adds the user to `request.user`.
2. A route declares one or more required permissions with `@RequirePermissions`.
3. `RbacGuard` reads the user's roles and permissions from PostgreSQL.
4. The request is allowed only if the user has every required permission.
5. Missing authentication returns `401`; a valid user without a permission
   returns `403`.

Routes without `@RequirePermissions` are not restricted by RBAC.

## Database tables

The schema is defined in
[01_users.sql](../src/database/sql_quries/01_users.sql).

| Table | Purpose |
| --- | --- |
| `roles` | Stores role names and a JSONB permission set |
| `user_roles` | Maps users to one or more roles |
| `users` | Stores the authenticated user ID |

Permissions use this JSON shape:

```json
{
  "products": ["read", "create", "update", "delete"],
  "orders": ["read", "update"]
}
```

The permission format used by route decorators is `resource:action`, for
example `products:read` or `orders:update`.

## Available roles

The seed script in
[rbac.sql](../src/database/sql_quries/rbac.sql) defines:

| Role | Main permissions |
| --- | --- |
| `customer` | Profile, cart, and order actions |
| `staff` | Product, order, inventory, and delivery actions |
| `admin` | Broad read/create/update/delete access, including users and roles |
| `driver` | Profile and delivery actions |

Before running the seed, create the tables in
`01_users.sql` or run the complete database schema.

From the backend directory, run:

```powershell
psql "postgresql://admin:change-me@localhost:5432/freshbought" `
  -v ON_ERROR_STOP=1 `
  -f src/database/sql_quries/rbac.sql
```

The seed script uses `ON CONFLICT` and can be run again safely.

## Assign a role

Assign roles only after the user exists in `users`:

```sql
INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.role_id
FROM users u
CROSS JOIN roles r
WHERE u.email = 'user@example.com'
  AND r.role_name = 'customer'
ON CONFLICT (user_id, role_id) DO NOTHING;
```

One user can have multiple roles. Their permissions are combined.

Check a user's role assignments:

```sql
SELECT u.email, r.role_name
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
JOIN roles r ON r.role_id = ur.role_id
WHERE u.email = 'user@example.com';
```

## Protect a route

In a NestJS controller:

```ts
import { UseGuards } from '@nestjs/common';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';

@Get()
@UseGuards(RbacGuard)
@RequirePermissions('products:read')
getProducts() {
  // Only authenticated users with products:read can run this route.
}

@Post()
@UseGuards(RbacGuard)
@RequirePermissions('products:create')
createProduct() {
  // Only authenticated users with products:create can run this route.
}
```

Add all required permissions to a route when multiple permissions are needed:

```ts
@RequirePermissions('orders:read', 'products:read')
```

The guard requires both permissions. Permission values are also checked by the
TypeScript `Permission` type; resources and actions must come from
[permission.typess.ts](../src/modules/rbac/types/permission.typess.ts).

## Example module

`rbac-show-product` is included only as a demonstration of RBAC usage:

- `GET /rbac-show-product` requires `products:read`
- `POST /rbac-show-product` requires `products:create`
- `DELETE /rbac-show-product/:id` requires `products:delete`

The example is registered in `AppModule`.
