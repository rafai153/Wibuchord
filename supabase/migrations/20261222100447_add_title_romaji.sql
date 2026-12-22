-- Add romaji title column for songs
alter table songs add column if not exists title_romaji text;

comment on column songs.title_romaji is 'Romanized title (romaji) for Japanese song titles';