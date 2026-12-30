import { cacheLife, cacheTag } from 'next/cache'
import { getSupabase } from '@/lib/supabase'
import { fallbackArtists, fallbackSongs } from '@/lib/seed-data'
import type { Artist, ChordRow, Song, SongSearchItem, SongSuggestion } from '@/lib/types'
import { getChordNames } from '@/lib/similar'
import { resolveSongSource } from '@/lib/song-source'

function hasSupabase() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
}

export async function getArtists(): Promise<Artist[]> {
  'use cache'
  cacheLife('hours')
  cacheTag('artists')

  if (!hasSupabase()) return fallbackArtists

  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('artists')
    .select('id, slug, name_ja, name_en, ufret_url')
    .order('name_ja')

  if (error) throw new Error(`Failed to load artists: ${error.message}`)
  return (data ?? []) as Artist[]
}

export async function getArtistBySlug(slug: string): Promise<Artist | null> {
  'use cache'
  cacheLife('hours')
  cacheTag('artists')
  cacheTag(`artist:${slug}`)

  if (!hasSupabase()) return fallbackArtists.find((a) => a.slug === slug) ?? null

  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('artists')
    .select('id, slug, name_ja, name_en, ufret_url')
    .eq('slug', slug)
    .maybeSingle()

  if (error) throw new Error(`Failed to load artist: ${error.message}`)
  return (data as Artist | null) ?? null
}

export async function getSongsByArtistSlug(slug: string): Promise<
  { slug: string; title_ja: string; title_en: string | null; title_romaji: string | null; capo_default: number }[]
> {
  'use cache'
  cacheLife('hours')
  cacheTag('songs')
  cacheTag(`artist:${slug}`)

  if (!hasSupabase()) {
    return fallbackSongs
      .filter((s) => s.artist_slug === slug)
      .map((s) => ({ slug: s.slug, title_ja: s.title_ja, title_en: null, title_romaji: null, capo_default: 0 }))
  }

  const supabase = getSupabase()

  const { data: artist, error: artistError } = await supabase
    .from('artists')
    .select('id')
    .eq('slug', slug)
    .maybeSingle()

  if (artistError) throw new Error(`Failed to load artist: ${artistError.message}`)
  if (!artist) return []

  const { data, error } = await supabase
    .from('songs')
    .select('slug, title_ja, title_en, title_romaji, capo_default')
    .eq('artist_id', artist.id)
    .order('title_ja')

  if (error) throw new Error(`Failed to load songs: ${error.message}`)
  return (data ?? []) as { slug: string; title_ja: string; title_en: string | null; title_romaji: string | null; capo_default: number }[]
}

export async function getSongBySlug(
  artistSlug: string,
  songSlug: string
): Promise<(Song & { artist: Artist }) | null> {
  'use cache'
  cacheLife('hours')
  cacheTag('songs')
  cacheTag(`artist:${artistSlug}`)
  cacheTag(`song:${artistSlug}/${songSlug}`)

  if (!hasSupabase()) {
    const fallback = fallbackSongs.find((s) => s.artist_slug === artistSlug && s.slug === songSlug)
    if (!fallback) return null
    const artist = fallbackArtists.find((a) => a.slug === artistSlug)
    if (!artist) return null
    return {
      id: fallback.id,
      artist_id: artist.id,
      ufret_id: fallback.ufret_id,
      slug: fallback.slug,
      title_ja: fallback.title_ja,
      title_en: null,
      title_romaji: fallback.title_romaji ?? null,
      lyricist: fallback.lyricist,
      composer: fallback.composer,
      capo_default: fallback.capo_default,
      chord_sheet: fallback.chord_sheet,
      source: 'ufret',
      source_url: null,
      artist,
    }
  }

  const supabase = getSupabase()

  const { data: artist, error: artistError } = await supabase
    .from('artists')
    .select('id, slug, name_ja, name_en, ufret_url')
    .eq('slug', artistSlug)
    .maybeSingle()

  if (artistError) throw new Error(`Failed to load artist: ${artistError.message}`)
  if (!artist) return null

  const { data, error } = await supabase
    .from('songs')
    .select('*')
    .eq('artist_id', artist.id)
    .eq('slug', songSlug)
    .maybeSingle()

  if (error) throw new Error(`Failed to load song: ${error.message}`)
  if (!data) return null

  const song = data as unknown as Omit<Song, 'source' | 'source_url'> & {
    source?: string | null
    source_url?: string | null
  }
  return {
    ...song,
    ...resolveSongSource(song),
    artist: artist as Artist,
  }
}

