# skills.md — SOP & Skill Proyek wibuchord

Dokumen ini adalah **sumber kebenaran operasional** untuk siapa pun (manusia maupun agen AI) yang bekerja di proyek **wibuchord**. Bacalah file ini sebelum menambah scraper, mengubah parser, memperbarui data lagu, atau menyentuh UI chord/capo.

Jika ada konflik antara dokumen lama (termasuk bagian lama di `PROJECT.md`) dengan file ini atau kode aktual, **ikuti `skills.md` dan kode aktual**.

---

## 1. Identitas & Tujuan Proyek

| Item | Nilai |
|---|---|
| Nama | `wibuchord` |
| Tipe | Website chord gitar/ukulele/piano/bass |
| Stack | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 |
| Database | Supabase Postgres |
| Deploy | Vercel (`https://wibuchord.vercel.app`) |
| Bahasa UI | `en`, `ja`, `id` |
| Sumber chord | U-FRET (`ufret.jp`), ChordTela (`chordtela.com`), Ultimate Guitar (`ultimate-guitar.com`) |

Fitur utama yang **tidak boleh rusak**:
- Daftar artis dan pencarian lagu di beranda.
- Halaman artis dengan daftar lagu + search.
- Halaman lagu dengan chord di atas lirik, diagram chord, romaji, transpose, capo, auto-scroll, dan atribusi sumber.
- Scraper 3 sumber yang menyimpan `chord_sheet` terstruktur (`ChordRow[]`).
- Build, lint, typecheck, commit, push, dan deploy Vercel production.

---

## 2. Kontrak Wajib: Kesetiaan pada Sumber

Ini adalah aturan paling penting untuk semua scraper dan perubahan data.

### 2.1 Capo awal (`capo_default`) wajib sama dengan sumber

- `capo_default` adalah **capo awal yang ditampilkan sumber**, bukan transpose/key offset dan bukan nilai karangan.
- Nilai final harus selalu `>= 0`. Jika sumber tidak menyebut capo, tidak memakai capo, atau memberi nilai negatif/tuning turun, simpan `0`.
- Jangan pernah mengambil capo dari control yang salah:
  - U-FRET: **JANGAN** ambil dari `key_scrollbar` (itu key/transpose offset).
  - U-FRET: ambil dari `key_capo`. `key_capo > 0` → `capo_default = key_capo`; selain itu `0`.
  - Ultimate Guitar: prioritaskan `tab_view.meta.capo`; fallback `parseCapo(content)`.
  - ChordTela: parse teks body/meta dengan `parseCapo`; hanya angka positif yang menjadi capo.
- Untuk lagu dengan capo > 0, chord yang disimpan harus chord bentuk yang ditampilkan sumber pada capo default tersebut, bukan chord sebelum transposisi.

### 2.2 Chord wajib sama dengan sumber

- Nama chord harus dipertahankan **persis** seperti sumber, termasuk notasi extensions:
  - `C#7#9`, `G7b9`, `C#min7`, `C#min`, `CM7`, `Amaj7`, `Cmaj7#11`, `D#m7b5`, `Daddb6`, `F#/A#`, dll.
- `N.C.` / `N.C` diperlakukan sebagai noise oleh parser ChordTela dan Ultimate Guitar (tidak masuk `chord_sheet`); U-FRET mempertahankan marker bracket apa adanya. Jangan mengubah aturan ini tanpa audit ulang data.
- **DILARANG** melakukan normalisasi yang mengubah identitas/penulisan chord, misalnya:
  - `#9` → `+9`
  - `b9` → `-9`
  - `b5` → `-5`
  - `min` → `m`
  - `M7` → `maj7`
  - `maj7` → `maj7` lalu menghapus `maj`
  - mengubah flat (`b`/`♭`) menjadi sharp (`#`) saat tidak ada transposisi.
- `normalizeChordName()` di `scripts/scrape-common.ts` hanya boleh:
  - `trim()`
  - menghapus spasi di dalam nama chord (`replace(/\s+/g, '')`)
- Urutan chord, posisi chord terhadap lirik, jumlah baris, dan baris kosong harus mengikuti sumber.
- Pengecualian sah untuk mengubah nama chord hanya:
  1. U-FRET: menggeser chord mentah sesuai key offset default halaman U-FRET agar sama dengan chord yang **ditampilkan sumber**.
  2. UI saat pengguna menekan transpose/capo (itu fitur tampilan, bukan perubahan data sumber).
- Jangan mencampur chord dari versi beginner/plus jika ada versi normal; ikuti aturan dedupe per sumber.

### 2.3 Atribusi sumber

Setiap lagu harus menyimpan:
- `source`: `ufret` | `chordtela` | `ultimate-guitar`
- `source_url`: URL halaman lagu sumber (jika tersedia)

