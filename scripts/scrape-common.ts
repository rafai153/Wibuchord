import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { config as loadEnv } from 'dotenv'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { ChordRow, Segment } from '../src/lib/types'
import { encodeSourceRef, resolveSongSource } from '../src/lib/song-source'

loadEnv({ path: resolve(process.cwd(), '.env.local') })

export const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

export const CHORD_START = '\u0001'
export const CHORD_END = '\u0002'

export function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

type FetchTextOptions = {
  acceptLanguage?: string
  curlOnly?: boolean
  referer?: string
}

function fetchWithCurlOnce(url: string, options: FetchTextOptions): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const command = process.platform === 'win32' ? 'curl.exe' : 'curl'
    const args = [
      '-sS',
      '-L',
      '--compressed',
      '--max-time',
      '60',
      '-A',
      USER_AGENT,
      '-H',
      `Accept-Language: ${options.acceptLanguage ?? 'en-US,en;q=0.9'}`,
      '-H',
      'Accept: text/html,application/xhtml+xml',
      ...(options.referer ? ['-H', `Referer: ${options.referer}`] : []),
      '-w',
      '\n__HTTP_STATUS__%{http_code}',
      url,
    ]

    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const chunks: Buffer[] = []
    let stderr = ''

    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.on('error', (err) => reject(new Error(`curl failed for ${url}: ${err.message}`)))
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`curl exited with code ${code} for ${url}: ${stderr.trim()}`))
        return
      }
      const raw = Buffer.concat(chunks).toString('utf8')
      const marker = '\n__HTTP_STATUS__'
      const idx = raw.lastIndexOf(marker)
      const body = idx >= 0 ? raw.slice(0, idx) : raw
      const status = idx >= 0 ? Number.parseInt(raw.slice(idx + marker.length), 10) : 0
      if (!status || status < 200 || status >= 300) {
        reject(new Error(`HTTP ${status} for ${url}`))
        return
      }
      resolvePromise(body)
    })
  })
}

async function fetchWithCurl(url: string, options: FetchTextOptions): Promise<string> {
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fetchWithCurlOnce(url, options)
    } catch (err) {
      lastError = err
      if (attempt < 2) await sleep(1000 * (attempt + 1))
    }
  }
  throw lastError
}

export async function fetchText(url: string, options: FetchTextOptions = {}): Promise<string> {
  const acceptLanguage = options.acceptLanguage ?? 'en-US,en;q=0.9'

  if (!options.curlOnly) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': acceptLanguage,
          ...(options.referer ? { Referer: options.referer } : {}),
        },
        redirect: 'follow',
      })
      if (res.ok) return await res.text()
    } catch {
      // Fall back to curl below.
    }
  }

  return fetchWithCurl(url, options)
}

export function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')

  return base || 'song'
}

export function hasJapanese(text: string): boolean {
  return /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(text)
}

