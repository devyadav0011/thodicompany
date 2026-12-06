CREATE TABLE rooms (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX rooms_expiry ON rooms (expires_at);
--> statement-breakpoint
CREATE INDEX rooms_owner_expiry ON rooms (owner, expires_at);
