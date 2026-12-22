import type { ChordRow, SongSuggestion } from '@/lib/types'

export function getChordNames(rows: ChordRow[]): string[] {
  const names = new Set<string>()
  for (const row of rows) {
    for (const seg of row.segments) {
      if (seg.type === 'chord' && seg.name.trim()) names.add(seg.name.trim())
    }
  }
  return [...names]
}

export type SimilarSong = {
  song: SongSuggestion
  shared: number
  score: number
  sameArtist: boolean
}

export function findSimilarSongs(
  current: { artist_slug: string; slug: string; chords: string[] },
  allSongs: SongSuggestion[],
  limit = 6
): SimilarSong[] {
  const currentChords = new Set(current.chords)

  const scored: SimilarSong[] = allSongs
    .filter((song) => !(song.artist_slug === current.artist_slug && song.slug === current.slug))
    .map((song) => {
      const shared = song.chords.filter((chord) => currentChords.has(chord)).length
      const union = new Set([...currentChords, ...song.chords]).size
      const sameArtist = song.artist_slug === current.artist_slug
      let score = union > 0 ? shared / union : 0
      if (sameArtist) score += 0.03
      return { song, shared, score, sameArtist }
    })
    .filter((item) => item.shared > 0 || item.sameArtist)

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.shared - a.shared ||
      a.song.title_ja.localeCompare(b.song.title_ja, 'ja')
  )

  return scored.slice(0, limit)
}