Jika kolom `source` / `source_url` belum ada di database (production saat ini masih mungkin fallback), `saveSourceSongs` menyimpan referensi sumber sebagai JSON ter-encode di `ufret_id` lewat `src/lib/song-source.ts`. Migrasi target: `supabase/migrations/20261230000000_add_song_source.sql`. Jangan menghapus fallback ini.

Khusus U-FRET: `resolveSongSource` memberi fallback `source: 'ufret'`, dan `ufret_id` tetap menyimpan ID numerik U-FRET (dipakai untuk `onConflict: artist_id,ufret_id`), sehingga `source_url` dapat `null` sampai migrasi kolom `source_url` diterapkan dan scraper U-FRET di-refactor. Jangan meng-encode `ufret_id` U-FRET dengan `encodeSourceRef`.

Lagu milik sumber lain tidak boleh ditimpa oleh scraper sumber berbeda. `saveSourceSongs` wajib melewati slug yang sudah dimiliki sumber lain.

---

## 3. Perintah Scraping

Semua scraper membaca `.env.local` atau environment variable:

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...   # wajib untuk write/upsert
```

Opsional:
```env
SCRAPE_DELAY_MS=800             # delay antar request; default 800ms
```

### 3.1 Scrape otomatis semua sumber

Saat pengguna meminta update/scrape data tanpa menyebut sumber tertentu, **default jalankan semua sumber yang terkonfigurasi**:

```bash
npm run scrape:all
```

Urutan internal `scrape:all`:
1. `npm run scrape:ufret`
2. `npm run scrape:chordtela`
3. `npm run scrape:ultimate-guitar`

Setara dengan:

```bash
npm run scrape:ufret && npm run scrape:chordtela && npm run scrape:ultimate-guitar
```

> `scrape:all` menjalankan daftar artis yang sedang terkonfigurasi di masing-masing script. Untuk menambah artis baru, ikuti bagian 8.

### 3.2 Per sumber / per artis

```bash
# U-FRET (hanya artis yang cocok di config scripts/scrape-ufret.ts)
npm run scrape:ufret -- <artist-slug>
# contoh:
npm run scrape:ufret -- yorushika

# ChordTela (slug, nama, atau URL artis; mendukung --limit)
npm run scrape:chordtela -- wali
npm run scrape:chordtela -- ada-band --limit 5
npm run scrape:chordtela -- https://www.chordtela.com/chord/wali

# Ultimate Guitar (nama artis, slug, atau URL artist page; mendukung --limit)
npm run scrape:ultimate-guitar -- coldplay
npm run scrape:ultimate-guitar -- "Coldplay" --limit 5

# Semua chord diagram PNG yang unik di DB
npm run fetch:chord-images
```

Catatan:
- `--limit N` hanya untuk uji cepat; **tidak** menghapus row lama (`prune: false`).
- Tanpa `--limit`, scraper melakukan prune terhadap lagu sumber yang sama yang sudah tidak ada di sumber.
- U-FRET scraper saat ini menghapus seluruh row artis tersebut lalu upsert ulang berdasarkan `(artist_id, ufret_id)`; jangan jalankan untuk artis yang mencampur sumber lain.
- Jangan pernah commit `.env.local`, `.env.prod.test`, token sync sementara, atau kredensial Supabase/Vercel.

---

## 4. Arsitektur & File Kunci

```text
scripts/
├── scrape-common.ts          # fetchText, parseCapo, normalizeChordName, isChordToken,
│                             # parsePositionalSheet, saveSourceSongs, CLI args
├── scrape-ufret.ts           # scraper ufret.jp (JS array + ruby HTML fallback)
├── scrape-chordtela.ts       # scraper chordtela.com (curlOnly untuk Cloudflare)
├── scrape-ultimate-guitar.ts # scraper ultimate-guitar.com (js-store + wiki_tab)
├── source-fidelity.ts        # assertion capo >= 0 + urutan/nama chord vs sumber
├── lyric-romaji.ts           # precompute romaji per segmen lirik
├── fill-romaji.ts
├── fill-lyric-romaji.ts
└── fetch-chord-images.ts

src/
├── app/[lang]/page.tsx               # beranda: search semua lagu + kartu artis
├── app/[lang]/[artist]/page.tsx      # daftar lagu artis + search
├── app/[lang]/[artist]/[song]/page.tsx # halaman chord
├── components/
│   ├── home-search.tsx               # search client-side beranda
│   ├── song-list.tsx                 # search client-side halaman artis
│   ├── chord-sheet.tsx               # render chord + transpose/capo + romaji
│   ├── chord-sheet-toolbar.tsx       # kontrol capo/transpose/instrumen
│   └── chord-diagram.tsx             # diagram PNG + fallback teks
├── lib/
│   ├── types.ts                      # ChordRow, Segment, Song, SongSearchItem, dll
│   ├── data.ts                       # query Supabase + cache
│   ├── song-source.ts                # decode/encode source fallback
│   ├── chord-image.ts                # mapping nama chord → path PNG
│   └── i18n.ts                       # dictionary en/ja/id

