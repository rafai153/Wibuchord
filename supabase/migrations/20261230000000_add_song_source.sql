-- Track which chord source a song came from (u-Fret, Ultimate Guitar, ChordTela, ...)
alter table songs
  add column if not exists source text not null default 'ufret',
  add column if not exists source_url text;

create index if not exists idx_songs_source on songs(source);
