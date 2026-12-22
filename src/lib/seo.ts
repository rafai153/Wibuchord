import type { Metadata } from 'next'
import type { Artist, Song } from '@/lib/types'
import { getDictionary, locales, type Locale } from '@/lib/i18n'

export const SITE_NAME = 'wibuchord'

const OG_LOCALE: Record<Locale, string> = {
  en: 'en_US',
  ja: 'ja_JP',
  id: 'id_ID',
}

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '')
}

export function absoluteUrl(path: string): string {
  return `${getSiteUrl()}${path.startsWith('/') ? path : `/${path}`}`
}

export function normalizeLocale(lang: string): Locale {
  return (locales as readonly string[]).includes(lang) ? (lang as Locale) : 'en'
}

function cleanPath(path = ''): string {
  return path && path !== '/' ? `/${path.replace(/^\/+|\/+$/g, '')}` : ''
}

export function localizedPath(lang: string, path = ''): string {
  return `/${normalizeLocale(lang)}${cleanPath(path)}`
}

export function languageAlternates(path = ''): Record<string, string> {
  const clean = cleanPath(path)
  const languages: Record<string, string> = {}
  for (const locale of locales) {
    languages[locale] = absoluteUrl(`/${locale}${clean}`)
  }
  languages['x-default'] = absoluteUrl(`/${locales[0]}${clean}`)
  return languages
}

type PageMetadataInput = {
  lang: string
  path?: string
  title: string
  socialTitle?: string
  description: string
  type?: 'website' | 'music.song'
  musician?: string
}

export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const locale = normalizeLocale(input.lang)
  const path = localizedPath(locale, input.path)
  const url = absoluteUrl(path)
  const socialTitle = input.socialTitle ?? input.title

  const shared = {
    title: socialTitle,
    description: input.description,
    url,
    siteName: SITE_NAME,
    locale: OG_LOCALE[locale],
    alternateLocale: locales.filter((l) => l !== locale).map((l) => OG_LOCALE[l]),
  }

  const openGraph: Metadata['openGraph'] =
    input.type === 'music.song'
      ? { ...shared, type: 'music.song', musicians: input.musician ? [input.musician] : undefined }
      : { ...shared, type: 'website' }

  return {
    title: input.title,
    description: input.description,
    alternates: {
      canonical: path,
      languages: languageAlternates(input.path),
    },
    openGraph,
    twitter: {
      card: 'summary',
      title: socialTitle,
      description: input.description,
    },
  }
}

function artistLabel(artist: Pick<Artist, 'name_ja' | 'name_en'>): string {
  return artist.name_en ? `${artist.name_ja} (${artist.name_en})` : artist.name_ja
}

function artistDescription(locale: Locale, label: string, songCount: number): string {
  switch (locale) {
    case 'ja':
      return `${label}のコード譜一覧（${songCount}曲）。ギター・ウクレレ・ピアノ・ベースに対応し、トランスポーズ・カポ・ローマ字歌詞も使えます。`
    case 'id':
      return `Kumpulan chord ${label} — ${songCount} lagu dengan chord gitar, ukulele, piano & bass, transposisi, capo, dan lirik romaji.`
    default:
      return `${label} chord sheets — ${songCount} songs for guitar, ukulele, piano & bass with transpose, capo, and romaji lyrics.`
  }
}

function songDescription(
  locale: Locale,
  title: string,
  artistName: string,
  capo: number
): string {
  switch (locale) {
    case 'ja':
      return `${artistName}「${title}」のコード譜。カポ${capo}、トランスポーズ、ギター・ウクレレのコードダイアグラム、ローマ字歌詞に対応。`
    case 'id':
      return `Chord ${title} oleh ${artistName} — capo ${capo}, transposisi, diagram chord gitar & ukulele, dan lirik romaji.`
    default:
      return `${title} chords by ${artistName} — capo ${capo}, transpose, guitar & ukulele chord diagrams, and romaji lyrics.`
  }
}

export function homeMetadata(lang: string): Metadata {
  const locale = normalizeLocale(lang)
  const t = getDictionary(locale)
  return buildPageMetadata({
    lang,
    path: '',
    title: t.siteTagline,
    socialTitle: `${SITE_NAME} — ${t.siteTagline}`,
    description: t.metaDescription,
  })
}

export function artistPageMetadata(lang: string, artist: Artist, songCount: number): Metadata {
  const locale = normalizeLocale(lang)
  const t = getDictionary(locale)
  const label = artistLabel(artist)
  const path = `/${encodeURIComponent(artist.slug)}`
  return buildPageMetadata({
    lang,
    path,
    title: `${label} ${t.chordsSuffix}`,
    socialTitle: `${label} ${t.chordsSuffix} | ${SITE_NAME}`,
    description: artistDescription(locale, label, songCount),
  })
}

export function songPageMetadata(
  lang: string,
  song: Song,
  artist: Artist,
  artistSlug: string,
  songSlug: string
): Metadata {
  const locale = normalizeLocale(lang)
  const t = getDictionary(locale)
  const label = artistLabel(artist)
  const titleParts = [song.title_ja, song.title_romaji ? `(${song.title_romaji})` : null].filter(Boolean)
  const title = `${titleParts.join(' ')} ${t.chordsSuffix}`
  const path = `/${encodeURIComponent(artistSlug)}/${encodeURIComponent(songSlug)}`
  return buildPageMetadata({
    lang,
    path,
    title,
    socialTitle: `${title} | ${SITE_NAME}`,
    description: songDescription(locale, song.title_ja, label, song.capo_default),
    type: 'music.song',
    musician: label,
  })
}

export function websiteJsonLd(lang: string, description: string) {
  const locale = normalizeLocale(lang)
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: absoluteUrl(localizedPath(locale)),
    description,
    inLanguage: locale,
  }
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  }
}

export function songJsonLd(
  lang: string,
  song: Song,
  artist: Artist,
  artistSlug: string,
  songSlug: string
) {
  const path = localizedPath(lang, `/${encodeURIComponent(artistSlug)}/${encodeURIComponent(songSlug)}`)
  return {
    '@context': 'https://schema.org',
    '@type': 'MusicComposition',
    name: song.title_ja,
    alternateName: [song.title_romaji, song.title_en].filter(Boolean),
    url: absoluteUrl(path),
    inLanguage: 'ja',
    composer: song.composer ? { '@type': 'Person', name: song.composer } : undefined,
    lyricist: song.lyricist ? { '@type': 'Person', name: song.lyricist } : undefined,
    musician: { '@type': 'MusicGroup', name: artistLabel(artist) },
  }
}
