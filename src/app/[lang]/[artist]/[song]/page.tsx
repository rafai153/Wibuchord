import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { getSongBySlug, getArtists, getSongsByArtistSlug, getAllSongsWithChords } from '@/lib/data'
import { getChordNames, findSimilarSongs } from '@/lib/similar'
import { getDictionary } from '@/lib/i18n'
import { breadcrumbJsonLd, localizedPath, songJsonLd, songPageMetadata } from '@/lib/seo'
import { ChordSheet } from '@/components/chord-sheet'
import { AdSlot } from '@/components/ad-slot'
import { notFound } from 'next/navigation'

const SOURCE_LABELS: Record<string, string> = {
  ufret: 'U-FRET',
  'ultimate-guitar': 'Ultimate Guitar',
  chordtela: 'ChordTela',
}

function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; artist: string; song: string }>
}): Promise<Metadata> {
  const { lang, artist, song } = await params
  const artistSlug = decodeURIComponent(artist)
  const songSlug = decodeURIComponent(song)
  if (artistSlug === '__placeholder__' || songSlug === '__placeholder__' || songSlug === '__sample__') {
    return {}
  }

  const songData = await getSongBySlug(artistSlug, songSlug)
  if (!songData) return {}

  return songPageMetadata(lang, songData, songData.artist, artistSlug, songSlug)
}

export async function generateStaticParams() {
  const artists = await getArtists()
  const params: { lang: string; artist: string; song: string }[] = []

  for (const lang of ['en', 'ja', 'id']) {
    for (const artist of artists.slice(0, 1)) {
      params.push({ lang, artist: artist.slug, song: '__sample__' })
    }
  }

  return params
}

export default function SongPage({
  params,
}: {
  params: Promise<{ lang: string; artist: string; song: string }>
}) {
  return (
    <Suspense fallback={<div className="mx-auto w-full max-w-7xl flex-1 px-4 py-10">Loading…</div>}>
      {params.then(({ lang, artist, song }) => (
        <SongContent
          lang={lang}
          artistSlug={decodeURIComponent(artist)}
          songSlug={decodeURIComponent(song)}
        />
      ))}
    </Suspense>
  )
}

