-- =============================================================================
-- REC Music — Schema Supabase (Por Dispositivo / IP + Favoritos + Progresso + Views)
-- Cole e execute este script no SQL Editor do seu projeto Supabase.
-- =============================================================================

-- 1. Perfis por dispositivo / conta WhatsApp
create table if not exists public.device_profiles (
  device_id text primary key,
  device_name text not null default 'Ouvinte REC Music',
  device_type text not null default 'Dispositivo',
  phone_number text not null default '',
  settings_json jsonb not null default '{}'::jsonb,
  ip_address text not null default '',
  user_agent text not null default '',
  total_listen_seconds bigint not null default 0,
  total_plays integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Migração segura para bancos já criados
alter table public.device_profiles
  add column if not exists phone_number text not null default '',
  add column if not exists settings_json jsonb not null default '{}'::jsonb;

-- 2. Louvores favoritados por dispositivo
create table if not exists public.device_favorites (
  device_id text not null references public.device_profiles(device_id) on delete cascade,
  slug text not null,
  title text,
  singer text,
  image_url text,
  created_at timestamptz not null default now(),
  primary key (device_id, slug)
);

-- 3. Progresso de reprodução ("Continue de onde parou") + Mais Ouvidos/Repetidos por dispositivo
create table if not exists public.device_listening_progress (
  device_id text not null references public.device_profiles(device_id) on delete cascade,
  slug text not null,
  title text,
  singer text,
  image_url text,
  position_sec double precision not null default 0,
  duration_sec double precision not null default 0,
  play_count integer not null default 1,
  listen_seconds bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (device_id, slug)
);

-- 4. Visualizações de cada louvor (acesso exclusivo do painel admin /criar)
create table if not exists public.worship_views (
  slug text primary key,
  view_count bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- Índices para consultas rápidas no CRM e no perfil do dispositivo
create index if not exists idx_device_profiles_updated on public.device_profiles(updated_at desc);
create index if not exists idx_device_profiles_ip on public.device_profiles(ip_address);
create index if not exists idx_device_favorites_device on public.device_favorites(device_id, created_at desc);
create index if not exists idx_device_progress_updated on public.device_listening_progress(device_id, updated_at desc);
create index if not exists idx_device_progress_plays on public.device_listening_progress(device_id, play_count desc);

-- Habilitar Row Level Security (RLS)
-- O servidor Next.js grava e lê via SUPABASE_SERVICE_ROLE_KEY em /api/device/sync e /api/admin/crm.
alter table public.device_profiles enable row level security;
alter table public.device_favorites enable row level security;
alter table public.device_listening_progress enable row level security;
alter table public.worship_views enable row level security;
