BEGIN;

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
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS public_intakes_created_idx ON public_intakes (created_at DESC);
CREATE INDEX IF NOT EXISTS public_intakes_distributor_idx ON public_intakes (distributor, voltage_group);

CREATE TABLE IF NOT EXISTS funnel_events (
  id bigserial PRIMARY KEY,
  event_name varchar(64) NOT NULL,
  visitor_id varchar(64) NOT NULL,
  variant varchar(8),
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS funnel_events_name_idx ON funnel_events (event_name, occurred_at DESC);
CREATE INDEX IF NOT EXISTS funnel_events_visitor_idx ON funnel_events (visitor_id);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'milet_app') THEN
    GRANT SELECT, INSERT, UPDATE ON public_intakes TO milet_app;
    GRANT SELECT, INSERT ON funnel_events TO milet_app;
    GRANT USAGE, SELECT ON SEQUENCE funnel_events_id_seq TO milet_app;
  END IF;
END
$$;

COMMIT;
