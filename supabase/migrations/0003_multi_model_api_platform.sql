-- Nova multi-provider model registry and customer API platform.
alter table public.ai_api_keys
  add column if not exists provider text not null default 'gemini',
  add column if not exists base_url text;

create table if not exists public.ai_models (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  display_name text not null,
  provider text not null check (provider in ('gemini','openai','anthropic')),
  provider_model_id text not null,
  description text,
  context_window integer,
  input_price_per_million numeric(12,6) not null default 0,
  output_price_per_million numeric(12,6) not null default 0,
  active boolean not null default false,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_models_active_idx on public.ai_models(active, provider);

create table if not exists public.user_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  key_prefix text not null,
  key_hash text not null unique,
  last_used_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists user_api_keys_user_idx on public.user_api_keys(user_id, created_at desc);

create table if not exists public.api_usage (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  api_key_id uuid references public.user_api_keys(id) on delete set null,
  model_slug text not null,
  provider text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  status text not null check (status in ('success','error')),
  latency_ms integer,
  created_at timestamptz not null default now()
);
create index if not exists api_usage_user_created_idx on public.api_usage(user_id, created_at desc);
create index if not exists api_usage_key_created_idx on public.api_usage(api_key_id, created_at desc);

alter table public.ai_models enable row level security;
alter table public.user_api_keys enable row level security;
alter table public.api_usage enable row level security;

drop policy if exists "Users read active models" on public.ai_models;
create policy "Users read active models" on public.ai_models for select to authenticated using (active = true);
drop policy if exists "Users manage own API keys" on public.user_api_keys;
create policy "Users manage own API keys" on public.user_api_keys for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users read own API usage" on public.api_usage;
create policy "Users read own API usage" on public.api_usage for select to authenticated using (auth.uid() = user_id);

-- API key verification is performed server-side with a SHA-256 hash.
-- The raw Nova API key is returned once at creation and is never stored.

-- Starter catalogue entries are disabled until an administrator configures matching provider credentials.
insert into public.ai_models(slug,display_name,provider,provider_model_id,description,context_window,active,is_default)
values
 ('gemini-2-5-flash','Gemini 2.5 Flash','gemini','gemini-2.5-flash','Fast general-purpose Gemini model',1048576,false,false),
 ('gpt-4-1-mini','GPT-4.1 mini','openai','gpt-4.1-mini','Efficient OpenAI model for everyday tasks',1047576,false,false),
 ('claude-sonnet-4','Claude Sonnet 4','anthropic','claude-sonnet-4-20250514','Anthropic reasoning and writing model',200000,false,false)
on conflict (slug) do nothing;