supabase/
├── schema.sql
└── migrations/
    ├── 20261222084746_create_tables.sql
    ├── 20261222100447_add_title_romaji.sql
    └── 20261230000000_add_song_source.sql
```

### Format `chord_sheet`

```ts
type ChordRow = {
  segments: Array<
    | { type: 'chord'; name: string }
    | { type: 'lyric'; text: string; romaji?: string }
  >
}
```

- Segmen chord dan lirik disimpan interleaved sesuai posisi.
- Baris kosong/spacer disimpan sebagai `{ segments: [] }`.
- `romaji` pada lyric diisi server-side via Kuroshiro + Kuromoji; jangan inisialisasi kamus di browser.

---

## 5. Detail Scraper per Sumber

### 5.1 U-FRET (`scripts/scrape-ufret.ts`)

**Sumber:** `https://www.ufret.jp`

**Pola URL:**
- Artist: `https://www.ufret.jp/artist.php?data=<URL_ENCODED_NAME>`
- Song: `https://www.ufret.jp/song.php?data=<ID>`

**Daftar artis terkonfigurasi saat ini:**
- `yorushika` — ヨルシカ
- `yoasobi` — YOASOBI
- `zutomayo` — ずっと真夜中でいいのに。
- `mrs-green-apple` — Mrs. GREEN APPLE
- `back-number` — back number

**Cara mengambil daftar lagu:**
- Parse link `song.php?data=...`.
- Dedupe berdasarkan judul bersih; hapus suffix `初心者ver`, `動画プラス`, nama artis.
- Prioritaskan item `.normal-chord`; hindari beginner/plus jika ada normal.
- Simpan kandidat cadangan; jika kandidat utama gagal parse, coba kandidat berikutnya.

**Format chord yang didukung:**
1. JS array `var ufret_chord_datas = ["[C]...", ...];`
   - Decode escape `\uXXXX`, `\r`, `\n`, dll.
   - Tiap `[Chord]` adalah chord; teks di antaranya lirik.
   - Pertahankan semua baris termasuk baris kosong/spacer.
2. Fallback HTML ruby: `p.atfolhyds` berisi `<ruby><rt>CHORD</rt></ruby>` dan `<span class="mejiowvnz">lirik</span>`.

**Capo & transpose U-FRET (WAJIB):**
Halaman U-FRET punya dua kontrol terpisah:
- `input[name="key_scrollbar"]` → key/transpose default halaman
- `input[name="key_capo"]` → capo default

Regex aman (bounded match agar tidak menangkap `auto_scrollbar`/`bpm_scrollbar`):
```ts
const keyMatch = html.match(/name="key_scrollbar"[\s\S]{0,400}?value="(-?\d+)"/)
const capoMatch = html.match(/name="key_capo"[\s\S]{0,400}?value="(-?\d+)"/)
```

Aturan:
```ts
const keyScrollbar = keyMatch ? parseInt(keyMatch[1], 10) : 0
const keyCapo = capoMatch ? parseInt(capoMatch[1], 10) : 0
const capo_default = keyCapo > 0 ? keyCapo : 0

let keyOffset = keyScrollbar - keyCapo
if (keyOffset < -12) keyOffset += 12
```

- Chord mentah dari `ufret_chord_datas` adalah chord sebelum offset default U-FRET.
- Chord yang **ditampilkan U-FRET** = chord mentah ditranspose sebesar `keyOffset` (= `key_scrollbar - key_capo`).
- Simpan chord hasil transpose tersebut di `chord_sheet` agar default website = default U-FRET.
- `capo_default` tetap `key_capo` (jika > 0), bukan `keyScrollbar`!
- Transpose nama chord:
  - Pertahankan flat/sharp style sumber: input `b`/`♭` → output flat; input natural/sharp → output sharp.
  - Jangan transpose `N.C.` / `N.C`.
  - Slash chord ditranspose kedua sisi (`F#/A#` → `E/G#`, dst).
  - Lihat `transposeUfretChord` dan `transposeChordSheet`.
- **Validasi otomatis (`parseSongPage`):**
  - `assertSourceCapo('ufret', capo_default)` memastikan capo bulat dan `>= 0`.
  - Semua `[Chord]` dari `ufret_chord_datas` (atau `<rt>` pada fallback ruby) dibandingkan berurutan dengan `chord_sheet` setelah transpose `keyOffset` memakai `assertChordSequence`. Jika ada chord hilang/berubah urutan, parsing lagu dianggap gagal (kandidat berikutnya dicoba / lagu di-skip dengan warning) dan tidak disimpan.

