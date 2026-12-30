import * as cheerio from 'cheerio'
import { config as loadEnv } from 'dotenv'
import { resolve } from 'node:path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import Kuroshiro from 'kuroshiro'
import KuromojiAnalyzer from 'kuroshiro-analyzer-kuromoji'
import type { ChordRow, Segment } from '../src/lib/types'
import { withLyricRomaji } from './lyric-romaji'
import {
  assertChordSequence,
  assertSourceCapo,
  extractSheetChordNames,
} from './source-fidelity'

loadEnv({ path: resolve(process.cwd(), '.env.local') })

const UFRET_BASE = 'https://www.ufret.jp'

const ARTISTS = [
  {
    slug: 'yorushika',
    name_ja: 'ヨルシカ',
    name_en: 'Yorushika',
    ufret_url: `${UFRET_BASE}/artist.php?data=${encodeURIComponent('ヨルシカ')}`,
  },
  {
    slug: 'yoasobi',
    name_ja: 'YOASOBI',
    name_en: 'Yoasobi',
    ufret_url: `${UFRET_BASE}/artist.php?data=${encodeURIComponent('YOASOBI')}`,
  },
  {
    slug: 'zutomayo',
    name_ja: 'ずっと真夜中でいいのに。',
    name_en: 'ZUTOMAYO',
    ufret_url: `${UFRET_BASE}/artist.php?data=${encodeURIComponent('ずっと真夜中でいいのに。')}`,
  },
  {
    slug: 'mrs-green-apple',
    name_ja: 'Mrs. GREEN APPLE',
    name_en: 'MRS. GREEN APPLE',
    ufret_url: `${UFRET_BASE}/artist.php?data=${encodeURIComponent('Mrs. GREEN APPLE')}`,
  },
  {
    slug: 'back-number',
    name_ja: 'back number',
    name_en: 'back number',
    ufret_url: `${UFRET_BASE}/artist.php?data=${encodeURIComponent('back number')}`,
  },
]

const ARTIST_NAME_PATTERNS = [...new Set(ARTISTS.flatMap((artist) => [artist.name_ja, artist.name_en]))]

function cleanSongTitle(raw: string): string {
  let title = raw
  for (const name of ARTIST_NAME_PATTERNS) {
    title = title.split(name).join('')
  }
  return title
    .replace(/初心者ver/g, '')
    .replace(/動画プラス/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

async function getKuroshiro() {
  const kuroshiro = new Kuroshiro()
  await kuroshiro.init(new KuromojiAnalyzer({ dictPath: 'node_modules/kuromoji/dict' }))
  return kuroshiro
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept-Language': 'ja,en;q=0.8',
      Accept: 'text/html,application/xhtml+xml',
    },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return res.text()
}

type SongMeta = {
  ufret_id: string
  title_ja: string
  title_romaji: string
  capo_default: number
  lyricist: string | null
  composer: string | null
  chord_sheet: ChordRow[]
}

type SongCandidate = { ufret_id: string; priority: number }

function parseSongList(html: string): { title_ja: string; candidates: SongCandidate[] }[] {
  const $ = cheerio.load(html)
  const seen = new Map<string, SongCandidate[]>()

  $('a[href*="song.php?data="]').each((_, el) => {
    const href = $(el).attr('href') ?? ''
    const match = href.match(/song\.php\?data=(\d+)/)
    if (!match) return

    const ufret_id = match[1]
    const $link = $(el)
    const rawText = $link.text().replace(/\s+/g, ' ').trim()

    if (!rawText) return

    const item = $link.closest('.c-list__item')
    const isBeginner =
      rawText.includes('初心者ver') || item.hasClass('beginner-chord')
    const isNormal = item.hasClass('normal-chord')
    // Prefer the normal-chord entry over beginner/plus variants
    const priority = isNormal ? 0 : isBeginner ? 2 : 1

    const title = cleanSongTitle(rawText)

    if (!title) return

    const candidates = seen.get(title) ?? []
    if (!candidates.some((c) => c.ufret_id === ufret_id)) {
      candidates.push({ ufret_id, priority })
      candidates.sort((a, b) => a.priority - b.priority)
      seen.set(title, candidates)
    }
  })

  return [...seen.entries()].map(([title_ja, candidates]) => ({ title_ja, candidates }))
}

function decodeJsEscapes(input: string): string {
  return input.replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|r|n|t|\\|"|'|\/)/g, (_, esc: string) => {
    if (esc[0] === 'u' || esc[0] === 'x') {
      return String.fromCharCode(parseInt(esc.slice(1), 16))
    }
    switch (esc) {
      case 'r':
        return '\r'
      case 'n':
        return '\n'
      case 't':
        return '\t'
      default:
        return esc
    }
  })
}

