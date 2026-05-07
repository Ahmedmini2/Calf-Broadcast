# WhatsApp Broadcast & Chat

Next.js 16 (App Router) + Supabase (Postgres + Storage) + Pusher Channels + NextAuth v5.
Built on the Meta WhatsApp Cloud API v19.0.

Two features against one shared template table and one Meta number:

- **Broadcast** — pick an APPROVED template, fill variables, upload recipients, optionally schedule, send to many, track per-recipient delivery/read/failure.
- **Chat** — webhook ingests inbound messages → inbox UI with conversation list + thread + composer. Agents reply manually with text, media, or templates.

## Setup

1. **Install deps**

   ```bash
   npm install
   ```

2. **Provision Supabase**

   - Create a project at https://supabase.com.
   - Run `supabase/schema.sql` in the SQL editor.
   - Create a Storage bucket named `whatsapp_media` (public, cache-control 31536000).

3. **Create a Meta WhatsApp Cloud API app**

   - Note the App ID, WABA ID, Phone Number ID, and a long-lived system-user token.
   - Set the webhook URL to `https://<your-domain>/api/whatsapp/webhook` with verify token = `WHATSAPP_VERIFY_TOKEN`.
   - Subscribe to: `messages`, `message_status`.

4. **Create a Pusher Channels app** and grab the credentials.

5. **Copy `.env.example` → `.env.local`** and fill all variables.

6. **Run dev**

   ```bash
   npm run dev
   ```

7. **Deploy to Vercel.** `vercel.json` already declares the cron at `/api/cron/dispatch-broadcasts` (every minute). Vercel calls it with `Authorization: Bearer $CRON_SECRET`.

## End-to-end smoke test

See spec §14:

1. Sync templates (`/broadcast/templates` → "Sync from Meta").
2. Send a template from the chat composer.
3. Receive a text reply → conversation jumps to top with unread badge.
4. Receive an image → message appears immediately, image renders shortly after (`whatsapp:media_ready`).
5. Send a PDF from the composer.
6. Build a new template with IMAGE header + buttons → submit → wait for Meta APPROVED.
7. Schedule a broadcast for now+2min → cron dispatches → recipients flip to SENT, then DELIVERED/READ.
8. Add a bad number → that recipient flips to FAILED with error.
9. Double-click "Send now" → second click returns 400 (idempotency flip).

## Architecture

- `src/app/api/whatsapp/webhook/route.ts` — verify GET + ingest POST. Uses `after()` to return 200 quickly, processes inbound + statuses, kicks off async media re-host to Supabase Storage, and recomputes broadcast aggregates from `broadcast_recipients`.
- `src/app/api/whatsapp/conversations/**` — list, upsert, GET (marks read), PATCH, send text/media/template.
- `src/app/api/whatsapp/templates/**` — GET, POST submits to Meta, sync pulls from Meta, upload-header runs Supabase + Meta resumable upload in parallel.
- `src/app/api/whatsapp/broadcasts/**` — CRUD + idempotent send loop in `after()` with 60ms throttle and per-5-message aggregate refresh; mirrors outbound to chat inbox.
- `src/app/api/cron/dispatch-broadcasts/route.ts` — picks SCHEDULED broadcasts whose `scheduled_at <= now()` and fires their /send endpoints with `x-cron-secret`.
- Real-time: server triggers via `triggerPusherEvent`; client subscribes via `useRealtime`. Polling fallbacks at 30s/20s/3s.

## Auth

NextAuth v5 with a credentials provider (email + name only — replace with your IdP for production).
