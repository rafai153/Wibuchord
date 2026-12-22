import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { getArtistBySlug, getSongsByArtistSlug } from '@/lib/data'
import { getDictionary } from '@/lib/i18n'
import { artistPageMetadata, breadcrumbJsonLd, localizedPath } from '@/lib/seo'
import { AdSlot } from '@/components/ad-slot'
import { SongList } from '@/components/song-list'
import { notFound } from 'next/navigation'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; artist: string }>
}): Promise<Metadata> {
  const { lang, artist: artistSlug } = await params
  const slug = decodeURIComponent(artistSlug)
  if (slug === '__placeholder__') return {}

  const artist = await getArtistBySlug(slug)
  if (!artist) return {}

  const songs = await getSongsByArtistSlug(slug)
  return artistPageMetadata(lang, artist, songs.length)
}

export function generateStaticParams() {
  return [
    { lang: 'en', artist: '__placeholder__' },
    { lang: 'ja', artist: '__placeholder__' },
    { lang: 'id', artist: '__placeholder__' },
  ]
}

export default function ArtistPage({
  params,
}: {
  params: Promise<{ lang: string; artist: string }>
}) {
  return (
    <Suspense fallback={<div className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">Loading…</div>}>
      <ArtistContent params={params} />
    </Suspense>
  )
}

async function ArtistContent({ params }: { params: Promise<{ lang: string; artist: string }> }) {
  const { lang, artist: artistSlug } = await params
  const t = getDictionary(lang)

  if (artistSlug === '__placeholder__') notFound()

  const artist = await getArtistBySlug(artistSlug)

  if (!artist) notFound()

  const songs = await getSongsByArtistSlug(artistSlug)
  const jsonLd = breadcrumbJsonLd([
    { name: t.home, path: localizedPath(lang) },
    { name: artist.name_ja, path: localizedPath(lang, `/${encodeURIComponent(artistSlug)}`) },
  ])

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <Link href={`/${lang}`} className="text-sm text-zinc-500 hover:underline">
        ← {t.backToArtists}
      </Link>

      <h1 className="mb-1 mt-4 text-3xl font-bold">{artist.name_ja}</h1>
      {artist.name_en && <p className="mb-6 text-zinc-500">{artist.name_en}</p>}

      <div className="mb-6 flex items-center justify-between">
        <p className="text-sm text-zinc-500">
          {songs.length} {t.songCount}
        </p>
      </div>

      <SongList
        lang={lang}
        artistSlug={artistSlug}
        songs={songs}
        labels={{ searchSongs: t.searchSongs, capo: t.capo, noSongs: t.noSongs }}
      />

      <AdSlot className="mt-10" slot="1234567890" />
    </main>
  )
}