function normalizeSpaces(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

export function parseCapo(text: string): number {
  const match = text.match(
    /\bcapo(?:\s+(?:di|on|at))?(?:\s+fret)?\s*:?\s*(-?\d+)/i
  )
  if (!match) return 0
  const value = Number.parseInt(match[1], 10)
  return value > 0 ? value : 0
}

const CHORD_TOKEN_RE =
  /^[A-G][#b♭]?(?:(?:maj|min|m|M|dim|aug|sus|add|madd|°|o|\+)(?:\d{1,2})?(?:(?:[#b]|[+-])\d{1,2})?|(?:\d{1,2})(?:sus\d?|add\d+)?(?:(?:[#b]|[+-])\d{1,2})?)?(?:\/[A-G][#b♭]?|\/\d)?$/

const CHORD_NOISE_RE =
  /^(?:\|+|\/+|\\+|-+|–|—|~+|x\d+|\d+x|\(x?\d+\)|\[x?\d+\]|\*+|·+|\.+|,+|;+|:+|=+|N\.?C\.?)$/i

export function isChordToken(token: string): boolean {
  const t = token.trim()
  if (!t || CHORD_NOISE_RE.test(t)) return false
  return CHORD_TOKEN_RE.test(t)
}

export function normalizeChordName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, '')
    .replace(/min/gi, 'm')
    .replace(/M(?=\d|\/|$)/g, 'maj')
    .replace(/maj(?=$|\/)/, '')
    .replace(/(\d)b(?=\d)/g, '$1-')
    .replace(/(\d)#(?=\d)/g, '$1+')
}

export type ParsedChord = { name: string; column: number }

type ParsedLine = {
  raw: string
  text: string
  plainText: string
  chords: ParsedChord[]
  blank: boolean
}

function scanPlainPiece(
  piece: string,
  startColumn: number,
  detectUntaggedChords: boolean
): { visual: string; label: string; chords: ParsedChord[] } {
  if (!detectUntaggedChords) {
    return { visual: piece, label: piece, chords: [] }
  }

  const chords: ParsedChord[] = []
  let visual = ''
  let label = ''
  let lastIndex = 0
  const regex = /\S+/g
  let match: RegExpExecArray | null

  while ((match = regex.exec(piece)) !== null) {
    const gap = piece.slice(lastIndex, match.index)
    visual += gap
    label += gap
    const word = match[0]

    if (isChordToken(word)) {
      chords.push({
        name: normalizeChordName(word),
        column: startColumn + visual.length,
      })
      visual += word
      label += ' '
    } else {
      visual += word
      label += word
    }
    lastIndex = match.index + word.length
  }

  const tail = piece.slice(lastIndex)
  visual += tail
  label += tail

  return { visual, label, chords }
}

function parseMarkedLine(raw: string, detectUntaggedChords: boolean): ParsedLine {
  const chords: ParsedChord[] = []
  let visual = ''
  let label = ''
  let lastIndex = 0
  const markerRegex = new RegExp(`${CHORD_START}([^${CHORD_END}]*?)${CHORD_END}`, 'g')
  let match: RegExpExecArray | null

  while ((match = markerRegex.exec(raw)) !== null) {
    const piece = raw.slice(lastIndex, match.index)
    const scanned = scanPlainPiece(piece, visual.length, detectUntaggedChords)
    visual += scanned.visual
    label += scanned.label
    chords.push(...scanned.chords)

    const rawName = match[1].trim()
    if (rawName) {
      const name = normalizeChordName(rawName)
      if (name && isChordToken(name)) {
        chords.push({ name, column: visual.length })
      }
      visual += rawName
      label += ' '
    }

    lastIndex = match.index + match[0].length
  }

  const rest = raw.slice(lastIndex)
  const scannedRest = scanPlainPiece(rest, visual.length, detectUntaggedChords)
  visual += scannedRest.visual
  label += scannedRest.label
  chords.push(...scannedRest.chords)

  return {
    raw,
    text: visual,
    plainText: normalizeSpaces(label),
    chords,
    blank: raw.trim().length === 0,
  }
}

const SECTION_PREFIX_RE =
  /^(\s*(?:intro|verse|pre[- ]?chorus|chorus|bridge|interlude|instrumental|outro|solo|ending|end|reff|refrain|tab|part)\s*\d*\s*:\s*)/i

const SECTION_HEADING_RE =
  /^(?:\[[^\]]+\]|\{[^}]+\}|\{[^\]]+\]|\[[^}]+\}|\(?\[?(?:intro|verse|pre[- ]?chorus|chorus|bridge|interlude|instrumental|outro|solo|ending|end|reff|refrain|part)\b[^:]{0,30}:?\)?)$/i

function headingCore(text: string): string {
  return normalizeSpaces(text)
    .replace(/^:{2,}\s*/, '')
    .replace(/\s*:{2,}$/, '')
}

function isSectionHeading(text: string): boolean {
  const core = headingCore(text)
  return SECTION_HEADING_RE.test(core)
}

function isChordNoise(word: string): boolean {
  return CHORD_NOISE_RE.test(word)
}

