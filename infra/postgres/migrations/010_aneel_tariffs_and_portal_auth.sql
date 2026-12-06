BEGIN;

ALTER TABLE IF EXISTS public_intakes
  ADD COLUMN IF NOT EXISTS stage varchar(64) NOT NULL DEFAULT 'Triagem',
  ADD COLUMN IF NOT EXISTS owner_name varchar(120) NOT NULL DEFAULT 'Backoffice Milet',
  ADD COLUMN IF NOT EXISTS has_blocker boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pending_action text;

CREATE TABLE IF NOT EXISTS aneel_tariffs (
  id varchar(160) PRIMARY KEY,
  sig_agente varchar(80) NOT NULL,
  cnpj_distribuidora varchar(20),
  subgrupo varchar(16) NOT NULL,
  modalidade varchar(40) NOT NULL,
  posto_tarifario varchar(32) NOT NULL,
  unidade varchar(16) NOT NULL,
  vlr_tusd numeric(12, 4) NOT NULL DEFAULT 0,
  vlr_te numeric(12, 4) NOT NULL DEFAULT 0,
  vigencia_inicio date NOT NULL,
  vigencia_fim date NOT NULL,
  resolucao text,
  synced_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS aneel_tariffs_lookup_idx
  ON aneel_tariffs (sig_agente, subgrupo, vigencia_fim DESC);

CREATE TABLE IF NOT EXISTS portal_users (
  id varchar(64) PRIMARY KEY,
  email varchar(200) NOT NULL UNIQUE,
  display_name varchar(200) NOT NULL,
  tenant_id varchar(64) NOT NULL,
  role user_role NOT NULL,
  organization_name varchar(200) NOT NULL,
  status varchar(32) NOT NULL DEFAULT 'Ativo',
  last_access_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS portal_magic_links (
  token_hash char(64) PRIMARY KEY,
  email varchar(200) NOT NULL,
  role user_role NOT NULL,
  tenant_id varchar(64) NOT NULL,
  display_name varchar(200) NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS portal_magic_links_email_idx
  ON portal_magic_links (email, created_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'milet_app') THEN
    GRANT SELECT, INSERT, UPDATE ON aneel_tariffs, portal_users, portal_magic_links TO milet_app;
  END IF;
END
$$;

COMMIT;
