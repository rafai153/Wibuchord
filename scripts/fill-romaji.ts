import { config as loadEnv } from 'dotenv'
import { resolve } from 'node:path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import Kuroshiro from 'kuroshiro'
import KuromojiAnalyzer from 'kuroshiro-analyzer-kuromoji'

loadEnv({ path: resolve(process.cwd(), '.env.local') })

async function getKuroshiro() {
  const kuroshiro = new Kuroshiro()
  await kuroshiro.init(new KuromojiAnalyzer({ dictPath: 'node_modules/kuromoji/dict' }))
  return kuroshiro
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

  const { data: songs, error } = await supabase
    .from('songs')
    .select('id, title_ja, title_romaji')
    .is('title_romaji', null)

  if (error) throw new Error(`Failed to load songs: ${error.message}`)
  if (!songs || songs.length === 0) {
    console.log('No songs need romaji. Done.')
    return
  }

  console.log(`Filling romaji for ${songs.length} songs...`)

  for (const song of songs) {
    try {
      const romaji = await kuroshiro.convert(song.title_ja, { to: 'romaji', mode: 'normal' })
      const { error: updateError } = await supabase
        .from('songs')
        .update({ title_romaji: romaji })
        .eq('id', song.id)

      if (updateError) throw new Error(`Update failed: ${updateError.message}`)
      console.log(`  ✓ ${song.title_ja} → ${romaji}`)
    } catch (err) {
      console.warn(`  ⚠ ${song.title_ja}: ${(err as Error).message}`)
    }
  }

  console.log('\nDone.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})