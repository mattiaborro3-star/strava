-- Run once in Supabase SQL Editor as the project owner. No passwords in this file.
-- Requires the runcoach_app LOGIN role created during setup.
BEGIN;
CREATE SCHEMA IF NOT EXISTS runcoach;
REVOKE ALL ON SCHEMA runcoach FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA runcoach TO runcoach_app;
CREATE TABLE IF NOT EXISTS runcoach.account_state (
  athlete_id text PRIMARY KEY CHECK (athlete_id ~ '^[0-9]{1,20}$'),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object' AND octet_length(state::text) <= 1500000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON runcoach.account_state FROM PUBLIC, anon, authenticated;
REVOKE ALL ON runcoach.account_state FROM runcoach_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON runcoach.account_state TO runcoach_app;
ALTER TABLE runcoach.account_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE runcoach.account_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS own_athlete ON runcoach.account_state;
CREATE POLICY own_athlete ON runcoach.account_state FOR ALL TO runcoach_app
  USING (athlete_id = current_setting('runcoach.athlete_id', true))
  WITH CHECK (athlete_id = current_setting('runcoach.athlete_id', true));
COMMIT;