**Contoh verifikasi nyata (`back-number/003`, ID `24690`):**
- Sumber: `key_scrollbar = -2`, `key_capo = 0`
- Raw chord: `F#m C#m Bm C#7`
- `keyOffset = -2 - 0 = -2`
- Expected disimpan: `Em Bm Am B7`, `capo_default = 0`
- **Jangan** menyimpan `capo_default = -2` (bug lama).

**Metadata lain:**
- `title_ja` dari `h1`, bersihkan suffix `動画プラス` dan nama artis.
- `lyricist` / `composer` dari `.p-detail-head__lyrics span`.
- `ufret_id` = ID dari URL.
- Romaji judul dan lirik dihitung saat scrape jika mengandung karakter Jepang.

**Catatan fetcher:** U-FRET scraper memakai `fetchHtml` lokal dengan User-Agent Chrome + `Accept-Language: ja,en;q=0.8`; delay 1200ms antar request.

---

### 5.2 ChordTela (`scripts/scrape-chordtela.ts`)

**Sumber:** `https://www.chordtela.com`

**Daftar artis terkonfigurasi saat ini:**
- `wali` — Wali (`chordtela_slug: 'wali'`)
- `ada-band` — Ada Band (`chordtela_slug: 'ada-band'`)

**Pola URL:**
- Artist: `https://www.chordtela.com/chord/<slug>`
- Song: link arsip `/20xx/xx/...html`

**Wajib curlOnly:**
- Cloudflare ChordTela sering memblokir `fetch` Node (403).
- `collectArtistSongs` dan pengambilan halaman lagu wajib memakai `fetchText(url, { curlOnly: true, acceptLanguage: 'id,en;q=0.8' })` (fallback `curl.exe` di Windows / `curl` di Unix, dengan retry).

**Parsing daftar lagu (`parseArtistPage`):**
- Ambil link di `ul.archive-list a[href]` (fallback semua `a[href]`).
- Filter URL `\d{4}/\d{2}/...\.html`.
- Judul bisa format:
  - `Judul - Artist`
  - `Artist - Judul`
  - `Judul - Artist Feat ...` (reversed title, perlu deteksi owner)
- Buang prefix `Kunci Gitar`, suffix `(Chord Dasar)` / `Chord Dasar`, prefix `Chord`.
- Dukung pagination `link[rel="next"]` / `a[rel="next"]`, maksimal 100 halaman, delay antar halaman.

**Parsing halaman lagu (`parseChordTelaSongPage`):**
- Kontainer sheet: `.post-body pre` → fallback `.entry-content pre` → `.telabox`.
- Marker chord bisa berupa:
  - `a.chord`
  - `.tbi-tooltip`
  - `<b class="tbi-tooltip">...</b>` (sudah harus didukung; contoh lagu Ada Band `Selalu ADA`)
- Ganti marker dengan `CHORD_START`/`CHORD_END`, ubah `<br>` jadi newline, buang `script`/`style`.
- Jangan masukkan baris catatan `Capo ...` / `Tanpa capo` ke chord sheet.
- Buang trailing noise (`stripTrailingSheetNoise`).
- `capo = parseCapo($('.post-body').text()) || parseCapo(metaDescription)`.
- Chord nama dipertahankan (hanya trim/rapikan spasi); urutan dan posisi chord terhadap lirik harus sama jumlahnya dengan marker sumber.

**Validasi otomatis & wajib ChordTela:**
`parseChordTelaSongPage` menjalankan validasi berikut sebelum data dikembalikan (fail-closed; lagu di-skip dengan warning bila gagal):
1. `assertSourceCapo('chordtela', capo)` memastikan capo bulat dan `>= 0`.
2. `assertChordSequence` membandingkan urutan/nama marker `CHORD_START...CHORD_END` hasil ekstraksi sheet dengan `extractSheetChordNames(rows)` — jumlah, urutan, dan nama chord harus identik.
3. Jika ada marker `<b>` / `.tbi-tooltip`, pastikan tidak terlewat (selector `.tbi-tooltip, a.chord`).
4. Pastikan tidak ada chord yang berubah nama (misal `C#` tetap `C#`, bukan diubah).

Contoh hasil validasi Ada Band sebelumnya: 37 lagu, 0 selisih jumlah/urutan chord vs marker sumber; capo: 32 lagu capo 0, 1 lagu capo 1 (`Masih (Sahabatku Kekasihku)`), 3 lagu capo 2 (`Haruskah Ku Mati`, `Yang Terbaik Bagimu`, `Mampus Saja`), 1 lagu capo 4 (`Buang Saja Ragu`).

---

### 5.3 Ultimate Guitar (`scripts/scrape-ultimate-guitar.ts`)

**Sumber:** `https://www.ultimate-guitar.com` (halaman tab: `https://tabs.ultimate-guitar.com/...`)