export async function getAllSongsWithChords(): Promise<SongSuggestion[]> {
  'use cache'
  cacheLife('hours')
  cacheTag('songs')

  if (!hasSupabase()) {
    return fallbackSongs.map((song) => ({
      slug: song.slug,
      title_ja: song.title_ja,
      title_romaji: song.title_romaji ?? null,
      capo_default: song.capo_default,
      artist_slug: song.artist_slug,
      artist_name: fallbackArtists.find((a) => a.slug === song.artist_slug)?.name_ja ?? song.artist_slug,
      chords: getChordNames(song.chord_sheet),
    }))
  }

  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('songs')
    .select('slug, title_ja, title_romaji, capo_default, chord_sheet, artists!inner(slug, name_ja)')
    .order('title_ja')

  if (error) throw new Error(`Failed to load songs: ${error.message}`)

  return (data ?? []).map((row) => {
    const song = row as unknown as {
      slug: string
      title_ja: string
      title_romaji: string | null
      capo_default: number
      chord_sheet: ChordRow[]
      artists: { slug: string; name_ja: string }
    }
    return {
      slug: song.slug,
      title_ja: song.title_ja,
      title_romaji: song.title_romaji,
      capo_default: song.capo_default,
      artist_slug: song.artists.slug,
      artist_name: song.artists.name_ja,
      chords: getChordNames(song.chord_sheet),
    }
  })
}

export async function getSongsForSearch(): Promise<SongSearchItem[]> {
  'use cache'
  cacheLife('hours')
  cacheTag('songs')
  cacheTag('artists')

  if (!hasSupabase()) {
    return fallbackSongs.map((song) => ({
      slug: song.slug,
      title_ja: song.title_ja,
      title_en: null,
      title_romaji: song.title_romaji ?? null,
      capo_default: song.capo_default,
      artist_slug: song.artist_slug,
      artist_name: fallbackArtists.find((artist) => artist.slug === song.artist_slug)?.name_ja ?? song.artist_slug,
    }))
  }

  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('songs')
    .select('slug, title_ja, title_en, title_romaji, capo_default, artists!inner(slug, name_ja)')
    .order('title_ja')

  if (error) throw new Error(`Failed to load songs: ${error.message}`)

  return (data ?? []).map((row) => {
    const song = row as unknown as {
      slug: string
      title_ja: string
      title_en: string | null
      title_romaji: string | null
      capo_default: number
      artists: { slug: string; name_ja: string }
    }
    return {
      slug: song.slug,
      title_ja: song.title_ja,
      title_en: song.title_en,
      title_romaji: song.title_romaji,
      capo_default: song.capo_default,
      artist_slug: song.artists.slug,
      artist_name: song.artists.name_ja,
    }
  })
}

export async function getAllSongs(): Promise<{ artist_slug: string; slug: string; title_ja: string }[]> {
  'use cache'
  cacheLife('hours')
  cacheTag('songs')

  if (!hasSupabase()) {
    return fallbackSongs.map((s) => ({
      artist_slug: s.artist_slug,
      slug: s.slug,
      title_ja: s.title_ja,
    }))
  }

  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('songs')
    .select('slug, title_ja, artists!inner(slug)')
    .order('title_ja')

  if (error) throw new Error(`Failed to load songs: ${error.message}`)

  return (data ?? []).map((row) => {
    const r = row as unknown as { slug: string; title_ja: string; artists: { slug: string } }
    return {
      artist_slug: r.artists.slug,
      slug: r.slug,
      title_ja: r.title_ja,
    }
  })
}