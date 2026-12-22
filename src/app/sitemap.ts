import type { MetadataRoute } from 'next'
import { cacheLife, cacheTag } from 'next/cache'
import { getAllSongs, getArtists } from '@/lib/data'
import { locales } from '@/lib/i18n'
import { absoluteUrl, languageAlternates, localizedPath } from '@/lib/seo'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache'
  cacheLife('hours')
  cacheTag('sitemap')

  const [artists, songs] = await Promise.all([getArtists(), getAllSongs()])
  const lastModified = new Date()
  const entries: MetadataRoute.Sitemap = []

  function addLocalized(
    path: string,
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'],
    priority: number
  ) {
    const languages = languageAlternates(path)
    for (const locale of locales) {
      entries.push({
        url: absoluteUrl(localizedPath(locale, path)),
        lastModified,
        changeFrequency,
        priority,
        alternates: { languages },
      })
    }
  }

  addLocalized('', 'daily', 1)

  for (const artist of artists) {
    addLocalized(`/${encodeURIComponent(artist.slug)}`, 'daily', 0.8)
  }

  for (const song of songs) {
    addLocalized(
      `/${encodeURIComponent(song.artist_slug)}/${encodeURIComponent(song.slug)}`,
      'monthly',
      0.6
    )
  }

  return entries
}
