CREATE TABLE metrics_receipts (
  browser_hash TEXT PRIMARY KEY NOT NULL,
  activated_at INTEGER NOT NULL,
  source TEXT NOT NULL,
  mode TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX metrics_receipts_activated_at ON metrics_receipts(activated_at);
--> statement-breakpoint
CREATE TABLE metrics_daily_totals (
  activation_day TEXT NOT NULL,
  source TEXT NOT NULL,
  mode TEXT NOT NULL,
  activations INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(activation_day, source, mode)
);
--> statement-breakpoint
CREATE TRIGGER metrics_tally_activation AFTER INSERT ON metrics_receipts
BEGIN
  INSERT INTO metrics_daily_totals(activation_day,source,mode,activations)
  VALUES(strftime('%Y-%m-%d',NEW.activated_at/1000,'unixepoch'),NEW.source,NEW.mode,1)
  ON CONFLICT(activation_day,source,mode) DO UPDATE SET activations=activations+1;
END;
