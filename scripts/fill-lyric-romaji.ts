import { config as loadEnv } from 'dotenv'
import { resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import Kuroshiro from 'kuroshiro'
import KuromojiAnalyzer from 'kuroshiro-analyzer-kuromoji'
import type { ChordRow } from '../src/lib/types'
import { withLyricRomaji } from './lyric-romaji'

loadEnv({ path: resolve(process.cwd(), '.env.local') })

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) {
    console.error('Missing env. Copy .env.example to .env.local and fill Supabase credentials.')
    process.exit(1)
  }

  const supabase = createClient(url, key)
  const kuroshiro = new Kuroshiro()
  await kuroshiro.init(new KuromojiAnalyzer({ dictPath: 'node_modules/kuromoji/dict' }))

  const { data: songs, error } = await supabase
    .from('songs')
    .select('id, title_ja, chord_sheet')
    .order('title_ja')

  if (error) throw new Error(`Failed to load songs: ${error.message}`)

  const cache = new Map<string, string>()
  let updated = 0

  for (const song of songs ?? []) {
    const rows = song.chord_sheet as ChordRow[]
    const nextRows = await withLyricRomaji(
      rows,
      (text) => kuroshiro.convert(text, { to: 'romaji', mode: 'normal' }),
      cache
    )

    const { error: updateError } = await supabase
      .from('songs')
      .update({ chord_sheet: nextRows, updated_at: new Date().toISOString() })
      .eq('id', song.id)

    if (updateError) throw new Error(`Update failed for ${song.title_ja}: ${updateError.message}`)

    updated++
    console.log(`✓ ${song.title_ja} (${cache.size} unique lyric fragments)`)
  }

  console.log(`\nDone. Updated ${updated} songs.`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
