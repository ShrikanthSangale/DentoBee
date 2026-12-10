BEGIN;
ALTER TABLE users ADD COLUMN session_version bigint NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN google_subject text UNIQUE;
CREATE TABLE password_resets (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL
);
INSERT INTO dentobee_schema_version VALUES (3);
COMMIT;
