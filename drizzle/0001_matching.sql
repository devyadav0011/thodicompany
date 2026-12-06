CREATE TABLE match_queue (actor TEXT PRIMARY KEY, member_key TEXT NOT NULL, lane TEXT NOT NULL, started INTEGER NOT NULL, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX match_queue_ready ON match_queue (lane, expires_at, started);
--> statement-breakpoint
CREATE TABLE match_pairs (id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, a_key TEXT NOT NULL, b_key TEXT NOT NULL, lane TEXT NOT NULL, created INTEGER NOT NULL, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX match_pair_a ON match_pairs (a, expires_at);
--> statement-breakpoint
CREATE INDEX match_pair_b ON match_pairs (b, expires_at);
--> statement-breakpoint
CREATE TABLE match_blocks (actor TEXT NOT NULL, target TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (actor,target));
--> statement-breakpoint
CREATE TABLE match_reports (id TEXT PRIMARY KEY, room_id TEXT NOT NULL, reporter TEXT NOT NULL, reason TEXT NOT NULL, excerpt TEXT NOT NULL, expires_at INTEGER NOT NULL);