function parseChordArray(raw: string): string[] {
  const trimmed = raw.trim()
  if (!trimmed) return []

  // The page embeds a JS array of JSON-compatible strings: ["[E]...", ...]
  try {
    const parsed = JSON.parse(`[${trimmed}]`)
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) {
      return parsed
    }
  } catch {
    // Fall back to manual tokenization below
  }

  const items: string[] = []
  let current = ''
  let inString = false

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]

    if (inString) {
      if (ch === '\\') {
        current += ch + (trimmed[++i] ?? '')
      } else if (ch === '"') {
        inString = false
        items.push(current)
        current = ''
      } else {
        current += ch
      }
      continue
    }

    if (ch === '"') {
      inString = true
      current = ''
    }
  }

  return items.map(decodeJsEscapes)
}

const NOTE_INDEX: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
}

const SHARP_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

function flatNotes(symbol: 'b' | '♭') {
  return ['C', `D${symbol}`, 'D', `E${symbol}`, 'E', 'F', `G${symbol}`, 'G', `A${symbol}`, 'A', `B${symbol}`, 'B']
}

export function transposeUfretChord(name: string, semitones: number): string {
  if (semitones === 0) return name

  return name
    .split('/')
    .map((part) => {
      if (/^N\.?C\.?$/i.test(part.trim())) return part
      const match = part.match(/^([A-G])([#♭b]?)(.*)$/)
      if (!match) return part

      const [, letter, accidental, suffix] = match
      const base = NOTE_INDEX[letter]
      const accidentalOffset = accidental === '#' ? 1 : accidental === '♭' || accidental === 'b' ? -1 : 0
      const noteIndex = (base + accidentalOffset + semitones + 120) % 12
      const useFlat = accidental === '♭' || accidental === 'b'
      const notes = useFlat ? flatNotes(accidental === '♭' ? '♭' : 'b') : SHARP_NOTES
      return `${notes[noteIndex]}${suffix}`
    })
    .join('/')
}

function transposeChordSheet(rows: ChordRow[], semitones: number): ChordRow[] {
  if (semitones === 0) return rows
  return rows.map((row) => ({
    segments: row.segments.map((segment) =>
      segment.type === 'chord'
        ? { ...segment, name: transposeUfretChord(segment.name, semitones) }
        : segment
    ),
  }))
}

function parseChordLine(line: string): ChordRow {
  const segments: Segment[] = []
  // Match chord markers [X] or lyric text runs (anything except [ and ])
  const pattern = /\[([^\]]+)\]|([^\[\]]+)/g

  let match: RegExpExecArray | null
  while ((match = pattern.exec(line)) !== null) {
    if (match[1]) {
      segments.push({ type: 'chord', name: match[1].trim() })
    } else if (match[2]) {
      const text = match[2]
        .replace(/　/g, ' ')
        .replace(/[\r\n]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      if (text) segments.push({ type: 'lyric', text })
    }
  }

  return { segments }
}

function parseRubyChords($: cheerio.CheerioAPI): ChordRow[] {
  const rows: ChordRow[] = []

  $('p.atfolhyds').each((_, el) => {
    const segments: Segment[] = []

    // Walk children in document order to keep chord/lyric interleaved (chord above its lyric)
    $(el)
      .children()
      .each((_, child) => {
        const $child = $(child)

        if ($child.is('ruby')) {
          const chord = $child.find('rt').text().trim()
          if (chord) segments.push({ type: 'chord', name: chord })
          return
        }

        if ($child.is('span.mejiowvnz')) {
          const text = $child.text().replace(/\s+/g, ' ').trim()
          if (text) segments.push({ type: 'lyric', text })
          return
        }

        // Fallback: handle nested structures (ruby inside span, etc.)
        $child.find('ruby').each((__, ruby) => {
          const chord = $(ruby).find('rt').text().trim()
          if (chord) segments.push({ type: 'chord', name: chord })
        })
        $child.find('span.mejiowvnz').each((__, span) => {
          const text = $(span).text().replace(/\s+/g, ' ').trim()
          if (text) segments.push({ type: 'lyric', text })
        })
      })

    if (segments.length > 0) rows.push({ segments })
  })

  return rows
}

export function parseSongPage(html: string, fallbackTitle: string, songId: string): SongMeta {
  const $ = cheerio.load(html)

  const title =
    cleanSongTitle(
      $('h1').first().text().trim()
        .replace(/\s*動画プラス\s*$/, '')
    ) || cleanSongTitle(fallbackTitle)

  const lyricist = $('.p-detail-head__lyrics span').first().text().trim() || null
  const composer = $('.p-detail-head__lyrics span').last().text().trim() || lyricist

  // U-Fret has separate key offset and capo controls.
  // Displayed chords are shifted by (key_scrollbar - key_capo) relative to the raw sheet.
  const keyMatch = html.match(/name="key_scrollbar"[\s\S]{0,400}?value="(-?\d+)"/)
  const capoMatch = html.match(/name="key_capo"[\s\S]{0,400}?value="(-?\d+)"/)
  const keyScrollbar = keyMatch ? parseInt(keyMatch[1], 10) : 0
  const keyCapo = capoMatch ? parseInt(capoMatch[1], 10) : 0
  const capo_default = keyCapo > 0 ? keyCapo : 0
  let keyOffset = keyScrollbar - keyCapo
  if (keyOffset < -12) keyOffset += 12

  const chordArrayMatch = html.match(/var\s+ufret_chord_datas\s*=\s*\[([\s\S]*?)\];/)
  let chord_sheet: ChordRow[] = []
  let sourceChordNames: string[] = []

  if (chordArrayMatch) {
    const items = parseChordArray(chordArrayMatch[1])
    sourceChordNames = items.flatMap((item) =>
      [...item.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1].trim()).filter(Boolean)
    )
    // Keep ALL rows including empty ones (spacer rows for chords-only lines)
    chord_sheet = items.map(parseChordLine)
  }

  if (chord_sheet.length === 0) {
    chord_sheet = parseRubyChords($)
    sourceChordNames = []
    $('p.atfolhyds rt').each((_, el) => {
      const chord = $(el).text().trim()
      if (chord) sourceChordNames.push(chord)
    })
  }

  if (chord_sheet.length === 0) {
    throw new Error(`No chord data found for ${title} (ID: ${songId})`)
  }

  chord_sheet = transposeChordSheet(chord_sheet, keyOffset)

  assertSourceCapo('ufret', capo_default)
  if (sourceChordNames.length > 0) {
    assertChordSequence(
      'ufret',
      sourceChordNames.map((name) => transposeUfretChord(name, keyOffset)),
      extractSheetChordNames(chord_sheet),
      `song ${songId} raw chords after keyOffset=${keyOffset}`
    )
  }

  return {
    ufret_id: songId || ($('a[href*="song.php?data="]').first().attr('href')?.match(/data=(\d+)/)?.[1] ?? ''),
    title_ja: title,
    title_romaji: '',
    capo_default,
    lyricist,
    composer,
    chord_sheet,
  }
}

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')

  return base || 'song'
}

async function upsertSong(
  supabase: SupabaseClient,
  artistId: string,
  meta: SongMeta,
  slug: string
) {
  const { error } = await supabase.from('songs').upsert(
    {
      artist_id: artistId,
      ufret_id: meta.ufret_id || null,
      slug,
      title_ja: meta.title_ja,
      title_romaji: meta.title_romaji || null,
      title_en: null,
      lyricist: meta.lyricist,
      composer: meta.composer,
      capo_default: meta.capo_default,
      chord_sheet: meta.chord_sheet,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'artist_id,ufret_id' }
  )

  if (error) throw new Error(`Upsert failed for ${meta.title_ja}: ${error.message}`)
  console.log(`  ✓ ${meta.title_ja} (capo ${meta.capo_default}, ${meta.chord_sheet.length} rows)`)
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) {
    console.error('Missing env. Copy .env.example to .env.local and fill Supabase credentials.')
    process.exit(1)
  }

  const supabase = createClient(url, key)
  const kuroshiro = await getKuroshiro()
  const lyricRomajiCache = new Map<string, string>()
  const onlyArtist = process.argv[2]?.toLowerCase()
  const artists = onlyArtist ? ARTISTS.filter((a) => a.slug === onlyArtist) : ARTISTS

  for (const artist of artists) {
    console.log(`\n=== Artist: ${artist.name_ja} (${artist.slug}) ===`)

    const { data: artistRow, error: artistError } = await supabase
      .from('artists')
      .upsert(
        {
          slug: artist.slug,
          name_ja: artist.name_ja,
          name_en: artist.name_en,
          ufret_url: artist.ufret_url,
        },
        { onConflict: 'slug' }
      )
      .select('id')
      .single<{ id: string }>()

    if (artistError) throw new Error(`Artist upsert failed: ${artistError.message}`)

    const html = await fetchHtml(artist.ufret_url!)
    const songs = parseSongList(html)
    console.log(`Found ${songs.length} unique songs`)

    const usedSlugs = new Set<string>()
    function uniqueSlug(title: string): string {
      const base = slugify(title)
      let slug = base
      let suffix = 2
      while (usedSlugs.has(slug)) {
        slug = `${base}-${suffix}`
        suffix++
      }
      usedSlugs.add(slug)
      return slug
    }

    // Fetch and parse everything first so a failed request never wipes existing data
    const parsed: { meta: SongMeta; slug: string }[] = []
    for (const song of songs) {
      let lastError: Error | null = null
      for (const candidate of song.candidates) {
        try {
          const songHtml = await fetchHtml(`${UFRET_BASE}/song.php?data=${candidate.ufret_id}`)
          const meta = parseSongPage(songHtml, song.title_ja, candidate.ufret_id)
          meta.ufret_id = candidate.ufret_id

          meta.title_romaji = await kuroshiro.convert(meta.title_ja, { to: 'romaji', mode: 'normal' })
          meta.chord_sheet = await withLyricRomaji(
            meta.chord_sheet,
            (text) => kuroshiro.convert(text, { to: 'romaji', mode: 'normal' }),
            lyricRomajiCache
          )

          parsed.push({ meta, slug: uniqueSlug(meta.title_ja) })
          lastError = null
          break
        } catch (err) {
          lastError = err as Error
        }
        await sleep(1200)
      }

      if (lastError) {
        console.warn(`  ⚠ skipped ${song.title_ja} (${song.candidates.map((c) => c.ufret_id).join(', ')}): ${lastError.message}`)
      }
      await sleep(1200)
    }

    // Replace stale rows (old beginner/plus-chord entries, old slugs) before upserting
    const { data: existingRows } = await supabase
      .from('songs')
      .select('id')
      .eq('artist_id', artistRow.id)

    const staleIds = (existingRows ?? []).map((row) => row.id as string)

    if (staleIds.length > 0) {
      const { error: deleteError } = await supabase.from('songs').delete().in('id', staleIds)
      if (deleteError) throw new Error(`Cleanup failed: ${deleteError.message}`)
      console.log(`Removed ${staleIds.length} stale row(s)`)
    }

    for (const { meta, slug } of parsed) {
      await upsertSong(supabase, artistRow.id, meta, slug)
    }

    console.log(`Updated ${parsed.length}/${songs.length} songs`)
  }

  console.log('\nDone.')
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}