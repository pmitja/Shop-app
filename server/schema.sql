CREATE SCHEMA IF NOT EXISTS kosarica;
CREATE TABLE IF NOT EXISTS kosarica.owner (
  id smallint PRIMARY KEY CHECK(id=1), email text NOT NULL, password_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS kosarica.sessions (
  digest text PRIMARY KEY, expires timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS kosarica.changes (
  seq serial PRIMARY KEY, event text UNIQUE NOT NULL, payload jsonb NOT NULL
);
