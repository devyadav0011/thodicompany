// Keep the hosted Vercel copy isolated from all other apps in this Postgres database.
export const schema = 'thodi_company';
export const migrations = [{
  version: 1,
  sql: `
CREATE TABLE IF NOT EXISTS thodi_company.rooms (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS rooms_expiry ON thodi_company.rooms (expires_at);
CREATE INDEX IF NOT EXISTS rooms_owner_expiry ON thodi_company.rooms (owner, expires_at);

CREATE TABLE IF NOT EXISTS thodi_company.match_queue (
  actor TEXT PRIMARY KEY,
  member_key TEXT NOT NULL,
  lane TEXT NOT NULL,
  started BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS match_queue_ready ON thodi_company.match_queue (lane, expires_at, started);
CREATE INDEX IF NOT EXISTS match_queue_expiry ON thodi_company.match_queue (expires_at);

CREATE TABLE IF NOT EXISTS thodi_company.match_pairs (
  id TEXT PRIMARY KEY,
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  a_key TEXT NOT NULL,
  b_key TEXT NOT NULL,
  lane TEXT NOT NULL,
  created BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS match_pair_a ON thodi_company.match_pairs (a, expires_at);
CREATE INDEX IF NOT EXISTS match_pair_b ON thodi_company.match_pairs (b, expires_at);
CREATE INDEX IF NOT EXISTS match_pair_expiry ON thodi_company.match_pairs (expires_at);

CREATE TABLE IF NOT EXISTS thodi_company.match_blocks (
  actor TEXT NOT NULL,
  target TEXT NOT NULL,
  created BIGINT NOT NULL,
  PRIMARY KEY (actor,target)
);
CREATE TABLE IF NOT EXISTS thodi_company.match_reports (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  reporter TEXT NOT NULL,
  reason TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  expires_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS match_reports_expiry ON thodi_company.match_reports (expires_at);

CREATE TABLE IF NOT EXISTS thodi_company.metrics_receipts (
  browser_hash TEXT PRIMARY KEY,
  activated_at BIGINT NOT NULL,
  source TEXT NOT NULL,
  mode TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS metrics_receipts_activated_at ON thodi_company.metrics_receipts (activated_at);
CREATE TABLE IF NOT EXISTS thodi_company.metrics_daily_totals (
  activation_day TEXT NOT NULL,
  source TEXT NOT NULL,
  mode TEXT NOT NULL,
  activations BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (activation_day,source,mode)
);
CREATE OR REPLACE FUNCTION thodi_company.tally_activation() RETURNS trigger
LANGUAGE plpgsql SET search_path TO pg_catalog AS $body$
BEGIN
  INSERT INTO thodi_company.metrics_daily_totals AS totals (activation_day, source, mode, activations)
  VALUES (to_char(to_timestamp(NEW.activated_at / 1000.0) AT TIME ZONE 'UTC', 'YYYY-MM-DD'), NEW.source, NEW.mode, 1)
  ON CONFLICT (activation_day, source, mode) DO UPDATE SET activations = totals.activations + 1;
  RETURN NEW;
END;
$body$;
DROP TRIGGER IF EXISTS metrics_tally_activation ON thodi_company.metrics_receipts;
CREATE TRIGGER metrics_tally_activation AFTER INSERT ON thodi_company.metrics_receipts
FOR EACH ROW EXECUTE FUNCTION thodi_company.tally_activation();
`
}];
