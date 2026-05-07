-- WhatsApp Broadcast + Chat schema
-- Run in Supabase SQL editor.

-- Enums
DO $$ BEGIN
  CREATE TYPE wa_conversation_status AS ENUM ('OPEN','RESOLVED','BLOCKED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE wa_message_direction AS ENUM ('inbound','outbound');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE wa_message_status AS ENUM ('sent','delivered','read','failed');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE wa_template_status AS ENUM ('PENDING','APPROVED','REJECTED','PAUSED','DISABLED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE broadcast_status AS ENUM ('DRAFT','SCHEDULED','SENDING','COMPLETED','FAILED','CANCELLED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE recipient_status AS ENUM ('PENDING','SENT','DELIVERED','READ','FAILED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- App users (email + bcrypt password)
CREATE TABLE IF NOT EXISTS app_users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Conversations
CREATE TABLE IF NOT EXISTS whatsapp_conversations (
  id              TEXT PRIMARY KEY,
  contact_name    TEXT NOT NULL,
  contact_phone   TEXT NOT NULL UNIQUE,
  contact_avatar  TEXT,
  last_message    TEXT,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  unread_count    INT  NOT NULL DEFAULT 0,
  status          wa_conversation_status NOT NULL DEFAULT 'OPEN',
  agent_id        TEXT,
  tags            TEXT[] NOT NULL DEFAULT '{}',
  metadata        JSONB  NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_conversations_last_message_at_idx ON whatsapp_conversations (last_message_at DESC);
CREATE INDEX IF NOT EXISTS whatsapp_conversations_status_idx ON whatsapp_conversations (status);
CREATE INDEX IF NOT EXISTS whatsapp_conversations_agent_id_idx ON whatsapp_conversations (agent_id);

-- Messages
CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id               TEXT PRIMARY KEY,
  conversation_id  TEXT NOT NULL REFERENCES whatsapp_conversations(id) ON DELETE CASCADE,
  whatsapp_msg_id  TEXT UNIQUE,
  direction        wa_message_direction NOT NULL,
  sender_name      TEXT,
  body             TEXT,
  media_url        TEXT,
  media_type       TEXT,
  status           wa_message_status NOT NULL DEFAULT 'sent',
  is_read          BOOLEAN NOT NULL DEFAULT false,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_messages_conv_created_idx ON whatsapp_messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS whatsapp_messages_wamid_idx ON whatsapp_messages (whatsapp_msg_id);

-- Templates
CREATE TABLE IF NOT EXISTS whatsapp_templates (
  id                  TEXT PRIMARY KEY,
  meta_id             TEXT UNIQUE,
  name                TEXT NOT NULL UNIQUE,
  language            TEXT NOT NULL DEFAULT 'en',
  category            TEXT NOT NULL DEFAULT 'MARKETING',
  status              wa_template_status NOT NULL DEFAULT 'PENDING',
  body                TEXT NOT NULL,
  header              TEXT,
  header_type         TEXT,
  header_media_url    TEXT,
  header_media_handle TEXT,
  footer              TEXT,
  buttons             JSONB,
  variable_count      INT NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_templates_status_idx ON whatsapp_templates (status);

-- Broadcasts
CREATE TABLE IF NOT EXISTS broadcasts (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  template_id     TEXT REFERENCES whatsapp_templates(id),
  template_vars   JSONB NOT NULL DEFAULT '{}'::jsonb,
  status          broadcast_status NOT NULL DEFAULT 'DRAFT',
  total_count     INT NOT NULL DEFAULT 0,
  sent_count      INT NOT NULL DEFAULT 0,
  delivered_count INT NOT NULL DEFAULT 0,
  read_count      INT NOT NULL DEFAULT 0,
  failed_count    INT NOT NULL DEFAULT 0,
  scheduled_at    TIMESTAMPTZ,
  started_at      TIMESTAMPTZ,
  completed_at    TIMESTAMPTZ,
  created_by_id   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS broadcasts_status_scheduled_idx ON broadcasts (status, scheduled_at);

-- Recipients
CREATE TABLE IF NOT EXISTS broadcast_recipients (
  id              TEXT PRIMARY KEY,
  broadcast_id    TEXT NOT NULL REFERENCES broadcasts(id) ON DELETE CASCADE,
  phone           TEXT NOT NULL,
  contact_name    TEXT,
  status          recipient_status NOT NULL DEFAULT 'PENDING',
  whatsapp_msg_id TEXT,
  error           TEXT,
  sent_at         TIMESTAMPTZ,
  delivered_at    TIMESTAMPTZ,
  read_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS broadcast_recipients_b_status_idx ON broadcast_recipients (broadcast_id, status);
CREATE INDEX IF NOT EXISTS broadcast_recipients_wamid_idx ON broadcast_recipients (whatsapp_msg_id);

-- Quick replies
CREATE TABLE IF NOT EXISTS whatsapp_quick_replies (
  id          TEXT PRIMARY KEY,
  shortcut    TEXT NOT NULL,
  text        TEXT NOT NULL,
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Storage bucket: whatsapp_media (public, cache 31536000)
-- Run separately if not auto-created:
-- INSERT INTO storage.buckets (id, name, public) VALUES ('whatsapp_media', 'whatsapp_media', true)
-- ON CONFLICT (id) DO NOTHING;
