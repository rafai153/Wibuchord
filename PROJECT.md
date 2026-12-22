# wibuchord — Single Source of Truth

> File ini adalah referensi lengkap proyek. Model/baru baca file ini dulu sebelum eksekusi.

## 1. Identitas Proyek

| Item | Nilai |
|---|---|
| Nama | **wibuchord** |
| Deskripsi | Website chord lagu (clone u-Fret) — mulai dari 2 lagu Yorushika, scalable ke ribuan lagu |
| Status | Greenfield (folder masih kosong) |
| Lokasi | `C:\Project\Project chord\wibuchord` |

## 2. Keputusan Teknis

| Komponen | Pilihan | Catatan |
|---|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript** | Dynamic routes, ISR, SEO bagus |
| Styling | **Tailwind CSS** | Cepat, responsive |
| i18n | **next-intl** | Auto-detect locale: ID→Bahasa Indonesia, JA→日本語, lain→English |
| Database | **Supabase (Postgres)** | Gratis 500MB, API unlimited, relational cocok artis→lagu |
| Hosting | **Vercel Hobby** | Gratis, SSL, auto-deploy dari GitHub |
| Iklan | **Google AdSense** (slot disiapkan, diisi nanti) | `<Script>` + `<Ins>` via `next/script` |
| Domain | **.com** (Porkbun/Namecheap) | ~$10/tahun, DNS ke Vercel |

## 3. Skema Database (Supabase Postgres)

```sql
-- artists
create table artists (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,        -- e.g. "yorushika"
  name_ja text not null,            -- e.g. "ヨルシカ"
  name_en text,                     -- e.g. "Yorushika"
  ufret_url text,                   -- e.g. "https://www.ufret.jp/artist.php?data=%E3%83%A8%E3%83%AB%E3%82%B7%E3%82%AB"
  created_at timestamptz default now()
);

-- songs
create table songs (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid references artists(id) on delete cascade,
  ufret_id text,                    -- e.g. "53983"
  slug text not null,               -- e.g. "ame-to-cappuccino"
  title_ja text not null,           -- e.g. "雨とカプチーノ"
  title_en text,                    -- e.g. "Rain and Cappuccino"
  lyricist text,                    -- e.g. "n-buna"
  composer text,                    -- e.g. "n-buna"
  capo_default int default 0,       -- raw key_scrollbar value, e.g. -4
  chord_sheet jsonb not null,       -- structured chord+lyric data (see §4)
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(artist_id, ufret_id)
);

-- Indexes
create index idx_songs_artist on songs(artist_id);
create index idx_songs_slug on songs(slug);
```

### Format `chord_sheet` (jsonb)

```json
[
  {
    "segments": [
      { "type": "chord", "name": "E" },
      { "type": "chord", "name": "F#" },
      { "type": "chord", "name": "G#m" },
      { "type": "chord", "name": "B" }
    ]
  },
  {
    "segments": [
      { "type": "chord", "name": "E" },
      { "type": "lyric", "text": "灰色" },
      { "type": "chord", "name": "F#" },
      { "type": "lyric", "text": "に白" },
      { "type": "chord", "name": "G#m" },
      { "type": "lyric", "text": "んだ言" },
      { "type": "chord", "name": "B" },
      { "type": "lyric", "text": "葉はカプチーノ" }
    ]
  }
]
```

## 4. Detail Teknis Scraping u-Fret

### URL Pattern
- **Artist list**: `https://www.ufret.jp/artist.php?data=<URL_ENCODED_NAME>`
  - Yorushika: `https://www.ufret.jp/artist.php?data=%E3%83%A8%E3%83%AB%E3%82%B7%E3%82%AB`
- **Song detail**: `https://www.ufret.jp/song.php?data=<ID>`

### Chord Data Format (embedded in HTML)
```javascript
var ufret_chord_datas = [
  "[E]\u3000[F#]\u3000[G#m]\u3000[B]\r",   // instrumental bar
  "[E]\u7070\u8272[F#]\u306b\u767d...",      // chord+lirik bar
  ...
]
```
- `[ChordName]` = chord marker
- `\u3000` = full-width space (instrumental gap)
- `\r` = line/row separator
- Slash chords: `[F#/A#]`

### Capo (key_scrollbar)
- Input: `name="key_scrollbar"` → raw value (e.g. `-4`)
- Scraper: regex `name="key_scrollbar"[\s\S]{0,400}?value="(-?\d+)"`
- **IMPORTANT**: use `{0,400}?` bounded match — `[\s\S]*?` unbounded grabs `auto_scrollbar` value (21) instead of capo

### Chord Data — TWO Formats
1. **JS array** (most songs): `var ufret_chord_datas = ["[E]\u3000[F#]...", ...]` — parse `[Chord]lirik[Chord]lirik`
2. **Ruby HTML** (some songs, e.g. 花に亡霊): `<p class="atfolhyds">` with `<ruby><img><rt>CHORD</rt></ruby>` + `<span class="mejiowvnz">LIRIK</span>` — parse with cheerio