**Daftar artis terkonfigurasi saat ini:**
- `coldplay` — Coldplay

**Resolusi artist & daftar lagu:**
- Jika tidak ada URL artist langsung: search `https://www.ultimate-guitar.com/search.php?search_type=title&value=<query>`, ambil `div.js-store[data-content]` → `JSON.parse` → `store.page.data`.
- Cocokkan `artist_name` exact dulu, fallback contains; tolak hasil Pro.
- Halaman artist: tambahkan `?filter=chords`, ikuti `pagination.pages`.
- Ambil `other_tabs` dengan `type === 'Chords'`; skip `tab_url` mengandung `/pro/` atau `tab_access_type === 'pro'`.
- Dedupe berdasarkan judul (lowercase, rapikan spasi), pilih kandidat skor tertinggi: `votes * 100 + rating + version * 0.0001`.

**Parsing halaman lagu (`parseUltimateGuitarSongPage`):**
- Ambil `store.page.data`.
- Konten tab: `tab_view.wiki_tab.content`.
- Judul: `tab.song_name`; URL sumber: `tab.tab_url || candidate.tabUrl`.
- **Capo:**
  ```ts
  const metaCapo = Number(tabView?.meta?.capo)
  const capo = Number.isFinite(metaCapo) && metaCapo > 0 ? metaCapo : parseCapo(content)
  ```
- Konversi marker `[ch]Chord[/ch]` → `CHORD_START + chord + CHORD_END`; buang `[tab]`, `[/tab]`, `[br]` → newline.
- `prepareUgLines` membuang metadata non-lagu (`Band:`, `Song:`, `Album:`, `Standard Tuning:`, `Chords Used:`, `Notes:` block, dll), mulai dari section pertama.
- `parseUltimateGuitarContent` memakai `parsePositionalSheet(lines, { detectUntaggedChords: true })`.
- Chord bisa bertanda `[ch]` atau untagged (mis. `C#7#9`, `C#min7`, `Dadd96`, `E5`). Semua token chord yang valid harus dipertahankan **apa adanya**.
- Romaji hanya dihitung jika judul/lirik mengandung karakter Jepang.

**Validasi otomatis & wajib Ultimate Guitar:**
`parseUltimateGuitarSongPage` / `parseUltimateGuitarContent` menjalankan validasi berikut (fail-closed; lagu di-skip dengan warning bila gagal):
1. `assertSourceCapo('ultimate-guitar', capo)` memastikan `capo_default` bulat, `>= 0`, dan berasal dari `tab_view.meta.capo` (jika > 0) atau teks `Capo ...` di konten.
2. `assertChordSubsequence` memastikan semua chord bertanda `[ch]...[/ch]` yang valid (`isChordToken`) muncul berurutan di `chord_sheet`; chord untagged yang terdeteksi tetap dipertahankan.
3. Bandingkan chord unik/urutan pada `wiki_tab.content` dengan `chord_sheet`; jangan ada perubahan notasi seperti `C#7#9` → `C#7+9`, `C#min7` → `C#m7`, `Cmaj7#11` → `Cmaj7+11`, `D#m7b5` → `D#m7-5`.
4. Jangan menganggap baris tablature (`e|--...`, `G|--...`) sebagai chord/lirik.
5. Contoh verifikasi `coldplay/idiot`:
   - Sumber: `C#7#9`, `C#min7`, `Bsus4`, `Aadd9`, `Dadd96`, `E5`
   - Produksi harus menyimpan nama-nama itu persis (bukan `C#7+9` / `C#m7`).

---

## 6. Pipeline Parsing Bersama (`scripts/scrape-common.ts`)

### 6.1 `fetchText`
- Coba `fetch` Node dengan UA Chrome + `Accept-Language`; jika gagal/non-2xx, fallback ke `curl.exe`/`curl`.
- `curlOnly: true` wajib untuk ChordTela.
- Retry curl 3x dengan backoff.

### 6.2 `parseCapo`
Regex saat ini:
```ts
/\bcapo(?:\s+(?:di|on|at))?(?:\s+fret)?\s*:?\s*(-?\d+)/i
```
Mengembalikan angka positif; selain itu `0`.

### 6.3 `normalizeChordName`
Hanya:
```ts
name.trim().replace(/\s+/g, '')
```
**Jangan menambah transformasi enharmonic/notasi di fungsi ini.**

### 6.4 `isChordToken`
Regex `CHORD_TOKEN_RE` menerima:
- Root `A-G` + accidental `#`, `b`, `♭`
- Kualitas: `maj`, `min`, `m`, `M`, `dim`, `aug`, `sus`, `add`, `madd`, `°`, `o`, `+`
- Angka 1–2 digit, sus/add, accidentals setelah angka (`7#9`, `7b5`, `7+9`, `7-9`)
- Slash chord (`/A-G[#b♭]`, `/8` dsb)
- `N.C.` / `N.C` dikenali sebagai noise, bukan chord yang ditampilkan.
- Jangan mempersempit regex tanpa menguji ulang SEMUA chord unik dari ketiga sumber.

