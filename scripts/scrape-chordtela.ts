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
  parseCapo,
  parseCliArgs,
  normalizeChordName,
  parsePositionalSheet,
  saveSourceSongs,
  sleep,
  slugify,
  stripTrailingSheetNoise,
} from './scrape-common'
import {
  assertChordSequence,
  assertSourceCapo,
  extractSheetChordNames,
} from './source-fidelity'

const BASE = 'https://www.chordtela.com'
const SOURCE = 'chordtela'
const DELAY_MS = Number.parseInt(process.env.SCRAPE_DELAY_MS ?? '', 10) || 800

const ARTISTS = [
  {
    slug: 'wali',
    name_ja: 'Wali',
    name_en: 'Wali',
    chordtela_slug: 'wali',
  },
  {
    slug: 'ada-band',
    name_ja: 'Ada Band',
    name_en: 'Ada Band',
    chordtela_slug: 'ada-band',
  },
]

type ArtistConfig = (typeof ARTISTS)[number]

type SongEntry = {
  title: string
  url: string
  sourceSlug: string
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
    const configured = ARTISTS.find(
      (artist) => artist.slug === lower || artist.chordtela_slug === lower
    )
    if (configured) return configured

    if (/^https?:\/\//i.test(input)) {
      const url = new URL(input)
      const parts = url.pathname.split('/').filter(Boolean)
      const chordIndex = parts.indexOf('chord')
      const chordtelaSlug =
        chordIndex >= 0 && parts[chordIndex + 1] ? parts[chordIndex + 1] : parts[parts.length - 1]
      const decodedSlug = decodeURIComponent(chordtelaSlug || 'artist')
      const name = humanizeSlug(decodedSlug)
      return {
        slug: slugify(decodedSlug),
        name_ja: name,
        name_en: name,
        chordtela_slug: decodedSlug,
      }
    }

    return {
      slug: slugify(input),
      name_ja: input,
      name_en: input,
      chordtela_slug: slugify(input),
    }
  })
}

export function parseArtistPage(html: string, artistName: string) {
  const $ = cheerio.load(html)
  const entries: SongEntry[] = []
  const seenUrls = new Set<string>()
  const artistLower = artistName.toLowerCase()

  const $links = $('ul.archive-list a[href]')
  const anchors = $links.length > 0 ? $links : $('a[href]')

  anchors.each((_, el) => {
    const href = $(el).attr('href') ?? ''
    if (!/\/20\d{2}\/\d{2}\/.+\.html$/.test(href)) return

    let url: URL
    try {
      url = new URL(href, BASE)
    } catch {
      return
    }
    if (!url.hostname.endsWith('chordtela.com')) return
    if (seenUrls.has(url.href)) return

    const rawTitle = ($(el).attr('title') ?? $(el).text()).replace(/\s+/g, ' ').trim()
    if (!rawTitle) return

    const parts = rawTitle.split(/\s+-\s+/)
    const firstPart = (parts[0] ?? rawTitle).replace(/^Kunci Gitar\s+/i, '').trim()
    const restParts = parts.slice(1).join(' - ').trim()
    const firstOwnerLower = firstPart.toLowerCase()
    const restOwnerLower = restParts.toLowerCase()
    const firstIsOwner =
      firstOwnerLower === artistLower || firstOwnerLower.startsWith(`${artistLower} `)
    const restIsOwner =
      restOwnerLower === artistLower || restOwnerLower.startsWith(`${artistLower} `)

    if (!firstIsOwner && !restIsOwner) return

    let title = firstIsOwner && parts.length > 1 ? restParts : firstPart
    title = title
      .replace(/^Kunci Gitar\s+/i, '')
      .replace(/\s*\(Chord Dasar\)\s*$/i, '')
      .replace(/\s+Chord Dasar\s*$/i, '')
      .replace(/^Chord\s+/i, '')
      .replace(/\s+/g, ' ')
      .trim()

    if (!title) return

    seenUrls.add(url.href)
    entries.push({ title, url: url.href, sourceSlug: url.pathname.replace(/^\/|\/$/g, '') })
  })

  const nextHref =
    $('link[rel="next"]').attr('href') ?? $('a[rel="next"]').attr('href') ?? null
  let nextUrl: string | null = null
  if (nextHref) {
    try {
      nextUrl = new URL(nextHref, BASE).href
    } catch {
      nextUrl = null
    }
  }

  return { entries, nextUrl }
}

export async function collectArtistSongs(artist: ArtistConfig): Promise<SongEntry[]> {
  const entries: SongEntry[] = []
  const seen = new Set<string>()
  const visitedPages = new Set<string>()
  let nextUrl: string | null = `${BASE}/chord/${artist.chordtela_slug}`

  while (nextUrl && !visitedPages.has(nextUrl) && visitedPages.size < 100) {
    visitedPages.add(nextUrl)
    const html = await fetchText(nextUrl, {
      curlOnly: true,
      acceptLanguage: 'id,en;q=0.8',
    })
    const page = parseArtistPage(html, artist.name_ja)
    for (const entry of page.entries) {
      if (seen.has(entry.url)) continue
      seen.add(entry.url)
      entries.push(entry)
    }
    nextUrl = page.nextUrl
    if (nextUrl) await sleep(DELAY_MS)
  }

  return entries
}

