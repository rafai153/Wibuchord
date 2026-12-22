import type { Artist, ChordRow } from '@/lib/types'

export const fallbackArtists: Artist[] = [
  {
    id: 'seed-yorushika',
    slug: 'yorushika',
    name_ja: 'ヨルシカ',
    name_en: 'Yorushika',
    ufret_url: 'https://www.ufret.jp/artist.php?data=%E3%83%A8%E3%83%AB%E3%82%B7%E3%82%AB',
  },
]

function row(segments: ChordRow['segments']): ChordRow {
  return { segments }
}

const ameToCappuccino: ChordRow[] = [
  row([{ type: 'chord', name: 'E' }, { type: 'chord', name: 'F#' }, { type: 'chord', name: 'G#m' }, { type: 'chord', name: 'B' }]),
  row([{ type: 'chord', name: 'E' }, { type: 'chord', name: 'F#' }, { type: 'chord', name: 'G#m' }, { type: 'chord', name: 'Gdim' }]),
  row([{ type: 'chord', name: 'E' }, { type: 'chord', name: 'F#' }, { type: 'chord', name: 'G#m' }, { type: 'chord', name: 'B' }]),
  row([{ type: 'chord', name: 'E' }, { type: 'chord', name: 'F#' }, { type: 'chord', name: 'G#m' }, { type: 'chord', name: 'Gdim' }]),
  row([]),
  row([
    { type: 'chord', name: 'E' },
    { type: 'lyric', text: '灰色' },
    { type: 'chord', name: 'F#' },
    { type: 'lyric', text: 'に白' },
    { type: 'chord', name: 'G#m' },
    { type: 'lyric', text: 'んだ言' },
    { type: 'chord', name: 'B' },
    { type: 'lyric', text: '葉はカプチーノ' },
  ]),
  row([
    { type: 'chord', name: 'E' },
    { type: 'lyric', text: 'み' },
    { type: 'chord', name: 'F#' },
    { type: 'lyric', text: 'たいな色し' },
    { type: 'chord', name: 'G#m' },
    { type: 'lyric', text: 'てる' },
    { type: 'chord', name: 'Gdim' },
  ]),
  row([
    { type: 'chord', name: 'E' },
    { type: 'lyric', text: '言い' },
    { type: 'chord', name: 'F#' },
    { type: 'lyric', text: '訳はい' },
    { type: 'chord', name: 'G#m' },
    { type: 'lyric', text: 'いよ' },
    { type: 'chord', name: 'B' },
    { type: 'lyric', text: '窓辺に置いてきて' },
  ]),
  row([
    { type: 'chord', name: 'E' },
    { type: 'chord', name: 'F#' },
    { type: 'chord', name: 'G#m' },
    { type: 'chord', name: 'Gdim' },
    { type: 'lyric', text: '数え切れないよ' },
  ]),
]

const harusoro: ChordRow[] = [
  row([{ type: 'chord', name: 'A#' }, { type: 'chord', name: 'C' }, { type: 'chord', name: 'Dm' }, { type: 'chord', name: 'F/A' }]),
  row([{ type: 'chord', name: 'A#' }, { type: 'chord', name: 'C' }, { type: 'chord', name: 'Dm' }]),
  row([{ type: 'chord', name: 'A#' }, { type: 'chord', name: 'C' }, { type: 'chord', name: 'Dm' }, { type: 'chord', name: 'F/A' }]),
  row([{ type: 'chord', name: 'A#' }, { type: 'chord', name: 'C' }, { type: 'chord', name: 'Dm' }]),
  row([
    { type: 'chord', name: 'A#' },
    { type: 'lyric', text: '高架橋を' },
    { type: 'chord', name: 'C' },
    { type: 'lyric', text: '抜けた' },
    { type: 'chord', name: 'Dm' },
    { type: 'lyric', text: 'ら' },
    { type: 'chord', name: 'F/A' },
    { type: 'lyric', text: '雲の隙間に青が覗いた' },
  ]),
]

export const fallbackSongs = [
  {
    id: 'seed-ame-to-cappuccino',
    artist_slug: 'yorushika',
    ufret_id: '53983',
    slug: 'ame-to-cappuccino',
    title_ja: '雨とカプチーノ',
    title_romaji: 'ame to cappuccino',
    lyricist: 'n-buna',
    composer: 'n-buna',
    capo_default: -4,
    chord_sheet: ameToCappuccino,
  },
  {
    id: 'seed-harusoro',
    artist_slug: 'yorushika',
    ufret_id: '78037',
    slug: 'harusoro',
    title_ja: '春泥棒',
    title_romaji: 'harusoro',
    lyricist: 'n-buna',
    composer: 'n-buna',
    capo_default: 0,
    chord_sheet: harusoro,
  },
]