### 6.5 `parsePositionalSheet`
- Mode chord bertanda (marker `CHORD_START`/`CHORD_END`) dan mode chord untagged (`detectUntaggedChords: true`, dipakai UG).
- Chord-only line + baris lirik berikutnya dipasangkan berdasarkan kolom; chord di-snap ke batas kata lirik.
- Baris tablature dan noise dibuang.
- Section heading dipertahankan sebagai lyric/label yang wajar.
- Baris kosong dipertahankan sebagai spacer.

### 6.6 `saveSourceSongs`
- Cek apakah kolom `source`/`source_url` ada (`select('source').limit(0)`).
- Jika ada: upsert dengan `source`, `source_url`.
- Jika belum ada: encode `{ source, source_url }` ke `ufret_id` lewat `encodeSourceRef`; `resolveSongSource` akan decode saat dibaca aplikasi.
- Skip jika slug sudah dimiliki sumber lain.
- `prune` menghapus hanya row dengan sumber sama yang tidak lagi ada di hasil scrape; `--limit` mematikan prune.

### 6.7 `scripts/source-fidelity.ts`
Modul validasi wajib yang dipakai ketiga parser sebelum data dikembalikan:
- `extractSheetChordNames(rows)`: ambil semua nama chord dari `ChordRow[]` sesuai urutan.
- `assertSourceCapo(source, capo)`: gagal jika capo bukan integer `>= 0`.
- `assertChordSequence(source, expected, actual, context)`: gagal jika urutan/nama chord hasil parse tidak identik dengan urutan chord sumber (dipakai U-FRET dan ChordTela).
- `assertChordSubsequence(source, expected, actual, context)`: gagal jika ada chord bertanda sumber yang hilang/tertukar urutan (dipakai Ultimate Guitar karena boleh ada chord untagged tambahan).

Jika validasi gagal, error berawalan `[source-fidelity:<source>]` dilempar; scraper tidak boleh menulis lagu tersebut ke Supabase.

---

## 7. Cara Verifikasi Setelah Scraping (WAJIB)

Setelah setiap scrape/update data, lakukan verifikasi berikut sebelum commit/deploy:

### 7.1 Cek database
- Jumlah lagu per artis/sumber sesuai harapan.
- **Tidak ada `capo_default < 0`**.
- Log scrape tidak memuat `[source-fidelity:...]`; jika ada, perbaiki parser lalu scrape ulang lagu yang gagal (jangan paksa simpan).
- Distribusi capo masuk akal dan cocok dengan sumber (bandingkan sampel acak + semua lagu yang capo > 0).
- Tiga field sumber valid: `source` dan `source_url` terbaca lewat `resolveSongSource` (bisa dicek di UI atau query DB).
- Tidak ada chord yang terkena normalisasi lama. Cari pola mencurigakan, lalu **bandingkan ke halaman sumber**:
  - `\d\+\d` / `\d-\d` (curiga hasil `#`/`b` diubah)
  - `\bmin\b` yang berubah jadi `m` atau `M7` → `maj7`
  - chord flat berubah jadi sharp tanpa transposisi.

Contoh query/logika inspeksi lokal (sesuaikan env):
```js
// Prinsip: cek capo negatif dan distribusi capo per artis
const rows = await supabase.from('songs').select('slug, capo_default, chord_sheet, artists(slug)')
for (const s of rows) {
  if (s.capo_default < 0) throw new Error(`Negative capo: ${s.slug}`)
}
```

### 7.2 Verifikasi paritas sumber (minimal sampel; ideal semua lagu)
- **U-FRET:** fetch halaman `song.php?data=<id>`, baca `key_scrollbar` & `key_capo`, hitung `keyOffset`, bandingkan chord hasil transpose + `capo_default` dengan DB. Pastikan `003` (atau lagu uji) menghasilkan chord yang sama dengan tampilan default U-FRET.
- **ChordTela:** fetch halaman lagu, ekstrak urutan marker `.tbi-tooltip, a.chord`, bandingkan jumlah/urutan/nama chord dan capo dengan DB.
- **Ultimate Guitar:** fetch halaman tab, parse `wiki_tab.content` + `meta.capo`, bandingkan chord unik/urutan + capo dengan DB.
- Untuk lagu yang gagal di-skip, catat dan pastikan tidak ada data lama yang terhapus tanpa sengaja.