### Dedupe Rule
- Same song appears as normal + 初心者ver → keep normal only
- Deduplicate by title (strip "初心者ver" and "ヨルシカ" anywhere in text)

## 5. Data Lagu

### Yorushika (ヨルシカ) — 91 lagu
- Slug: `yorushika`
- Lagu populer: 雨とカプチーノ, 春泥棒, 櫂, 言って。,只是君に晴れ, etc.
- Capo default: varies per song (0, -1, -2, -3, -4, -5)

### Yoasobi (YOASOBI) — 43 lagu
- Slug: `yoasobi`
- Lagu populer: 夜に駆ける, アイドル, 群青, ハルカ, 祝福, Blue, etc.
- Capo default: varies per song (0, -1, -3, -4)

### Fitur umum (semua artist)
- **Chord images**: PNG u-Fret (`/chord_data/<dir>/<name>.png`, nut kiri → fret kanan)
- **Romaji otomatis**: title_romaji + romaji tiap segmen lirik di-precompute di DB via Kuroshiro+Kuromoji (saat scrape/backfill; tanpa unduh kamus 20MB di browser)
- **Romaji toggle**: button (bukan checkbox) → dual display romaji/kanji
- **Instrument selector**: Guitar/Ukulele/Piano/Bass/Power Chords
- **Transpose**: +/- semitone
- **Auto-scroll**: sidebar slide-up (speed slider + play/pause)
- **Theme**: light/dark toggle di header

### Navigasi
- **Homepage** (`/[lang]`): daftar artist cards (nama + jumlah lagu)
- **Header drawer**: Home / ヨルシカ / YOASOBI
- **Footer**: Home / ヨルシカ / YOASOBI
- **Artist page** (`/[lang]/[artist]`): list lagu + search + romaji
- **Song page** (`/[lang]/[artist]/[song]`): chord sheet + toolbar + auto-scroll

## 6. Struktur Folder & Route

```
wibuchord/
├── src/
│   ├── app/
│   │   ├── [lang]/
│   │   │   ├── layout.tsx              # Root layout with i18n + AdSenseHead
│   │   │   ├── page.tsx                # Homepage: artist list
│   │   │   └── [artist]/
│   │   │       ├── page.tsx            # Artist page: song list (search + romaji)
│   │   │       └── [song]/
│   │   │           └── page.tsx        # Song chord sheet
│   │   ├── sitemap.ts                  # Sitemap (all locales + hreflang alternates)
│   │   ├── robots.ts                   # robots.txt
│   │   └── favicon.ico, globals.css
│   ├── components/
│   │   ├── chord-sheet.tsx             # Chord display + transpose + romaji toggle
│   │   ├── song-list.tsx               # Song list with search (client)
│   │   └── ad-slot.tsx                 # AdSense placeholder + AdSenseHead
│   ├── lib/
│   │   ├── types.ts                    # Artist, Song, ChordRow, Segment types
│   │   ├── supabase.ts                 # Supabase client (getSupabase)
│   │   ├── data.ts                     # Data layer (use cache + cacheTag)
│   │   ├── i18n.ts                     # Locale dict (en/ja/id)
│   │   ├── seo.ts                      # Metadata builder, hreflang alternates, JSON-LD
│   │   └── seed-data.ts                # Fallback data (no Supabase)
│   ├── types/
│   │   └── kuroshiro.d.ts              # Type declarations for kuroshiro
│   └── proxy.ts                        # Locale redirect (proxy.ts, Next 16)
├── scripts/
│   ├── scrape-ufret.ts                 # CLI scraper (auto romaji judul + lirik)
│   ├── lyric-romaji.ts                 # Helper precompute romaji per segmen lirik
│   ├── fill-romaji.ts                  # Standalone romaji title filler
│   └── fill-lyric-romaji.ts            # Standalone romaji lyric backfill
├── supabase/
│   ├── migrations/                     # SQL migrations
│   └── schema.sql                      # Schema reference
├── public/
│   └── chord_data/                     # PNG chord diagrams
├── .env.example                        # Env template
├── .env.local                          # Local env (gitignored)
├── next.config.ts                      # cacheComponents + partialPrefetching
└── package.json
```

### Routes (Dynamic)
```
/                  → redirect to /{locale} (proxy.ts)
/[lang]            → artist list (en/ja/id)
/[artist]          → song list for artist (search + romaji)
/[artist]/[song]   → chord sheet (chord above lyric + capo + transpose + romaji toggle)
```

### i18n
- Locales: `en`, `ja`, `id` (auto-detect via Accept-Language in proxy.ts)
- Default: `en`
- Dict: `src/lib/i18n.ts`

