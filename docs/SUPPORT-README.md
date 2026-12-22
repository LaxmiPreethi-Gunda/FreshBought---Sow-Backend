# Support

The support module manages customer support cases and the conversation attached
to each case. It uses the existing `support_cases` and `support_case_messages`
tables from `src/database/sql_quries/09_notifications.sql`; no database
migration is required.

All routes require authentication and use `RbacGuard`. Permissions come from the
existing `support` entries in `rbac.sql`:

| Role     | Support permissions                                                  |
| -------- | -------------------------------------------------------------------- |
| customer | `support:read`, `support:create`                                     |
| staff    | `support:read`, `support:update`                                     |
| admin    | `support:read`, `support:create`, `support:update`, `support:delete` |

## Case lifecycle

Case statuses: `open`, `in_progress`, `waiting_for_customer`, `resolved`,
`closed`.

Automatic transitions when a message is added:

| Actor       | Current status         | Next status      |
| ----------- | ---------------------- | ---------------- |
| customer    | `waiting_for_customer` | `in_progress`    |
| customer    | `resolved`             | `open`           |
| staff/admin | `open`                 | `in_progress`    |
| staff/admin | `resolved`             | `in_progress`    |
| anyone      | `closed`               | rejected (`400`) |

Reopening a `resolved` case clears `resolved_at`. Setting a case to `resolved`
or `closed` sets `resolved_at` if it is not already set; any other status clears
it. Staff can also change the status explicitly through the management update
endpoint.

Case numbers are generated as `SC-YYYYMMDD-<10 hex characters>`, for example
`SC-20261221-A1B2C3D4E5`. Creation retries up to three times if a generated
number collides.

## Customer endpoints

Customers can only see and reply to cases where `support_cases.user_id` matches
their session user ID. Accessing another customer's case returns `404`.

### Create a case

```http
POST /support/cases
Content-Type: application/json

{
  "order_id": "optional-order-uuid",
  "case_type": "order_issue",
  "subject": "Missing salmon",
  "description": "The salmon fillets were missing from the delivered order."
}
```

- `case_type`: `order_issue`, `delivery_issue`, `payment_issue`,
  `refund_request`, `product_issue`, or `general_question`.
- `subject`: 3–255 characters.
- `description`: 10–5000 characters.
- `order_id` is optional. When provided, the order must exist and belong to the
  authenticated user; otherwise the endpoint returns `404`.
- New cases start as `open` with priority `normal` and no assigned staff member.
- Requires `support:create`.

Response: the created case, including `case_number`, `case_status`, order and
assignee summaries, and `message_count`.

### List cases

```http
GET /support/cases?status=open&case_type=order_issue&priority=normal&q=salmon&limit=20&offset=0
```

Query parameters (all optional, unknown parameters are rejected with `400`):

| Parameter           | Type / values                                                            | Default |
| ------------------- | ------------------------------------------------------------------------ | ------- |
| `status`            | `open`, `in_progress`, `waiting_for_customer`, `resolved`, `closed`      | all     |
| `case_type`         | One of the six case types                                                | all     |
| `priority`          | `low`, `normal`, `high`, `urgent`                                        | all     |
| `assigned_staff_id` | Staff user UUID                                                          | all     |
| `order_id`          | Order UUID                                                               | all     |
| `q`                 | Search in `case_number`, `subject`, and `description` (case-insensitive) | none    |
| `limit`             | Integer 1–100                                                            | `20`    |
| `offset`            | Integer ≥ 0                                                              | `0`     |

Customers receive only their own cases. Staff and admins (anyone with
`support:update`) receive all cases. Results are ordered by most recently
updated first.

Response:

```json
{
  "items": [],
  "total": 0,
  "limit": 20,
  "offset": 0
}
```

Requires `support:read`.

### Get a case with messages

```http
GET /support/cases/{caseId}
```

Returns the case fields plus a `messages` array ordered oldest first. Each
message includes sender name/email, `message`, `attachment_url`, and `sent_at`.
Customers can only read their own cases; staff and admins can read any case.
Requires `support:read`.

