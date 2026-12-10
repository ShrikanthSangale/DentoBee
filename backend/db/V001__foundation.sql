BEGIN;

CREATE TABLE dentobee_schema_version (
    version integer PRIMARY KEY
);

CREATE TABLE tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (btrim(name) <> '')
);

CREATE TABLE clinics (
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (btrim(name) <> ''),
    timezone text NOT NULL,
    PRIMARY KEY (tenant_id, id)
);

CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL,
    password_hash text,
    active boolean NOT NULL DEFAULT false
);

CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE roles (
    code text PRIMARY KEY
);

CREATE TABLE permissions (
    code text PRIMARY KEY
);

CREATE TABLE role_permissions (
    role_code text NOT NULL REFERENCES roles(code),
    permission_code text NOT NULL REFERENCES permissions(code),
    PRIMARY KEY (role_code, permission_code)
);

CREATE TABLE tenant_memberships (
    tenant_id uuid NOT NULL REFERENCES tenants(id),
    user_id uuid NOT NULL REFERENCES users(id),
    role_code text NOT NULL REFERENCES roles(code),
    PRIMARY KEY (tenant_id, user_id)
);

CREATE TABLE clinic_memberships (
    tenant_id uuid NOT NULL,
    clinic_id uuid NOT NULL,
    user_id uuid NOT NULL,
    PRIMARY KEY (tenant_id, clinic_id, user_id),
    FOREIGN KEY (tenant_id, clinic_id) REFERENCES clinics(tenant_id, id),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tenant_memberships(tenant_id, user_id)
);

CREATE TABLE audit_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid REFERENCES tenants(id),
    clinic_id uuid,
    actor_user_id uuid REFERENCES users(id),
    action text NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    CHECK (clinic_id IS NULL OR tenant_id IS NOT NULL),
    FOREIGN KEY (tenant_id, clinic_id) REFERENCES clinics(tenant_id, id)
);

INSERT INTO dentobee_schema_version (version) VALUES (1);

COMMIT;
