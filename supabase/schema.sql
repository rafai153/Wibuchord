-- wibuchord schema
-- Run this in Supabase SQL Editor (https://supabase.com/dashboard)

create table if not exists artists (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name_ja text not null,
  name_en text,
  ufret_url text,
  created_at timestamptz default now()
);

create table if not exists songs (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid references artists(id) on delete cascade,
  ufret_id text,
  slug text not null,
  title_ja text not null,
  title_en text,
  lyricist text,
  composer text,
  capo_default int default 0,
  chord_sheet jsonb not null default '[]'::jsonb,
  source text not null default 'ufret',
  source_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(artist_id, ufret_id),
  unique(artist_id, slug)
);

create index if not exists idx_songs_artist on songs(artist_id);
create index if not exists idx_songs_slug on songs(slug);
create index if not exists idx_songs_source on songs(source);

-- Allow public read (anon key)
alter table artists enable row level security;
alter table songs enable row level security;

create policy "Public read artists" on artists for select using (true);
create policy "Public read songs" on songs for select using (true);