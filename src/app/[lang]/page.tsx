import type { Metadata } from 'next'
import { getArtists, getSongsForSearch } from '@/lib/data'
import { getDictionary } from '@/lib/i18n'
import { homeMetadata, websiteJsonLd } from '@/lib/seo'
import { AdSlot } from '@/components/ad-slot'
import { HomeSearch } from '@/components/home-search'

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
  const [artists, songs] = await Promise.all([getArtists(), getSongsForSearch()])
  const jsonLd = websiteJsonLd(lang, t.metaDescription)

  const artistsWithCounts = artists.map((artist) => ({
    ...artist,
    songCount: songs.filter((song) => song.artist_slug === artist.slug).length,
  }))

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <h1 className="mb-2 text-3xl font-bold">{t.artists}</h1>
      <p className="mb-8 text-zinc-500 dark:text-zinc-400">{t.siteTagline}</p>

      <HomeSearch
        lang={lang}
        artists={artistsWithCounts}
        songs={songs}
        labels={{
          searchSongs: t.searchSongs,
          noSongs: t.noSongs,
          noSearchResults: t.noSearchResults,
          songCount: t.songCount,
          capo: t.capo,
        }}
      />

      <AdSlot className="mt-10" slot="1234567890" />
    </main>
  )
}