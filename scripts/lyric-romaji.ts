import type { ChordRow, Segment } from '../src/lib/types'

export async function withLyricRomaji(
  rows: ChordRow[],
  convert: (text: string) => Promise<string>,
  cache: Map<string, string> = new Map()
): Promise<ChordRow[]> {
  const pending = new Set<string>()

  for (const row of rows) {
    for (const seg of row.segments) {
      if (seg.type === 'lyric' && !seg.romaji && !cache.has(seg.text)) {
        pending.add(seg.text)
      }
    }
  }

  for (const text of pending) {
    try {
      cache.set(text, await convert(text))
    } catch {
      cache.set(text, text)
    }
  }

  return rows.map((row) => ({
    segments: row.segments.map((seg): Segment => {
      if (seg.type !== 'lyric' || seg.romaji) return seg
      return { ...seg, romaji: cache.get(seg.text) ?? seg.text }
    }),
  }))
}