### 7.3 Verifikasi aplikasi
```bash
npm run lint
npx tsc --noEmit
npm run build
```
Catatan:
- `npm run build` membutuhkan Supabase yang bisa diakses karena halaman melakukan fetch data saat build. Untuk lokal, jalankan Supabase lokal dulu:
  ```powershell
  $env:DOCKER_HOST='npipe:////./pipe/docker_engine'
  npx supabase start
  ```
  dan stop setelah selesai dengan `npx supabase stop`.
- Di PowerShell, `npm`/`npx` kadang mengembalikan exit code 1 karena pesan `npm notice`, bukan karena error nyata; baca output error sebenarnya.
- Warning lint lama di `scripts/fill-romaji.ts` (`SupabaseClient` unused) bukan error baru.

Cek live:
- Halaman lagu menampilkan chord default sesuai sumber & capo default benar.
- Search bar di beranda dan halaman artis berfungsi.
- Atribusi sumber & link sumber tampil benar.
- `/sitemap.xml` tetap 200 dan memuat URL lagu.

---

## 8. Menambah Artis / Sumber Baru

### 8.1 Tambah artis U-FRET
Tambahkan objek ke `ARTISTS` di `scripts/scrape-ufret.ts`:
```ts
{
  slug: 'artist-slug',
  name_ja: 'Nama Jepang',
  name_en: 'Name EN',
  ufret_url: `${UFRET_BASE}/artist.php?data=${encodeURIComponent('Nama Jepang')}`,
}
```
Jalankan `npm run scrape:ufret -- artist-slug`, verifikasi capo/chord, lalu build & cek halaman.

### 8.2 Tambah artis ChordTela
Tambahkan ke `ARTISTS` di `scripts/scrape-chordtela.ts`:
```ts
{
  slug: 'artist-slug',
  name_ja: 'Nama Artis',
  name_en: 'Nama Artis',
  chordtela_slug: 'artist-slug-di-chordtela',
}
```
Bisa juga lewat CLI `npm run scrape:chordtela -- <slug-atau-url>` tanpa edit config. Verifikasi marker chord dan capo.

### 8.3 Tambah artis Ultimate Guitar
Tambahkan ke `ARTISTS` di `scripts/scrape-ultimate-guitar.ts`:
```ts
{
  slug: 'artist-slug',
  name_ja: 'Artist Name',
  name_en: 'Artist Name',
  ug_query: 'Artist Name',
}
```
Bisa juga lewat CLI `npm run scrape:ultimate-guitar -- "<Artist Name>"`. Verifikasi capo dan notasi chord persis.

### 8.4 Menambah sumber baru
- Buat scraper baru yang memakai `fetchText`, `parseCapo`, `normalizeChordName`, `parsePositionalSheet`, `saveSourceSongs`.
- Pastikan `source` unik, `source_url` halaman sumber, dan chord/capo source-faithful.
- Daftarkan label di `src/lib/song-source.ts` dan `src/app/.../page.tsx` untuk atribusi UI.
- Tambahkan npm script dan dokumentasikan di `skills.md` + `README.md`.

---

## 9. Kontrak UI Chord, Capo, Transpose

File utama: `src/components/chord-sheet.tsx`, `src/components/chord-sheet-toolbar.tsx`.

- Data `chord_sheet` dari DB adalah chord default sumber pada `capo_default`.
- State `Capo` di toolbar harus **terhubung ke render chord**:
  ```ts
  const sourceCapo = Math.max(0, capoDefault)
  const [capo, setCapo] = useState(sourceCapo)
  const [semitones, setSemitones] = useState(0)
  const chordShift = semitones + (sourceCapo - capo)
  ```
  Render memakai `transposeChord(seg.name, chordShift)`.
- Semantik:
  - **Capo** mengubah bentuk chord tanpa mengubah nada dasar lagu (menaikkan capo 1 → chord shape turun 1 semitone).
  - **Transpose** mengubah nada dasar lagu sebesar `semitones`.
  - **Reset** mengembalikan `capo = sourceCapo` dan `semitones = 0`.
- `transposeChord`:
  - Jika `semitones === 0`, kembalikan nama chord asli (jangan ubah flat ke sharp!).
  - Dukung accidental `#`, `b`, `♭`.
  - Pertahankan gaya flat/sharp sumber; jangan transpose `N.C.`.
- `ChordSheet` diberi `key={`${artistSlug}/${songSlug}`}` di halaman lagu agar state reset saat pindah lagu.
- Halaman lagu menampilkan `Default capo` dengan `Math.max(0, songData.capo_default)`.
- Diagram chord: `ChordDiagram` memuat PNG dari `/chord_data/...`; jika gagal, fallback kotak teks nama chord. Jangan crash untuk chord ekstensi/langka.

---

## 10. Alur Sync ke Production & Deploy

Production Supabase tidak selalu dapat diakses langsung dari env lokal. Alur yang pernah dipakai dan aman:

