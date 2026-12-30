import * as cheerio from 'cheerio'
import Kuroshiro from 'kuroshiro'
import KuromojiAnalyzer from 'kuroshiro-analyzer-kuromoji'
import type { ChordRow } from '../src/lib/types'
import { withLyricRomaji } from './lyric-romaji'
import {
  CHORD_END,
  CHORD_START,
  allocateUniqueSlug,
  ensureArtist,
  fetchText,
  getSupabaseFromEnv,
  hasJapanese,
  isChordToken,
  normalizeChordName,
  parseCapo,
  parseCliArgs,
  parsePositionalSheet,
  saveSourceSongs,
  sleep,
  slugify,
} from './scrape-common'
import {
  assertChordSubsequence,
  assertSourceCapo,
  extractSheetChordNames,
} from './source-fidelity'

const BASE = 'https://www.ultimate-guitar.com'
const SOURCE = 'ultimate-guitar'
const DELAY_MS = Number.parseInt(process.env.SCRAPE_DELAY_MS ?? '', 10) || 800

const ARTISTS = [
  {
    slug: 'coldplay',
    name_ja: 'Coldplay',
    name_en: 'Coldplay',
    ug_query: 'Coldplay',
  },
]

type ArtistConfig = {
  slug: string
  name_ja: string
  name_en: string
  ug_query: string
  ug_artist_url?: string
}

type TabEntry = {
  id?: number
  song_name?: string
  tab_url?: string
  type?: string
  version?: number
  votes?: number
  rating?: number
  tab_access_type?: string
  artist_name?: string
}

type TabCandidate = {
  id: string
  title: string
  tabUrl: string
  votes: number
  rating: number
  version: number
}

type SearchResult = {
  type?: string
  artist_name?: string
  artist_url?: string
  tab_url?: string
}

type UgStoreData = {
  results?: SearchResult[]
  pagination?: { pages?: unknown[] }
  other_tabs?: TabEntry[]
  tab?: {
    id?: number
    song_name?: string
    artist_name?: string
    type?: string
    tab_url?: string
    artist_url?: string
  }
  tab_view?: {
    wiki_tab?: { content?: string }
    meta?: { capo?: number }
  }
}

function humanizeSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function resolveArtists(positional: string[]): ArtistConfig[] {
  if (positional.length === 0) return ARTISTS

  return positional.map((input) => {
    const lower = input.toLowerCase()
    const configured = ARTISTS.find((artist) => artist.slug === lower)
    if (configured) return configured

    if (/^https?:\/\//i.test(input)) {
      const url = new URL(input)
      if (url.hostname.endsWith('ultimate-guitar.com')) {
        const artistPath = `${url.pathname}${url.search}`.replace(/^\/artist\//, '')
        const slugPart = artistPath.replace(/[?_].*$/, '').replace(/_\d+$/, '') || 'artist'
        const name = humanizeSlug(slugPart)
        return {
          slug: slugify(slugPart),
          name_ja: name,
          name_en: name,
          ug_query: name,
          ug_artist_url: url.href,
        }
      }
    }

    return {
      slug: slugify(input),
      name_ja: input,
      name_en: input,
      ug_query: input,
    }
  })
}

function parseStore(html: string): UgStoreData {
  const $ = cheerio.load(html)
  const attr = $('div.js-store').first().attr('data-content')
  if (!attr) throw new Error('Missing Ultimate Guitar page data')
  const parsed = JSON.parse(attr) as { store?: { page?: { data?: unknown } } }
  const data = parsed.store?.page?.data
  if (!data) throw new Error('Missing Ultimate Guitar store.page.data')
  return data as UgStoreData
}

function normalizeArtistUrl(href: string): string {
  if (/^https?:\/\//i.test(href)) return href
  return `${BASE}${href.startsWith('/') ? '' : '/'}${href}`
}

export async function resolveArtistUrl(artist: ArtistConfig): Promise<string> {
  if (artist.ug_artist_url) return artist.ug_artist_url

  const searchUrl = `${BASE}/search.php?search_type=title&value=${encodeURIComponent(artist.ug_query)}`
  const data = parseStore(await fetchText(searchUrl, { acceptLanguage: 'en-US,en;q=0.9' }))
  const results = data.results ?? []
  const artistLower = artist.ug_query.trim().toLowerCase()

  const usable = results.filter((r) => r.artist_url && !r.tab_url?.includes('/pro/') && r.type !== 'Pro')
  const exact = usable.find((r) => (r.artist_name ?? '').trim().toLowerCase() === artistLower)
  const matched = exact ?? usable.find((r) => (r.artist_name ?? '').toLowerCase().includes(artistLower))
  if (!matched?.artist_url) {
    throw new Error(`Could not resolve Ultimate Guitar artist: ${artist.ug_query}`)
  }
  return normalizeArtistUrl(matched.artist_url)
}

function tabScore(entry: Pick<TabEntry, 'votes' | 'rating' | 'version'>): number {
  return (entry.votes ?? 0) * 100 + (entry.rating ?? 0) + (entry.version ?? 0) * 0.0001
}

function normalizeTitleKey(title: string): string {
  return title.toLowerCase().replace(/\s+/g, ' ').trim()
}

function buildArtistPageUrl(artistUrl: string, page: number): string {
  const url = new URL(artistUrl)
  url.searchParams.set('filter', 'chords')
  if (page > 1) url.searchParams.set('page', String(page))
  else url.searchParams.delete('page')
  return url.href
}

export async function collectChordTabs(artistUrl: string): Promise<TabCandidate[]> {
  const candidatesByTitle = new Map<string, TabCandidate[]>()
  let totalPages = 1
  let page = 1

  while (page <= totalPages && page <= 100) {
    const url = buildArtistPageUrl(artistUrl, page)
    const data = parseStore(await fetchText(url, { acceptLanguage: 'en-US,en;q=0.9' }))
    if (page === 1) {
      totalPages = Math.max(1, Number(data.pagination?.pages?.length ?? 1))
    }

    const entries = data.other_tabs ?? []
    for (const entry of entries) {
      if (!entry || entry.type !== 'Chords') continue
      if (!entry.tab_url || !entry.song_name || !entry.id) continue
      if (entry.tab_url.includes('/pro/') || entry.tab_access_type === 'pro') continue

      const title = entry.song_name.replace(/\s+/g, ' ').trim()
      if (!title) continue
      const key = normalizeTitleKey(title)
      const list = candidatesByTitle.get(key) ?? []
      if (!list.some((c) => c.id === String(entry.id))) {
        list.push({
          id: String(entry.id),
          title,
          tabUrl: entry.tab_url,
          votes: Number(entry.votes ?? 0),
          rating: Number(entry.rating ?? 0),
          version: Number(entry.version ?? 0),
        })
      }
      candidatesByTitle.set(key, list)
    }

    page++
    if (page <= totalPages) await sleep(DELAY_MS)
  }

  return [...candidatesByTitle.values()].map((list) =>
    [...list].sort((a, b) => {
      const scoreDiff = tabScore(b) - tabScore(a)
      if (scoreDiff !== 0) return scoreDiff
      return b.version - a.version
    })[0]
  )
}

const SECTION_START_RE =
  /^\s*(?::{2,}\s*|[\[{(]?\s*)(?:intro|verse|pre[- ]?chorus|chorus|bridge|interlude|instrumental|outro|solo|ending|reff|refrain)\b/i

export function prepareUgLines(content: string): string[] {
  const normalized = content
    .replace(/\[ch\]([\s\S]*?)\[\/ch\]/gi, (_, chord: string) => `${CHORD_START}${chord}${CHORD_END}`)
    .replace(/\[\/?tab\]/gi, '')
    .replace(/\[br\]/gi, '\n')
    .replace(/\r\n?/g, '\n')

  const rawLines = normalized.split('\n')

  const firstSectionIndex = rawLines.findIndex((line) => SECTION_START_RE.test(line))
  const firstChordIndex = rawLines.findIndex(
    (line) => line.includes(CHORD_START) || line.trim().length > 0
  )

  let startIndex = 0
  if (firstSectionIndex >= 0) {
    startIndex = firstSectionIndex
  } else if (firstChordIndex >= 0) {
    startIndex = firstChordIndex
  }

  const lines = rawLines.slice(startIndex)
  const filtered: string[] = []
  let skippingNoteBlock = false

  for (const line of lines) {
    const trimmed = line.trim()
    if (skippingNoteBlock) {
      if (trimmed === '') {
        skippingNoteBlock = false
        filtered.push(line)
      }
      continue
    }
    if (/^Notes?\s*:/i.test(trimmed)) {
      skippingNoteBlock = true
      continue
    }
    if (
      /^(?:Band|Song|Album|Words[^:]{0,20}|Music|From|E-?mail|Standard Tuning|Tuning|Chords Used|Tabbed|Transcribed|Composer|Lyricist|Copyright|Visit|Submit|Corrections?)\s*:/i.test(
        trimmed
      )
    ) {
      continue
    }
    filtered.push(line)
  }

  return filtered
}

export function parseUltimateGuitarContent(content: string): ChordRow[] {
  const lines = prepareUgLines(content)
  const markedChords = [
    ...lines
      .join('\n')
      .matchAll(new RegExp(`${CHORD_START}([^${CHORD_END}]*)${CHORD_END}`, 'g')),
  ]
    .map((match) => normalizeChordName(match[1]))
    .filter((name) => name && isChordToken(name))
  const rows = parsePositionalSheet(lines, { detectUntaggedChords: true })
  const chordCount = rows.reduce(
    (count, row) => count + row.segments.filter((seg) => seg.type === 'chord').length,
    0
  )
  if (chordCount === 0) throw new Error('No chords found in Ultimate Guitar tab')
  assertChordSubsequence(
    'ultimate-guitar',
    markedChords,
    extractSheetChordNames(rows),
    'tagged chords vs parsed sheet'
  )
  return rows
}

export function parseUltimateGuitarSongPage(html: string) {
  const data = parseStore(html)
  const tab = data.tab
  const tabView = data.tab_view

  const content = tabView?.wiki_tab?.content
  if (!tab || !tab.song_name || !content) throw new Error('Missing Ultimate Guitar tab content')

  const title = tab.song_name.replace(/\s+/g, ' ').trim()
  const rows = parseUltimateGuitarContent(content)
  const metaCapo = Number(tabView?.meta?.capo)
  const capo = assertSourceCapo(
    'ultimate-guitar',
    Number.isFinite(metaCapo) && metaCapo > 0 ? metaCapo : parseCapo(content)
  )

  return {
    title,
    artistName: (tab.artist_name ?? '').trim(),
    type: tab.type ?? '',
    tabUrl: tab.tab_url ?? '',
    rows,
    capo,
  }
}

async function getKuroshiro() {
  const kuroshiro = new Kuroshiro()
  await kuroshiro.init(new KuromojiAnalyzer({ dictPath: 'node_modules/kuromoji/dict' }))
  return kuroshiro
}

async function main() {
  const { positional, limit } = parseCliArgs(process.argv.slice(2))
  const artists = resolveArtists(positional)
  const supabase = getSupabaseFromEnv()

  let kuroshiroPromise: Promise<Kuroshiro> | null = null
  function kuroshiro() {
    kuroshiroPromise ??= getKuroshiro()
    return kuroshiroPromise
  }
  const lyricRomajiCache = new Map<string, string>()

  for (const artist of artists) {
    console.log(`\n=== Ultimate Guitar artist: ${artist.name_ja} (${artist.slug}) ===`)

    const artistUrl = await resolveArtistUrl(artist)
    console.log(`Artist page: ${artistUrl}`)
    const artistRow = await ensureArtist(supabase, {
      slug: artist.slug,
      name_ja: artist.name_ja,
      name_en: artist.name_en,
    })

    const candidates = await collectChordTabs(artistUrl)
    console.log(`Found ${candidates.length} unique chord songs`)

    const selected = limit ? candidates.slice(0, limit) : candidates
    const parsed: {
      slug: string
      title_ja: string
      title_romaji: string | null
      title_en: string | null
      lyricist: string | null
      composer: string | null
      capo_default: number
      chord_sheet: ChordRow[]
      source_url: string
    }[] = []
    const usedSlugs = new Set<string>()

    for (const candidate of selected) {
      let lastError: Error | null = null
      try {
        const html = await fetchText(candidate.tabUrl, { acceptLanguage: 'en-US,en;q=0.9' })
        const page = parseUltimateGuitarSongPage(html)
        const title = page.title || candidate.title

        let titleRomaji: string | null = null
        let chordSheet = page.rows
        const lyricText = page.rows
          .flatMap((row) => row.segments)
          .filter((seg): seg is Extract<typeof seg, { type: 'lyric' }> => seg.type === 'lyric')
          .map((seg) => seg.text)
          .join('\n')

        if (hasJapanese(title) || hasJapanese(lyricText)) {
          const kuro = await kuroshiro()
          if (hasJapanese(title)) {
            titleRomaji = await kuro.convert(title, { to: 'romaji', mode: 'normal' })
          }
          if (hasJapanese(lyricText)) {
            chordSheet = await withLyricRomaji(
              chordSheet,
              (text) => kuro.convert(text, { to: 'romaji', mode: 'normal' }),
              lyricRomajiCache
            )
          }
        }

        parsed.push({
          slug: allocateUniqueSlug(title, usedSlugs),
          title_ja: title,
          title_romaji: titleRomaji,
          title_en: null,
          lyricist: null,
          composer: null,
          capo_default: page.capo,
          chord_sheet: chordSheet,
          source_url: page.tabUrl || candidate.tabUrl,
        })
      } catch (err) {
        lastError = err as Error
      }

      if (lastError) {
        console.warn(`  ⚠ skipped ${candidate.title} (${candidate.tabUrl}): ${lastError.message}`)
      }
      await sleep(DELAY_MS)
    }

    if (parsed.length === 0) throw new Error(`No songs parsed for ${artist.name_ja}`)
    console.log(`Parsed ${parsed.length}/${selected.length} songs`)

    const { saved, skipped } = await saveSourceSongs(supabase, artistRow.id, SOURCE, parsed, {
      prune: !limit,
    })
    console.log(`Updated ${saved}${skipped ? `, skipped ${skipped}` : ''} songs`)
  }

  console.log('\nDone.')
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