function tryParsePlainChordLine(raw: string): ParsedLine | null {
  let rest = raw
  let labelPrefix = ''

  const prefixMatch = raw.match(SECTION_PREFIX_RE)
  if (prefixMatch) {
    labelPrefix = prefixMatch[1]
    rest = raw.slice(labelPrefix.length)
  }

  const words = [...rest.matchAll(/\S+/g)]
  if (words.length === 0) return null

  let chordCount = 0
  let nonNoiseCount = 0
  for (const m of words) {
    const word = m[0]
    if (isChordNoise(word)) continue
    nonNoiseCount++
    if (isChordToken(word)) {
      chordCount++
      continue
    }
    return null
  }

  if (chordCount === 0 || chordCount !== nonNoiseCount) return null

  const chords: ParsedChord[] = []
  for (const m of words) {
    const word = m[0]
    if (isChordNoise(word)) continue
    chords.push({
      name: normalizeChordName(word),
      column: labelPrefix.length + m.index,
    })
  }

  return {
    raw,
    text: raw,
    plainText: normalizeSpaces(labelPrefix),
    chords,
    blank: false,
  }
}

function isTablatureLine(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false
  if (/^[A-Ga-g]?[#b]?\s*\|[-\d|hpbx/~\\\s]{4,}/i.test(trimmed)) return true
  return /\|[-\d|hpbx/~\\\s]{4,}\|/.test(trimmed)
}

function isNoiseOnlyLine(text: string): boolean {
  const words = normalizeSpaces(text).split(' ').filter(Boolean)
  if (words.length === 0) return true
  return words.every((word) => isChordNoise(word))
}

function parseRawLines(lines: string[], detectUntaggedChords: boolean): ParsedLine[] {
  return lines.map((line) => {
    const raw = line.replace(/\r$/, '')
    if (raw.trim() === '') {
      return { raw, text: '', plainText: '', chords: [], blank: true }
    }
    if (raw.includes(CHORD_START)) {
      return parseMarkedLine(raw, detectUntaggedChords)
    }
    return tryParsePlainChordLine(raw) ?? parseMarkedLine(raw, false)
  })
}

function snapToWordBoundary(text: string, position: number): number {
  let pos = Math.max(0, Math.min(position, text.length))
  if (pos === 0 || pos >= text.length) return pos
  if (/\s/.test(text[pos]) || /\s/.test(text[pos - 1])) return pos

  while (pos > 0 && !/\s/.test(text[pos - 1])) pos--
  return pos
}

function buildLyricRowFromChords(chords: ParsedChord[], lyricText: string): ChordRow {
  const sorted = [...chords]
    .map((chord, index) => ({ ...chord, index }))
    .sort((a, b) => a.column - b.column || a.index - b.index)
    .filter((chord, index, arr) => {
      const prev = arr[index - 1]
      return !prev || prev.name !== chord.name || prev.column !== chord.column
    })

  const lyric = lyricText.replace(/\t/g, '    ').replace(/\r/g, '')
  const segments: Segment[] = []
  let cursor = 0

  for (const chord of sorted) {
    const pos = Math.max(cursor, snapToWordBoundary(lyric, chord.column))
    const before = lyric.slice(cursor, pos).replace(/\s+/g, ' ').trim()
    if (before) segments.push({ type: 'lyric', text: before })
    segments.push({ type: 'chord', name: chord.name })
    cursor = pos
  }

  const rest = lyric.slice(cursor).replace(/\s+/g, ' ').trim()
  if (rest) segments.push({ type: 'lyric', text: rest })

  return { segments }
}

function buildChordOnlyRow(chords: ParsedChord[], label: string): ChordRow {
  const segments: Segment[] = []
  const cleanLabel = normalizeSpaces(label).replace(/[\s\-–—]+$/, '')
  const isLabelLike =
    cleanLabel &&
    (isSectionHeading(cleanLabel) ||
      cleanLabel.endsWith(':') ||
      /^(?:intro|verse|pre[- ]?chorus|chorus|bridge|interlude|instrumental|outro|solo|ending|reff|refrain)\b/i.test(
        cleanLabel
      ))

  if (isLabelLike) segments.push({ type: 'lyric', text: cleanLabel })

  const deduped = chords.filter((chord, index, arr) => {
    const prev = arr[index - 1]
    return !prev || prev.name !== chord.name || prev.column !== chord.column
  })
  for (const chord of deduped) {
    segments.push({ type: 'chord', name: chord.name })
  }

  if (cleanLabel && !isLabelLike && !isNoiseOnlyLine(cleanLabel)) {
    segments.push({ type: 'lyric', text: cleanLabel })
  }

  return { segments }
}

export function parsePositionalSheet(
  lines: string[],
  options: { detectUntaggedChords?: boolean } = {}
): ChordRow[] {
  const parsed = parseRawLines(lines, options.detectUntaggedChords ?? false)

  const firstChordIndex = parsed.findIndex((line) => line.chords.length > 0)
  if (firstChordIndex === -1) return []

  let start = firstChordIndex
  for (let k = firstChordIndex - 1; k >= 0 && k >= firstChordIndex - 2; k--) {
    const prev = parsed[k]
    if (prev.blank) continue
    if (prev.chords.length === 0 && isSectionHeading(prev.text)) start = k
    break
  }

  const rows: ChordRow[] = []
  let i = start

  while (i < parsed.length) {
    const line = parsed[i]

    if (line.blank) {
      if (rows.length > 0 && rows[rows.length - 1].segments.length > 0) {
        rows.push({ segments: [] })
      }
      i++
      continue
    }

    if (isTablatureLine(line.text) || isTablatureLine(line.raw)) {
      i++
      continue
    }

    if (line.chords.length > 0) {
      const next = parsed[i + 1]
      const canPair =
        next &&
        !next.blank &&
        next.chords.length === 0 &&
        !isSectionHeading(next.text) &&
        !isTablatureLine(next.text) &&
        !isNoiseOnlyLine(next.text)

      if (canPair) {
        rows.push(buildLyricRowFromChords(line.chords, next.text))
        i += 2
      } else {
        rows.push(buildChordOnlyRow(line.chords, line.plainText))
        i++
      }
      continue
    }

    if (isNoiseOnlyLine(line.text)) {
      i++
      continue
    }

    const text = normalizeSpaces(line.text)
      .replace(/^\[(.+)\]$/, '$1')
      .replace(/^::\s*(.+?)\s*::$/, '$1')
    if (text) rows.push({ segments: [{ type: 'lyric', text }] })
    i++
  }

  while (rows.length > 0 && rows[rows.length - 1].segments.length === 0) rows.pop()
  return rows
}

export function stripTrailingSheetNoise(lines: string[]): string[] {
  const result: string[] = []
  for (const line of lines) {
    if (/^\s*var\s+d\s*=/.test(line)) break
    if (/^\s*<script/i.test(line)) break
    result.push(line)
  }
  return result
}

export function parseCliArgs(argv: string[]): { positional: string[]; limit: number | null } {
  const positional: string[] = []
  let limit: number | null = null

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--limit' || arg === '-l') {
      const value = Number.parseInt(argv[++i] ?? '', 10)
      if (Number.isFinite(value) && value > 0) limit = value
      continue
    }
    if (arg.startsWith('--limit=')) {
      const value = Number.parseInt(arg.slice('--limit='.length), 10)
      if (Number.isFinite(value) && value > 0) limit = value
      continue
    }
    if (arg.startsWith('-')) continue
    positional.push(arg)
  }

  return { positional, limit }
}

