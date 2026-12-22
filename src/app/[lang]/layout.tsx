import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import '../globals.css'
import { AdSenseHead } from '@/components/ad-slot'
import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'
import { getDictionary } from '@/lib/i18n'
import { locales } from '@/lib/i18n'
import { getSiteUrl, SITE_NAME } from '@/lib/seo'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: SITE_NAME,
    template: `%s | ${SITE_NAME}`,
  },
  description: 'Guitar & ukulele chord sheets',
  applicationName: SITE_NAME,
  keywords: [
    'chord',
    'guitar chords',
    'ukulele chords',
    'kord gitar',
    'コード譜',
    'ヨルシカ',
    'YOASOBI',
    'Yorushika',
    'Yoasobi',
    'ずっと真夜中でいいのに。',
    'ZUTOMAYO',
    'romaji lyrics',
  ],
  authors: [{ name: SITE_NAME }],
  creator: SITE_NAME,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
}

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ lang: string }>
}) {
  const { lang } = await params
  const t = getDictionary(lang)

  return (
    <html lang={lang} className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');if(t){document.documentElement.classList.toggle('dark',t==='dark')}else if(window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.classList.add('dark')}}catch(e){}})()`,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col bg-white pt-16 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <AdSenseHead />
        <SiteHeader lang={lang} t={t} />
        <main className="flex-1">{children}</main>
        <SiteFooter lang={lang} t={t} />
      </body>
    </html>
  )
}

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }))
}