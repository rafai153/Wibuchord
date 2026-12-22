import { config as loadEnv } from 'dotenv'
import { resolve } from 'node:path'
import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import { chordToImagePath } from '../src/lib/chord-image'

loadEnv({ path: resolve(process.cwd(), '.env.local') })

const UFRET_BASE = 'https://www.ufret.jp'
const PUBLIC_DIR = resolve(process.cwd(), 'public')
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

async function isValidPng(path: string): Promise<boolean> {
  try {
    const buf = await readFile(path)
    return buf.length > 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE)
  } catch {
    return false
  }
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) {
    console.error('Missing env. Copy .env.example to .env.local and fill Supabase credentials.')
    process.exit(1)
  }

  const supabase = createClient(url, key)

  // Collect all unique chord names from DB
  const { data: songs, error } = await supabase.from('songs').select('chord_sheet')
  if (error) throw new Error(`Failed to load songs: ${error.message}`)

  const chordSet = new Set<string>()
  for (const song of songs ?? []) {
    const rows = (song.chord_sheet as { segments: { type: string; name?: string }[] }[]) ?? []
    for (const row of rows) {
      for (const seg of row.segments) {
        if (seg.type === 'chord' && seg.name) chordSet.add(seg.name)
      }
    }
  }

  const chords = [...chordSet].sort()
  console.log(`Found ${chords.length} unique chords`)

  let downloaded = 0
  let skipped = 0
  let failed = 0

  for (const chord of chords) {
    const relPath = chordToImagePath(chord)
    if (!relPath) continue

    const localPath = resolve(PUBLIC_DIR, relPath.slice(1))
    const dir = resolve(localPath, '..')

    if (await isValidPng(localPath)) {
      skipped++
      continue
    }

    await mkdir(dir, { recursive: true })

    // u-FRET serves PNG bytes from .html paths; invalid chords redirect to the homepage
    const remoteUrl = `${UFRET_BASE}${relPath.replace(/\.png$/, '.html')}`
    try {
      const res = await fetch(remoteUrl, {
        headers: { 'User-Agent': USER_AGENT },
        redirect: 'manual',
      })
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length <= 8 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
        throw new Error(`Not a PNG (${buf.length} bytes)`)
      }
      await writeFile(localPath, buf)
      downloaded++
      console.log(`  ✓ ${chord} → ${relPath} (${buf.length} bytes)`)
    } catch (err) {
      await unlink(localPath).catch(() => {})
      failed++
      console.warn(`  ⚠ ${chord}: ${(err as Error).message}`)
    }

    await sleep(300)
  }

  console.log(`\nDone. downloaded=${downloaded} skipped=${skipped} failed=${failed}`)
}

main().catch((err) => {
  console.error(err)
process.exit(1)
})