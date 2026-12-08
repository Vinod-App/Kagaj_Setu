-- 0018 — backfill password_set_at for seeded password accounts.
--
-- The dev seed (seed.ts, fixed alongside this migration) inserted the
-- documented demo/admin/staff users with a password_hash but left
-- password_set_at NULL. The change-password endpoint interprets
-- "password_set_at IS NULL" as "OTP-only account setting its FIRST
-- password" and therefore does not ask for the current password.
-- For accounts whose password is known/usable that is wrong: changing
-- it must always require the current password.
--
-- Safe scope of the backfill:
--   password_hash IS NOT NULL      → the account has a real password
--   password_set_at IS NULL        → currently mis-flagged
--   email IS NOT NULL              → excludes phone-OTP registrations,
--                                    which legitimately have a random
--                                    placeholder password until the user
--                                    sets their first one (email is NULL
--                                    for that flow by design).
UPDATE users
   SET password_set_at = COALESCE(created_at, updated_at)
 WHERE password_hash IS NOT NULL
   AND password_set_at IS NULL
   AND email IS NOT NULL;
