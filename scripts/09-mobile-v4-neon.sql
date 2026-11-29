-- Impulso Juvenil Mobile v4: PostgreSQL as the ONLY mobile persistence.
-- Run ONCE in Neon SQL Editor on the SAME DATABASE_URL as the institutional web portal.
-- Does NOT modify Better Auth tables or municipal permissions.
BEGIN;
CREATE TABLE IF NOT EXISTS mobile_v4_professionals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  nombre text NOT NULL CHECK (length(nombre) BETWEEN 2 AND 100),
  telefono text NOT NULL DEFAULT '',
  profesion text NOT NULL,
  numero_registro_profesional text NOT NULL DEFAULT '',
  institucion text NOT NULL DEFAULT '',
  comuna text NOT NULL,
  provincia text NOT NULL,
  region text NOT NULL,
  terms_version text NOT NULL,
  terms_accepted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  disabled_at timestamptz
);
CREATE TABLE IF NOT EXISTS mobile_v4_sessions (
  token_hash char(64) PRIMARY KEY,
  professional_id uuid NOT NULL REFERENCES mobile_v4_professionals(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS mobile_v4_sessions_owner_idx ON mobile_v4_sessions (professional_id, expires_at DESC);

CREATE TABLE IF NOT EXISTS mobile_v4_login_guard (
  email_digest char(64) PRIMARY KEY,
  failure_count integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz
);
CREATE TABLE IF NOT EXISTS mobile_v4_resets (
  professional_id uuid PRIMARY KEY REFERENCES mobile_v4_professionals(id) ON DELETE CASCADE,
  code_hash char(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mobile_v4_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES mobile_v4_professionals(id) ON DELETE CASCADE,
  nombre text NOT NULL CHECK (length(nombre) BETWEEN 1 AND 150),
  comuna text NOT NULL,
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mobile_v4_profiles_owner_idx ON mobile_v4_profiles (professional_id, lower(nombre));

CREATE TABLE IF NOT EXISTS mobile_v4_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES mobile_v4_professionals(id) ON DELETE CASCADE,
  titulo text NOT NULL CHECK (length(titulo) BETWEEN 2 AND 150),
  empresa text NOT NULL CHECK (length(empresa) BETWEEN 2 AND 150),
  detail text NOT NULL,
  comuna text NOT NULL,
  rubro text NOT NULL,
  estado text NOT NULL DEFAULT 'Vigente' CHECK (estado IN ('Vigente','Cerrada')),
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mobile_v4_jobs_recent_idx ON mobile_v4_jobs (created_at DESC) WHERE estado = 'Vigente';

CREATE TABLE IF NOT EXISTS mobile_v4_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES mobile_v4_professionals(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES mobile_v4_profiles(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES mobile_v4_jobs(id) ON DELETE CASCADE,
  estado text NOT NULL DEFAULT 'Enviada' CHECK (estado IN ('Enviada','En revisión','Aceptada','Rechazada')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (professional_id, profile_id, job_id)
);
CREATE INDEX IF NOT EXISTS mobile_v4_applications_owner_idx ON mobile_v4_applications (professional_id,created_at DESC);
COMMIT;
