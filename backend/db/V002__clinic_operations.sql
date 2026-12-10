BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE clinics ADD COLUMN settings jsonb NOT NULL DEFAULT '{}';
ALTER TABLE clinics ADD COLUMN patient_sequence bigint NOT NULL DEFAULT 0;
INSERT INTO roles VALUES ('owner'), ('dentist'), ('receptionist'), ('assistant'), ('auditor');
CREATE TABLE team_profiles (
    tenant_id uuid NOT NULL,
    clinic_id uuid NOT NULL,
    user_id uuid NOT NULL,
    name text NOT NULL,
    active boolean NOT NULL DEFAULT true,
    details jsonb NOT NULL DEFAULT '{}',
    PRIMARY KEY (tenant_id, clinic_id, user_id),
    FOREIGN KEY (tenant_id, clinic_id, user_id) REFERENCES clinic_memberships(tenant_id, clinic_id, user_id)
);
CREATE TABLE invitations (
    token_hash text PRIMARY KEY,
    tenant_id uuid NOT NULL,
    clinic_id uuid NOT NULL,
    email text NOT NULL,
    name text NOT NULL,
    role_code text NOT NULL REFERENCES roles(code),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '2 days',
    FOREIGN KEY (tenant_id, clinic_id) REFERENCES clinics(tenant_id, id)
);
CREATE TABLE patients (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    clinic_id uuid NOT NULL,
    number text NOT NULL,
    name text NOT NULL,
    phone text NOT NULL,
    email text NOT NULL DEFAULT '',
    active boolean NOT NULL DEFAULT true,
    merged_into uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    details jsonb NOT NULL DEFAULT '{}',
    history jsonb NOT NULL DEFAULT '{}',
    UNIQUE (tenant_id, clinic_id, id),
    UNIQUE (tenant_id, clinic_id, number),
    FOREIGN KEY (tenant_id, clinic_id) REFERENCES clinics(tenant_id, id),
    FOREIGN KEY (tenant_id, clinic_id, merged_into) REFERENCES patients(tenant_id, clinic_id, id)
);
CREATE TABLE patient_consents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    clinic_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    kind text NOT NULL,
    version text NOT NULL,
    granted boolean NOT NULL,
    actor_id uuid NOT NULL REFERENCES users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (tenant_id, clinic_id, patient_id) REFERENCES patients(tenant_id, clinic_id, id)
);
CREATE TABLE appointments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    clinic_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    doctor_id uuid NOT NULL,
    chair text,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    occupied tstzrange NOT NULL,
    status text NOT NULL CHECK (status IN ('Requested','Confirmed','Checked in','In progress','Completed','Cancelled','No-show')),
    reason text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}',
    created_by uuid NOT NULL REFERENCES users(id),
    CHECK (ends_at > starts_at),
    FOREIGN KEY (tenant_id, clinic_id, patient_id) REFERENCES patients(tenant_id, clinic_id, id),
    FOREIGN KEY (tenant_id, clinic_id, doctor_id) REFERENCES team_profiles(tenant_id, clinic_id, user_id),
    EXCLUDE USING gist (tenant_id WITH =, doctor_id WITH =, occupied WITH &&)
        WHERE (status NOT IN ('Cancelled','No-show')),
    EXCLUDE USING gist (tenant_id WITH =, clinic_id WITH =, chair WITH =, occupied WITH &&)
        WHERE (status NOT IN ('Cancelled','No-show') AND chair IS NOT NULL)
);
CREATE TABLE waitlist (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    clinic_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    notes text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (tenant_id, clinic_id, patient_id) REFERENCES patients(tenant_id, clinic_id, id)
);
CREATE INDEX patients_clinic_idx ON patients (tenant_id, clinic_id, created_at);
CREATE INDEX appointments_clinic_idx ON appointments (tenant_id, clinic_id, starts_at);
CREATE INDEX audit_clinic_idx ON audit_events (tenant_id, clinic_id, entity_id, occurred_at);
INSERT INTO dentobee_schema_version VALUES (2);
COMMIT;