async function SongContent({
  lang,
  artistSlug,
  songSlug,
}: {
  lang: string
  artistSlug: string
  songSlug: string
}) {
  const t = getDictionary(lang)

  if (!artistSlug || !songSlug || artistSlug === '__placeholder__' || songSlug === '__placeholder__') {
    notFound()
  }

  const [songData, artistSongs, allSongs] = await Promise.all([
    getSongBySlug(artistSlug, songSlug),
    getSongsByArtistSlug(artistSlug),
    getAllSongsWithChords(),
  ])

  if (!songData) notFound()

  const currentChords = getChordNames(songData.chord_sheet)
  const similarSongs = findSimilarSongs(
    { artist_slug: artistSlug, slug: songSlug, chords: currentChords },
    allSongs,
    6
  )

  const currentIndex = artistSongs.findIndex((s) => s.slug === songSlug)
  const sidebarStart = currentIndex >= 0 ? Math.max(0, currentIndex - 4) : 0
  const sidebarSongs = artistSongs.slice(sidebarStart, sidebarStart + 9)

  const songPath = `/${encodeURIComponent(artistSlug)}/${encodeURIComponent(songSlug)}`
  const artistPath = `/${encodeURIComponent(artistSlug)}`
  const breadcrumbLd = breadcrumbJsonLd([
    { name: t.home, path: localizedPath(lang) },
    { name: songData.artist.name_ja, path: localizedPath(lang, artistPath) },
    { name: songData.title_ja, path: localizedPath(lang, songPath) },
  ])
  const compositionLd = songJsonLd(lang, songData, songData.artist, artistSlug, songSlug)

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd).replace(/</g, '\\u003c') }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(compositionLd).replace(/</g, '\\u003c') }}
      />

      <nav
        aria-label="breadcrumb"
        className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400"
      >
        <Link href={`/${lang}`} className="hover:text-zinc-800 hover:underline dark:hover:text-zinc-200">
          {t.home}
        </Link>
        <span aria-hidden>/</span>
        <Link
          href={`/${lang}/${artistSlug}`}
          className="hover:text-zinc-800 hover:underline dark:hover:text-zinc-200"
        >
          {songData.artist.name_ja}
        </Link>
        <span aria-hidden>/</span>
        <span className="text-zinc-700 dark:text-zinc-300">{songData.title_ja}</span>
      </nav>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)_280px] xl:grid-cols-[240px_minmax(0,1fr)_300px]">
        <aside className="order-2 space-y-4 lg:sticky lg:top-20 lg:order-1 lg:self-start">
          <section className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {t.artist}
            </p>
            <Link
              href={`/${lang}/${artistSlug}`}
              className="mt-1 block text-lg font-bold hover:text-blue-600 dark:hover:text-blue-400"
            >
              {songData.artist.name_ja}
            </Link>
            {songData.artist.name_en && (
              <p className="text-xs text-zinc-500">{songData.artist.name_en}</p>
            )}
            <p className="mt-2 text-xs text-zinc-500">
              {artistSongs.length} {t.songCount}
            </p>
          </section>

          <section className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {t.songInfo}
            </h2>
            <dl className="mt-2 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-500">{t.capoDefault}</dt>
                <dd className="font-medium">{Math.max(0, songData.capo_default)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-500">{t.lyricist}</dt>
                <dd className="text-right font-medium">{songData.lyricist ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-500">{t.composer}</dt>
                <dd className="text-right font-medium">{songData.composer ?? '—'}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {t.moreFromArtist}
            </h2>
            <ul className="mt-2 space-y-0.5">
              {sidebarSongs.map((song) => {
                const active = song.slug === songSlug
                return (
                  <li key={song.slug}>
                    <Link
                      href={`/${lang}/${artistSlug}/${song.slug}`}
                      className={`block rounded-lg px-2 py-1.5 text-sm transition ${
                        active
                          ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900'
                      }`}
                    >
                      {song.title_ja}
                      {song.title_romaji && (
                        <span className="mt-0.5 block truncate text-[11px] font-normal text-zinc-500">
                          {song.title_romaji}
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
            <Link
              href={`/${lang}/${artistSlug}`}
              className="mt-3 inline-block text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              {t.viewAllSongs} →
            </Link>
          </section>

          <AdSlot slot="1234567890" format="rectangle" />
        </aside>

        <div className="order-1 min-w-0 lg:order-2">
          <header className="mb-5 border-b border-zinc-200 pb-4 dark:border-zinc-800">
            <h1 className="text-2xl font-bold sm:text-3xl">{songData.title_ja}</h1>
            {songData.title_romaji && (
              <p className="mt-0.5 text-sm text-zinc-500">{songData.title_romaji}</p>
            )}
            {songData.title_en && <p className="text-sm text-zinc-500">{songData.title_en}</p>}
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              <Link
                href={`/${lang}/${artistSlug}`}
                className="font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                {songData.artist.name_ja}
              </Link>
              <span className="mx-1.5">·</span>
              {t.lyricist}: {songData.lyricist ?? '—'}
              {songData.composer && songData.composer !== songData.lyricist && (
                <>
                  <span className="mx-1.5">·</span>
                  {t.composer}: {songData.composer}
                </>
              )}
            </p>
          </header>

          <ChordSheet
            key={`${artistSlug}/${songSlug}`}
            rows={songData.chord_sheet}
            capoDefault={songData.capo_default}
            locale={lang as 'en' | 'ja' | 'id'}
            t={t}
          />

          <AdSlot className="mt-8" slot="1234567890" format="horizontal" />

          <p className="mt-6 text-xs text-zinc-400">
            {t.attributionSource.replace('{source}', sourceLabel(songData.source))}
            {songData.source_url && (
              <>
                {' '}
                <a
                  href={songData.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-zinc-600 dark:hover:text-zinc-200"
                >
                  {t.viewSource}
                </a>
              </>
            )}
          </p>
        </div>

        <aside className="order-3 space-y-4 lg:sticky lg:top-20 lg:self-start">
          <AdSlot slot="1234567890" format="vertical" />

          <section className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
            <h2 className="text-sm font-bold">{t.similarChords}</h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{t.similarChordsHint}</p>

            {similarSongs.length === 0 ? (
              <p className="mt-3 text-sm text-zinc-500">{t.noSimilar}</p>
            ) : (
              <ul className="mt-2 divide-y divide-zinc-100 dark:divide-zinc-800">
                {similarSongs.map(({ song, shared }) => (
                  <li key={`${song.artist_slug}/${song.slug}`}>
                    <Link
                      href={`/${lang}/${song.artist_slug}/${song.slug}`}
                      className="group block py-2.5"
                    >
                      <span className="block text-sm font-medium leading-snug transition group-hover:text-blue-600 dark:group-hover:text-blue-400">
                        {song.title_ja}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                        <span>{song.artist_name}</span>
                        {shared > 0 && (
                          <span className="rounded-full bg-blue-50 px-1.5 py-0.5 font-medium text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                            {shared} {t.sharedChords}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </main>
  )
}
