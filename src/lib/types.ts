export type Segment =
  | { type: 'chord'; name: string }
  | { type: 'lyric'; text: string; romaji?: string }

export type ChordRow = {
  segments: Segment[]
}

export type Artist = {
  id: string
  slug: string
  name_ja: string
  name_en: string | null
  ufret_url: string | null
}

export type Song = {
  id: string
  artist_id: string
  ufret_id: string | null
  slug: string
  title_ja: string
  title_en: string | null
  title_romaji: string | null
  lyricist: string | null
  composer: string | null
  capo_default: number
  chord_sheet: ChordRow[]
  source: string
  source_url: string | null
}

export type SongListItem = {
  slug: string
  title_ja: string
  title_en: string | null
  title_romaji: string | null
  capo_default: number
}

export type SongSuggestion = {
  slug: string
  title_ja: string
  title_romaji: string | null
  capo_default: number
  artist_slug: string
  artist_name: string
  chords: string[]
}

export type SongSearchItem = {
  slug: string
  title_ja: string
  title_en: string | null
  title_romaji: string | null
  capo_default: number
  artist_slug: string
  artist_name: string
}