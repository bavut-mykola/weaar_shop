BEGIN;

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  route text NOT NULL,
  client_key text NOT NULL,
  hits integer NOT NULL CHECK (hits >= 0),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (route, client_key)
);

CREATE INDEX IF NOT EXISTS auth_rate_limits_expires_at_idx
  ON auth_rate_limits (expires_at);

COMMIT;
