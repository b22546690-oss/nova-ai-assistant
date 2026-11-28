# Nova AI Assistant

Nova is a React + Vite personal AI assistant with Supabase authentication and a server-side Gemini API integration.

## Stack
- React 18, Vite 6
- Supabase Auth and PostgreSQL
- Vercel serverless API routes
- Gemini text generation (server-side key storage)
- Installable PWA foundation

## Local development
1. Install Node.js 20+.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and fill in the Supabase URL and publishable/anon key.
4. Configure server-only variables in a local Vercel environment or deployment environment.
5. Run `npm run dev`.

## Required environment variables
| Variable | Exposure | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Browser | Supabase publishable/anon key; rely on RLS |
| `SUPABASE_URL` | Server only | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Privileged server database access |
| `ADMIN_EMAIL` | Server only | Admin account email allowlist |
| `KEY_ENCRYPTION_SECRET` | Server only | Encryption key material; use a high-entropy secret |
| `ALLOWED_ORIGIN` | Server only | Exact allowed browser origin, e.g. your deployed app origin |

Never commit `.env`, `.env.local`, service-role keys, Gemini API keys, or encryption secrets. Rotate any credential that has ever been committed or shared. Removing a file from the current branch does not erase it from Git history.

## Supabase setup
Apply the SQL migrations in `supabase/migrations` to the intended Supabase project. Keep RLS enabled. Server-only tables must not be made accessible to anonymous users.

## Deployment
- Import this repository into Vercel.
- Set the environment variables above in Vercel Project Settings.
- Set the build command to `npm run build` and output directory to `dist`.
- Deploy a preview from the feature branch first. Promote to production only after build, auth, API, and database checks pass.

## Current scope and limitations
The current voice interface uses browser speech recognition and speech synthesis; it is not a Gemini Live streaming voice implementation. The PWA service worker is a minimal install foundation, not a complete offline application. Conversation persistence, streaming, file ingestion, and production-grade usage metering require further implementation and verification.


## Multi-model and Developer API
Nova includes provider adapters for Gemini, OpenAI and Anthropic. Administrators configure provider credentials and add/enable exact provider model IDs in Admin Console. The initial catalogue seeds example model IDs as disabled until credentials are configured.

Customers can create and revoke Nova API keys in Developer Platform. Customer keys are shown once and stored as SHA-256 hashes. The OpenAI-compatible endpoints are:
- `GET /api/v1/models`
- `POST /api/v1/chat/completions`

See [Developer API documentation](docs/developer-api.md) for cURL examples. Usage events are recorded for visibility. Billing, prepaid credits, streaming and customer plan enforcement are not yet implemented.

## Database migrations
Apply migrations in filename order:
1. `supabase/migrations/0001_nova_core.sql`
2. `supabase/migrations/0002_ai_rate_limits.sql`
3. `supabase/migrations/0003_multi_model_api_platform.sql`

Do not run these against production until the Supabase project and existing schema have been backed up and reviewed.