export function getSupabaseFromEnv(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) {
    console.error('Missing env. Copy .env.example to .env.local and fill Supabase credentials.')
    process.exit(1)
  }

  return createClient(url, key)
}

export async function ensureArtist(
  supabase: SupabaseClient,
  artist: { slug: string; name_ja: string; name_en: string | null; ufret_url?: string | null }
): Promise<{ id: string; slug: string }> {
  const { data: existing, error: selectError } = await supabase
    .from('artists')
    .select('id, slug')
    .eq('slug', artist.slug)
    .maybeSingle<{ id: string; slug: string }>()

  if (selectError) throw new Error(`Artist lookup failed: ${selectError.message}`)
  if (existing) return existing

  const { data, error } = await supabase
    .from('artists')
    .insert({
      slug: artist.slug,
      name_ja: artist.name_ja,
      name_en: artist.name_en,
      ufret_url: artist.ufret_url ?? null,
    })
    .select('id, slug')
    .single<{ id: string; slug: string }>()

  if (error) throw new Error(`Artist insert failed: ${error.message}`)
  return data
}

export function allocateUniqueSlug(title: string, used: Set<string>): string {
  const base = slugify(title)
  let slug = base
  let suffix = 2
  while (used.has(slug)) {
    slug = `${base}-${suffix}`
    suffix++
  }
  used.add(slug)
  return slug
}