1. Scrape/update data ke database yang dikontrol (lokal atau target).
2. Verifikasi semua invariant capo/chord di bagian 7.
3. Untuk menulis ke production:
   - Buat route sementara (mis. `/api/sync-temp-xxxx`) dengan token acak; deploy sementara ke Vercel.
   - Kirim data lewat script sementara; pastikan upsert mempertahankan `source`/`source_url`/encoded fallback.
   - Verifikasi data production (API/DB & halaman live).
   - **Hapus route sementara dan token dari repo.**
   - Deploy ulang production final; pastikan route sementara mengembalikan `404`.
4. Jangan pernah commit route sementara, token, `.env.prod.test`, atau file sync sementara.
5. Commit perubahan kode yang relevan, push ke `origin/main`, deploy `npx vercel --prod --yes`, lalu verifikasi live.

Checklist deploy:
- [ ] `git status` bersih (tidak ada temp route/script/env).
- [ ] Data production terverifikasi (capo & chord source-faithful).
- [ ] `npm run lint` tanpa error baru.
- [ ] `npx tsc --noEmit` bersih.
- [ ] `npm run build` sukses.
- [ ] Push ke GitHub berhasil.
- [ ] Deploy Vercel production sukses.
- [ ] Halaman live, search, sitemap, atribusi sumber 200/benar.
- [ ] Temp route `404`.

---

## 11. Kesalahan Umum yang Harus Dihindari

1. **Menganggap `key_scrollbar` U-FRET sebagai capo** → capo negatif dan chord tidak sesuai. Selalu pakai `key_capo` terpisah.
2. **Tidak menggeser chord mentah U-FRET** → chord default tidak sama dengan yang ditampilkan U-FRET. Selalu hitung `keyOffset = key_scrollbar - key_capo`.
3. **Menormalisasi nama chord** (`#9` → `+9`, `min` → `m`, `b5` → `-5`) → chord tidak sama dengan sumber. Hapus/pertahankan hanya trim.
4. **Chord flat berubah jadi sharp saat transpose 0** → jangan transpose jika shift 0; pertahankan nama asli.
5. **Capo toolbar tidak terhubung ke render** → selalu teruskan state capo ke `ChordSheet` dan hitung `chordShift`.
6. **ChordTela fetch pakai `fetch` Node** → 403 Cloudflare; wajib `curlOnly: true`.
7. **Marker ChordTela `<b class="tbi-tooltip">` terlewat** → selalu seleksi `.tbi-tooltip, a.chord`.
8. **Menganggap `[tab]`/metadata UG sebagai chord** → `prepareUgLines` harus membuang metadata dan `parsePositionalSheet` membuang tablature.
9. **Menghapus data sumber lain** → gunakan conflict check sumber di `saveSourceSongs`.
10. **Commit route/token sync sementara** → dilarang; hapus sebelum commit dan deploy final.
11. **Lupa restart/nyalakan Supabase lokal saat build** → build gagal fetch data; nyalakan dulu lalu stop setelah selesai.
12. **Mengubah regex `isChordToken` tanpa regresi** → uji ulang chord unik dari ketiga sumber (termasuk `C#7#9`, `C#min7`, `Daddb6`, `F#m7/E`; `N.C.` tetap noise untuk ChordTela/UG).
13. **Melewati validasi source-fidelity** → jangan hapus/lemahkan `assertSourceCapo`, `assertChordSequence`, atau `assertChordSubsequence` tanpa alasan kuat dan uji ulang ketiga sumber live.

---

## 12. Perilaku Default Agen AI

Saat menerima instruksi seputar scraping/data chord di proyek ini:

1. **Baca `skills.md` ini dulu** dan patuhi kontrak sumber di bagian 2.
2. Jika pengguna meminta scrape/update tanpa menyebut sumber, **jalankan semua sumber terkonfigurasi** (`npm run scrape:all`) atau setara; jangan hanya satu sumber kecuali diminta eksplisit.
3. Sebelum menulis data, pastikan parser mempertahankan:
   - `capo_default` sesuai sumber (>= 0)
   - nama chord persis sumber (tanpa normalisasi yang mengubah notasi)
   - urutan/posisi chord sesuai sumber
   - validasi `scripts/source-fidelity.ts` aktif dan lolos
4. Setelah scrape, **wajib verifikasi** capo & chord terhadap halaman sumber dan cek data tidak negatif/aneh.
5. Jika menemukan bug parser yang mengubah chord/capo, perbaiki parser, lalu **re-sync data yang sudah terlanjur salah** dari sumber (bukan hanya memperbaiki kode).
6. Jika mengubah data production, ikuti alur sync aman di bagian 10; jangan pernah commit kredensial/route sementara.
7. Sebelum selesai: jalankan lint/typecheck/build, verifikasi live production, commit, push, deploy, dan laporkan hasilnya dalam Bahasa Indonesia yang jelas.