### Key Implementation Notes
- **Next.js 16.5.3** with `cacheComponents: true` + `partialPrefetching: true` (required together)
- **Params decoding**: dynamic route params arrive URL-encoded (`%E9%9B%A8...`) — must `decodeURIComponent()` in song page before querying DB
- **generateStaticParams**: must return ≥1 result (Cache Components requirement); use real artist slug + `__sample__` song
- **Supabase queries**: avoid embedded `artists!inner(slug)` filters — use two-step (artist → songs by artist_id)
- **Romaji**: Kuroshiro + KuromojiAnalyzer dijalankan di server/script (`node_modules/kuromoji/dict`) → hasil romaji tiap segmen lirik disimpan di `chord_sheet` DB (`romaji?: string`); client toggle langsung menampilkan tanpa init kamus

## 7. Komponen Utama

### chord-sheet.tsx
- Render chord + lyric from `chord_sheet` jsonb
- **Mekanisme u-Fret (diverifikasi dari `convertRawData`)**: chord dan lirik di-pair **1:1** — `chord[i]` di atas `lyric[i]`. Struktur DOM u-Fret: `<p class="chord">` (inline-flex) berisi `<ruby>` (chord) + `<span class="mejiowvnz">` (lirik, padding-top: 65px)
- **Layout kita**: setiap pair = `<div class="inline-flex flex-col">`:
  - **Chord diagram (PNG u-Fret)** di atas: `<ChordDiagram>` 48×40 — `/chord_data/<dir>/<name>.png` (nut kiri → fret kanan)
  - **Chord name** di bawah diagram: `font-bold text-[14px] text-rose-600` (seperti `<rt>`)
  - **Lyrics** di bawah lagi: `text-[16px] font-bold text-zinc-700`, per suku kata `<span class="inline-block">` (seperti `.col`)
- **Romaji toggle (BUTTON, bukan checkbox)**: klik → lirik berubah ke romaji (Kuroshiro `to: 'romaji'`). **Dual display**: romaji di kiri, kanji di kanan (hanya jika teks mengandung kanji, regex `\p{Script=Han}`)
- **Romaji toggle instan**: `romaji` sudah tersimpan per segmen lirik di DB (precompute server-side); klik tombol langsung menampilkan tanpa init kamus di browser
- **Alignment**: baris `items-end` + tiap pair `justify-end` agar lirik tanpa chord (sebelum bracket pertama) sejajar baseline dengan lirik lain; jarak antar baris `space-y-3`
- **Data interleaved**: scraper menyimpan segmen `[chord, lyric, chord, lyric, ...]` — renderer mem-pair chord dengan lyric yang mengikutinya
- **Baris kosong** (chord saja tanpa lirik) → spacer `h-1` (ditambah `space-y-3`)
- Display capo default prominently
- Transpose button (+/- semitone)
- Mobile-first responsive (`flex flex-wrap`)

### chord-sheet-toolbar.tsx (BARU)
- **Toolbar chord sheet** (seperti u-Fret `.p-set`): instrument selector, capo, transpose
- **Instrument**: Guitar / Ukulele / Piano / Bass / Power Chords (buttons)
- **Capo**: −/+ buttons, range -9..9
- **Transpose**: −/+ buttons, range -6..+6, reset button
- Labels i18n (en/ja/id)

### chord-diagram.tsx
- **PNG chord dari u-Fret** (`/chord_data/<dir>/<name>.png`) — bukan SVG generate sendiri
- Arah diagram: **nut di kiri, fret tinggi ke kanan** (sesuai asli u-Fret)
- `<img>` 48×40, `loading="lazy"`, fallback kotak nama chord jika gambar tidak ada
- Mapping nama chord → path: `src/lib/chord-image.ts` (algoritma `chordToImage` u-Fret: `#`→`1`, `♭`→`2`, `/`→`_`, `.`→`3`)

### scripts/fetch-chord-images.ts
- Download semua PNG chord dari u-Fret (`https://www.ufret.jp/chord_data/...`) ke `public/chord_data/`
- **Reuseable**: skip file yang sudah valid PNG (idempotent) — jalankan ulang hanya download yang kurang
- **Validasi**: `redirect: 'manual'` + cek status 200 + magic bytes PNG; chord yang tidak ada di u-FRET (redirect 302) tidak disimpan
- Sumber chord dari DB (semua chord unik di `chord_sheet`)

### song-list.tsx
- Grid/list of songs with title + romaji + capo badge
- **Search tidak sensitif**: case-insensitive, normalisasi diacritics (NFD strip), strip tanda baca — ketik "itte" tetap match 言って。
- Search/filter by title_ja, title_romaji, title_en, slug

### artist-list.tsx
- Cards with artist name + song count