export async function saveSourceSongs(
  supabase: SupabaseClient,
  artistId: string,
  source: string,
  songs: {
    slug: string
    title_ja: string
    title_romaji: string | null
    title_en: string | null
    lyricist: string | null
    composer: string | null
    capo_default: number
    chord_sheet: ChordRow[]
    source_url: string | null
  }[],
  options: { prune?: boolean } = {}
): Promise<{ saved: number; skipped: number }> {
  const { error: sourceProbeError } = await supabase.from('songs').select('source').limit(0)
  const hasSourceColumns = !sourceProbeError

  const { data: existingRows, error: existingError } = hasSourceColumns
    ? await supabase.from('songs').select('id, slug, source, ufret_id').eq('artist_id', artistId)
    : await supabase.from('songs').select('id, slug, ufret_id').eq('artist_id', artistId)

  if (existingError) {
    throw new Error(`Failed to load existing songs: ${existingError.message}`)
  }

  const existing = (existingRows ?? []) as {
    id: string
    slug: string
    source?: string | null
    ufret_id?: string | null
  }[]
  const existingBySlug = new Map(existing.map((row) => [row.slug, row]))
  const savedSlugs = new Set<string>()
  let saved = 0
  let skipped = 0

  for (const song of songs) {
    const conflict = existingBySlug.get(song.slug)
    const conflictSource = conflict ? resolveSongSource(conflict).source : null
    if (conflict && conflictSource && conflictSource !== source) {
      console.warn(
        `  ⚠ skipped ${song.title_ja}: slug "${song.slug}" already exists from ${conflictSource}`
      )
      skipped++
      continue
    }

    const base = {
      artist_id: artistId,
      slug: song.slug,
      title_ja: song.title_ja,
      title_romaji: song.title_romaji || null,
      title_en: song.title_en,
      lyricist: song.lyricist,
      composer: song.composer,
      capo_default: song.capo_default,
      chord_sheet: song.chord_sheet,
      updated_at: new Date().toISOString(),
    }

    const { error } = hasSourceColumns
      ? await supabase.from('songs').upsert(
          { ...base, source, source_url: song.source_url },
          { onConflict: 'artist_id,slug' }
        )
      : await supabase.from('songs').upsert(
          {
            ...base,
            ufret_id: encodeSourceRef({ source, source_url: song.source_url }),
          },
          { onConflict: 'artist_id,slug' }
        )

    if (error) throw new Error(`Upsert failed for ${song.title_ja}: ${error.message}`)
    savedSlugs.add(song.slug)
    saved++
    console.log(
      `  ✓ ${song.title_ja} (capo ${song.capo_default}, ${song.chord_sheet.length} rows) → /${song.slug}`
    )
  }

  const staleIds =
    options.prune === false
      ? []
      : existing
          .filter(
            (row) => resolveSongSource(row).source === source && !savedSlugs.has(row.slug)
          )
          .map((row) => row.id)

  if (staleIds.length > 0) {
    const { error: deleteError } = await supabase.from('songs').delete().in('id', staleIds)
    if (deleteError) throw new Error(`Cleanup failed: ${deleteError.message}`)
    console.log(`Removed ${staleIds.length} stale ${source} row(s)`)
  }

  return { saved, skipped }
}