function extractSheetText(sheetHtml: string, collapseBlankLines: boolean): string {
  const $ = cheerio.load(sheetHtml)
  $('script, style').remove()
  $('br').replaceWith('\n')
  $('.tbi-tooltip, a.chord').each((_, el) => {
    const chord = $(el).text().replace(/\s+/g, ' ').trim()
    if (chord) $(el).replaceWith(`${CHORD_START}${chord}${CHORD_END}`)
  })
  const raw = $('body').text().replace(/\r\n?/g, '\n')
  if (!collapseBlankLines) return raw
  return raw
    .replace(/\n(?:[ \t\u00a0]*\n)+/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^[\t ]+/, '').replace(/[\t ]+$/, ''))
    .join('\n')
}

export function parseChordTelaSongPage(html: string): { rows: ChordRow[]; capo: number } {
  const $ = cheerio.load(html)
  const fullText = $('.post-body').text()
  const metaDescription = $('meta[name="description"]').attr('content') ?? ''
  const capo = parseCapo(fullText) || parseCapo(metaDescription)

  const $pre = $('.post-body pre').first().length
    ? $('.post-body pre').first()
    : $('.entry-content pre').first()
  const $box = $('.post-body .telabox').first().length
    ? $('.post-body .telabox').first()
    : $('.telabox').first()
  const $sheet = $pre.length ? $pre : $box
  if ($sheet.length === 0) throw new Error('No chord sheet block found')

  const rawText = extractSheetText($sheet.toString(), $pre.length === 0)
  const markedChords = [
    ...rawText.matchAll(new RegExp(`${CHORD_START}([^${CHORD_END}]*)${CHORD_END}`, 'g')),
  ]
    .map((match) => normalizeChordName(match[1]))
    .filter(Boolean)
  let lines = stripTrailingSheetNoise(rawText.split('\n'))
  lines = lines.filter((line) => {
    const trimmed = line.trim()
    if (!trimmed) return true
    if (/^\s*(?:capo\b|tanpa capo|no capo)/i.test(trimmed)) return false
    if (/^\[{2,}[^\]]*\]{2,}$/.test(trimmed)) return false
    return true
  })

  const rows = parsePositionalSheet(lines)
  const chordCount = rows.reduce(
    (count, row) => count + row.segments.filter((seg) => seg.type === 'chord').length,
    0
  )
  if (chordCount === 0) throw new Error('No chords found in ChordTela sheet')

  assertSourceCapo('chordtela', capo)
  assertChordSequence(
    'chordtela',
    markedChords,
    extractSheetChordNames(rows),
    'chord sheet vs source markers'
  )

  return { rows, capo }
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
    console.log(`\n=== ChordTela artist: ${artist.name_ja} (${artist.slug}) ===`)

    const artistRow = await ensureArtist(supabase, {
      slug: artist.slug,
      name_ja: artist.name_ja,
      name_en: artist.name_en,
    })

    const entries = await collectArtistSongs(artist)
    console.log(`Found ${entries.length} songs`)
    if (entries.length === 0) throw new Error(`No songs found for ChordTela artist ${artist.chordtela_slug}`)

    const selected = limit ? entries.slice(0, limit) : entries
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

    for (const entry of selected) {
      try {
        const html = await fetchText(entry.url, {
          curlOnly: true,
          acceptLanguage: 'id,en;q=0.8',
        })
        const { rows, capo } = parseChordTelaSongPage(html)

        let titleRomaji: string | null = null
        let chordSheet = rows
        const lyricText = rows
          .flatMap((row) => row.segments)
          .filter((seg): seg is Extract<typeof seg, { type: 'lyric' }> => seg.type === 'lyric')
          .map((seg) => seg.text)
          .join('\n')

        if (hasJapanese(entry.title) || hasJapanese(lyricText)) {
          const kuro = await kuroshiro()
          if (hasJapanese(entry.title)) {
            titleRomaji = await kuro.convert(entry.title, { to: 'romaji', mode: 'normal' })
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
          slug: allocateUniqueSlug(entry.title, usedSlugs),
          title_ja: entry.title,
          title_romaji: titleRomaji,
          title_en: null,
          lyricist: null,
          composer: null,
          capo_default: capo,
          chord_sheet: chordSheet,
          source_url: entry.url,
        })
      } catch (err) {
        console.warn(`  ⚠ skipped ${entry.title} (${entry.url}): ${(err as Error).message}`)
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
