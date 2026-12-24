import { Pool, type QueryResult, type QueryResultRow } from "pg";

let sharedPool: Pool | null = null;
let sharedPoolUrl: string | null = null;
let publicSchemaEnsured = false;

function isLocalDatabaseUrl(connectionString: string): boolean {
  return (
    connectionString.includes("127.0.0.1") ||
    connectionString.includes("localhost")
  );
}

export function getPostgresPool(
  databaseUrl: string | undefined = process.env.DATABASE_URL
): Pool | null {
  const cleaned = String(databaseUrl ?? "").trim();
  if (!cleaned) return null;

  if (sharedPool && sharedPoolUrl === cleaned) {
    return sharedPool;
  }

  sharedPool = new Pool({
    connectionString: cleaned,
    max: 3,
    connectionTimeoutMillis: 4000,
    idleTimeoutMillis: 10_000,
    ssl: isLocalDatabaseUrl(cleaned) ? false : { rejectUnauthorized: false }
  });
  sharedPoolUrl = cleaned;
  publicSchemaEnsured = false;
  return sharedPool;
}

export async function ensurePublicPersistenceSchema(pool: Pool): Promise<void> {
  if (publicSchemaEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public_intakes (
      id uuid PRIMARY KEY,
      protocol_id varchar(64) NOT NULL UNIQUE,
      profile varchar(32) NOT NULL DEFAULT 'company',
      lead_name varchar(160) NOT NULL,
      lead_email varchar(200) NOT NULL,
      lead_phone varchar(40),
      company_name varchar(200),
      document_number varchar(32),
      city varchar(120),
      state varchar(8),
      distributor varchar(120) NOT NULL,
      consumption_kwh numeric(12, 2) NOT NULL CHECK (consumption_kwh > 0),
      total_brl numeric(12, 2) NOT NULL CHECK (total_brl > 0),
      contracted_demand_kw numeric(10, 2) NOT NULL DEFAULT 0,
      voltage_group varchar(16) NOT NULL DEFAULT 'A4',
      period char(7) NOT NULL,
      tariff_flag varchar(32),
      tariff_modality varchar(64),
      file_key text,
      selected_proposal_id varchar(64),
      proposal_snapshot_json jsonb,
      consent_granted boolean NOT NULL DEFAULT false,
      opt_in_contact boolean NOT NULL DEFAULT false,
      email_notified boolean NOT NULL DEFAULT false,
      status varchar(32) NOT NULL DEFAULT 'received',
      stage varchar(64) NOT NULL DEFAULT 'Triagem',
      owner_name varchar(120) NOT NULL DEFAULT 'Backoffice Milet',
      has_blocker boolean NOT NULL DEFAULT false,
      pending_action text,
      attribution_json jsonb,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    ALTER TABLE public_intakes
      ADD COLUMN IF NOT EXISTS stage varchar(64) NOT NULL DEFAULT 'Triagem',
      ADD COLUMN IF NOT EXISTS owner_name varchar(120) NOT NULL DEFAULT 'Backoffice Milet',
      ADD COLUMN IF NOT EXISTS has_blocker boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS pending_action text,
      ADD COLUMN IF NOT EXISTS attribution_json jsonb;

    CREATE TABLE IF NOT EXISTS funnel_events (
      id bigserial PRIMARY KEY,
      event_name varchar(64) NOT NULL,
      visitor_id varchar(64) NOT NULL,
      variant varchar(8),
      metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
      occurred_at timestamptz NOT NULL DEFAULT now()
    );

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

    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
        CREATE TYPE user_role AS ENUM ('CONSUMIDOR', 'COMERCIALIZADORA', 'USINA', 'ADMIN');
      END IF;
    END
    $$;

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
  `);
  publicSchemaEnsured = true;
}

export async function runPostgresQuery<Row extends QueryResultRow = QueryResultRow>(
  text: string,
  values: readonly unknown[] = []
): Promise<QueryResult<Row> | null> {
  const pool = getPostgresPool();
  if (!pool) return null;
  await ensurePublicPersistenceSchema(pool);
  return pool.query<Row>(text, [...values]);
}

export function resetPostgresPoolForTest(): void {
  sharedPool = null;
  sharedPoolUrl = null;
  publicSchemaEnsured = false;
}
