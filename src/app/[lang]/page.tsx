import type { Metadata } from 'next'
import Link from 'next/link'
import { getArtists, getSongsByArtistSlug } from '@/lib/data'
import { getDictionary } from '@/lib/i18n'
import { homeMetadata, websiteJsonLd } from '@/lib/seo'
import { AdSlot } from '@/components/ad-slot'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>
}): Promise<Metadata> {
  const { lang } = await params
  return homeMetadata(lang)
}

export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params
  const t = getDictionary(lang)
  const artists = await getArtists()
  const jsonLd = websiteJsonLd(lang, t.metaDescription)

  // Fetch song count per artist in parallel
  const artistsWithCounts = await Promise.all(
    artists.map(async (artist) => {
      const songs = await getSongsByArtistSlug(artist.slug)
      return { ...artist, songCount: songs.length }
    })
  )

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <h1 className="mb-2 text-3xl font-bold">{t.artists}</h1>
      <p className="mb-8 text-zinc-500 dark:text-zinc-400">{t.siteTagline}</p>

      {artistsWithCounts.length === 0 ? (
        <p className="text-zinc-500">{t.noSongs}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {artistsWithCounts.map((artist) => (
            <li key={artist.id}>
              <Link
                href={`/${lang}/${artist.slug}`}
                className="block rounded-xl border border-zinc-200 p-5 transition hover:border-zinc-400 hover:shadow-sm dark:border-zinc-800 dark:hover:border-zinc-600"
              >
                <span className="text-lg font-semibold">{artist.name_ja}</span>
                {artist.name_en && (
                  <span className="ml-2 text-sm text-zinc-500">{artist.name_en}</span>
                )}
                <p className="mt-1 text-xs text-zinc-400">
                  {artist.songCount} {t.songCount}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <AdSlot className="mt-10" slot="1234567890" />
    </main>
  )
}