### Reply as the customer

```http
POST /support/cases/{caseId}/messages
Content-Type: application/json

{
  "message": "Any update on this?",
  "attachment_url": "https://example.com/photo.jpg"
}
```

- `message`: 1–5000 characters.
- `attachment_url`: optional valid URL, up to 2048 characters. The API stores
  the URL only; file upload/storage is not implemented.
- Only the case owner can reply. Other customers receive `404`.
- Replying to a `closed` case returns `400`.
- Requires `support:create`.

Response:

```json
{
  "message": {
    "message_id": "...",
    "support_case_id": "...",
    "sender_user_id": "...",
    "sender_name": "...",
    "sender_email": "...",
    "message": "Any update on this?",
    "attachment_url": null,
    "sent_at": "..."
  },
  "case_status": "open"
}
```

## Staff and admin endpoints

These routes require `support:update` (staff/admin) or `support:delete`
(admin). Staff and admins use the same `GET /support/cases` and
`GET /support/cases/{caseId}` endpoints to view all cases.

### Update a case

```http
PATCH /support/manage/cases/{caseId}
Content-Type: application/json

{
  "case_status": "resolved",
  "priority": "high",
  "assigned_staff_id": "staff-user-uuid",
  "resolution": "Refund issued for the missing item."
}
```

All fields are optional, but at least one is required:

- `case_status`: one of the five statuses.
- `priority`: `low`, `normal`, `high`, or `urgent`.
- `assigned_staff_id`: staff/admin user UUID, or `null` to unassign. The target
  user must be active and have `support:update`.
- `resolution`: 1–5000 characters, or `null` to clear.

Requires `support:update`. Returns the updated case.

### Reply as staff

```http
POST /support/manage/cases/{caseId}/messages
Content-Type: application/json

{
  "message": "We are checking this now."
}
```

Same body validation as the customer reply endpoint. Staff/admin replies use
the staff transitions in the lifecycle table. Requires `support:update`.

### Delete a case

```http
DELETE /support/manage/cases/{caseId}
```

Deletes the case and cascades its messages. Requires `support:delete` (admin in
the seeded roles).

Response:

```json
{
  "success": true,
  "support_case_id": "..."
}
```

## Response shape

Case objects use the database field names:

```json
{
  "support_case_id": "...",
  "case_number": "SC-20261221-A1B2C3D4E5",
  "user_id": "...",
  "user_email": "customer@example.com",
  "user_name": "Sample Customer",
  "order_id": "...",
  "order_number": "FB-1001",
  "assigned_staff_id": null,
  "assigned_staff_name": null,
  "case_type": "order_issue",
  "priority": "normal",
  "subject": "Missing salmon",
  "description": "The salmon fillets were missing from the delivered order.",
  "case_status": "open",
  "resolution": null,
  "opened_at": "...",
  "resolved_at": null,
  "updated_at": "...",
  "message_count": 0
}
```

## Code map

| File                                                   | Purpose                                                                |
| ------------------------------------------------------ | ---------------------------------------------------------------------- |
| `src/modules/support/support.schemas.ts`               | Zod validation for case, message, update, and list query payloads      |
| `src/modules/support/support.controller.ts`            | Customer endpoints and shared case read endpoints                      |
| `src/modules/support/support-management.controller.ts` | Staff/admin update, reply, and delete endpoints                        |
| `src/modules/support/support.service.ts`               | Support visibility rules and delegation                                |
| `src/modules/support/support.repository.ts`            | Parameterized SQL, ownership scoping, transactions, status transitions |
| `src/modules/support/support.module.ts`                | NestJS module registration                                             |
| `src/modules/support/spec/`                            | Unit tests for schemas, controllers, service, and repository           |

## Not implemented yet

- Notifications (email/SMS/in-app) when support staff reply or change a case
- Audit log entries for support actions
- File upload/storage for attachments (only external URLs are accepted)
- Internal staff-only notes (all messages are visible to the customer)
