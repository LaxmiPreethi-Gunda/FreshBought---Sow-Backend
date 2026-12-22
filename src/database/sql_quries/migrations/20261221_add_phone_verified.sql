-- Adds the boolean column used by the Better Auth phoneNumber plugin.
-- Safe to run more than once against an existing database.
-- For a fresh database, use all_schemas_in_one.sql instead (it already includes this column).

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE;

-- Backfill accounts that already had a verified phone timestamp.
UPDATE users
SET phone_verified = TRUE
WHERE phone_verified_at IS NOT NULL
  AND phone_verified = FALSE;