### site-header.tsx (BARU)
- **Navbar fixed di atas** (seperti u-Fret `.l-header`): logo kiri (wibuchord), actions kanan
- **ThemeToggle** (light/dark) di header — ikon matahari/bulan, persist ke localStorage
- **Drawer nav** (hamburger): Home / Artists / Songs — slide-down dari header
- Responsive: padding menyesuaikan sm: breakpoint

### site-footer.tsx (BARU)
- **Footer** (seperti u-Fret `.l-footer`): `bg-[#d6dbe0]`, logo + SNS (X/YouTube) + nav links + copyright
- Nav: Home / Artists / Songs

### float-setting.tsx (BARU) → renamed auto-scroll.tsx
- **Sidebar auto-scroll** (seperti u-Fret `.p-float-setting`): fixed bottom, slide-up panel
- **Auto scroll speed**: slider 1-30 + tombol play/pause (scroll chord sheet otomatis, `requestAnimationFrame`)
- **Capo** info
- Toggle button fixed bottom-right (ikon gear)

### theme-toggle.tsx (BARU)
- **Light/dark theme toggle** — ikon matahari (light) / bulan (dark)
- Persist ke `localStorage.theme`
- **Anti-FOUC**: inline script di layout baca localStorage sebelum paint, set class `dark` di `<html>`
- Tailwind 4 `@custom-variant dark (&:where(.dark, .dark *))` — class-based dark mode

## 8. Urutan Eksekusi

1. ✅ Tulis `PROJECT.md` (this file)
2. ✅ Setup Next.js 16 + TS + Tailwind (cacheComponents)
3. ✅ Skema Supabase (artists, songs + title_romaji) + skrip scraper u-Fret
4. ✅ Seed 2 lagu (雨とカプチーノ + 春泥棒) + scrape 91 lagu Yorushika
5. ✅ UI: list artis → list lagu (search+romaji) → chord sheet (transpose+romaji)
6. ✅ Slot iklan AdSense (kosong, siap diisi)
7. ⬜ Deploy Vercel + panduan domain .com

## 9. Checklist Verifikasi

- [x] 雨とカプチーノ: chord & capo cocok dengan u-Fret (scrape verified, capo 0, 56 rows)
- [x] 春泥棒: chord & capo cocok dengan u-Fret (scrape verified)
- [x] Responsive mobile (Tailwind)
- [x] i18n bekerja (ID/JA/EN via proxy.ts)
- [x] Chord di atas lirik (grid layout chord-sheet.tsx)
- [x] Romaji: judul lagu (DB title_romaji) + toggle lirik (Kuroshiro)
- [x] Search lagu di artist page
- [x] SEO: meta tags per page, hreflang (en/ja/id + x-default), canonical, OpenGraph/Twitter, JSON-LD (WebSite, BreadcrumbList, MusicComposition), sitemap.xml (411 URL), robots.txt
- [ ] Deploy berhasil di Vercel

## 10. Catatan Legal

- Chord & lirik di-scrape dari u-Fret (ufret.jp)
- Untuk penggunaan personal/edukasi
- Attribution: "Chord data from U-FRET"
- Tidak untuk komersial tanpa lisensi

## 11. Status Saat Ini (2026-12-22)

- **DB lokal Supabase** (Podman): 134 lagu ter-scrape (91 Yorushika + 43 YOASOBI), chord+lirik+lengkap, capo + romaji terisi, slug bersih (tanpa suffix `-2`), 0 chord_sheet korup
- **Scraper**: `scripts/scrape-ufret.ts` — auto romaji, dedupe (prefer `normal-chord`), parser JS array via JSON.parse (decode `\r`/`\uXXXX`), dua format chord (JS array + ruby HTML), cleanup baris stale, CLI filter artist: `tsx scripts/scrape-ufret.ts yoasobi`
- **Chord images**: 266 PNG valid di `public/chord_data/` (268 chord unik; 2 chord `G9/F` & `Dm6/F` tidak tersedia di u-FRET → fallback nama chord)
- **Layout halaman lagu (ala u-FRET)**: header nav + language switcher, footer 4 kolom, panel fitur sebelum lirik (instrumen, capo, transpose, romaji, auto-scroll inline), sidebar kiri (artis, info lagu, daftar lagu lain), sidebar kanan (iklan + saran chord mirip berbasis Jaccard chord progression, `src/lib/similar.ts`)
- **Build**: sukses (Next 16.5.3, cacheComponents)
- **Routes**: `/[lang]`, `/[lang]/[artist]`, `/[lang]/[artist]/[song]` semua 200
- **SEO**: metadata per halaman, canonical + hreflang (en/ja/id), OpenGraph/Twitter, JSON-LD, `/sitemap.xml` (static, 411 URL), `/robots.txt`
- **Next steps**: deploy Vercel + Supabase online + domain .com + AdSense publisher ID