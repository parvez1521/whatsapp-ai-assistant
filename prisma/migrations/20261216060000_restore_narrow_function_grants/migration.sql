BEGIN;

-- ACL changes are executed under each function's NOLOGIN owner in the next
-- migration; a NOINHERIT migrator cannot mutate function ACLs directly.

COMMIT;
