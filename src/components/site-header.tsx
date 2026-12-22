'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ThemeToggle } from '@/components/theme-toggle'

type SiteHeaderProps = {
  lang: string
  t: Record<string, string>
}

const LOCALES = [
  { code: 'en', label: 'EN' },
  { code: 'ja', label: 'JA' },
  { code: 'id', label: 'ID' },
]

export function SiteHeader({ lang, t }: SiteHeaderProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const pathname = usePathname()
  const rest = pathname.replace(/^\/(en|ja|id)(?=\/|$)/, '')

  return (
    <header className="fixed top-0 right-0 left-0 z-50 bg-black">
      <div className="relative flex items-start justify-between px-3 pt-3 pb-2 sm:px-8 sm:pt-5 sm:pb-2">
        <div className="relative z-10 flex items-center gap-6">
          <Link href={`/${lang}`} className="flex items-center gap-2">
            <span className="text-xl font-bold text-white">wibuchord</span>
          </Link>

          <nav className="hidden items-center gap-5 text-sm text-white/80 md:flex">
            <Link href={`/${lang}`} className="transition hover:text-white">
              {t.home}
            </Link>
            <Link href={`/${lang}/yorushika`} className="transition hover:text-white">
              ヨルシカ
            </Link>
            <Link href={`/${lang}/yoasobi`} className="transition hover:text-white">
              YOASOBI
            </Link>
            <Link href={`/${lang}/zutomayo`} className="transition hover:text-white">
              ZUTOMAYO
            </Link>
          </nav>
        </div>

        <div className="relative z-10 flex items-center gap-2">
          <div className="hidden items-center gap-1 text-xs sm:flex">
            {LOCALES.map((locale) => (
              <Link
                key={locale.code}
                href={`/${locale.code}${rest}`}
                className={`rounded px-1.5 py-1 transition ${
                  locale.code === lang ? 'bg-white/20 font-semibold text-white' : 'text-white/60 hover:text-white'
                }`}
              >
                {locale.label}
              </Link>
            ))}
          </div>
          <ThemeToggle />
          <Link
            href={`/${lang}`}
            className="hidden rounded-full border border-white/30 px-4 py-1.5 text-sm text-white transition hover:bg-white/10 sm:inline-block"
          >
            {t.artists}
          </Link>
          <button
            type="button"
            aria-label="menu"
            onClick={() => setDrawerOpen(!drawerOpen)}
            className="flex h-9 w-9 flex-col items-center justify-center gap-1.5 rounded-full border border-white/30 transition hover:bg-white/10 md:hidden"
          >
            <span className={`h-0.5 w-5 bg-white transition ${drawerOpen ? 'translate-y-2 rotate-45' : ''}`} />
            <span className={`h-0.5 w-5 bg-white transition ${drawerOpen ? 'opacity-0' : ''}`} />
            <span className={`h-0.5 w-5 bg-white transition ${drawerOpen ? '-translate-y-2 -rotate-45' : ''}`} />
          </button>
        </div>
      </div>

      {drawerOpen && (
        <div className="border-t border-white/10 bg-black px-3 pb-4 sm:px-8 md:hidden">
          <ul className="mt-4 space-y-1">
            <li>
              <Link
                href={`/${lang}`}
                className="flex items-center justify-between py-3 text-white transition hover:text-white/70"
                onClick={() => setDrawerOpen(false)}
              >
                {t.home}
              </Link>
            </li>
            <li>
              <Link
                href={`/${lang}/yorushika`}
                className="flex items-center justify-between py-3 text-white transition hover:text-white/70"
                onClick={() => setDrawerOpen(false)}
              >
                ヨルシカ (Yorushika)
              </Link>
            </li>
            <li>
              <Link
                href={`/${lang}/yoasobi`}
                className="flex items-center justify-between py-3 text-white transition hover:text-white/70"
                onClick={() => setDrawerOpen(false)}
              >
                 YOASOBI (Yoasobi)
              </Link>
            </li>
            <li>
              <Link
                href={`/${lang}/zutomayo`}
                className="flex items-center justify-between py-3 text-white transition hover:text-white/70"
                onClick={() => setDrawerOpen(false)}
              >
                ずっと真夜中でいいのに。 (ZUTOMAYO)
              </Link>
            </li>
          </ul>
          <div className="mt-2 flex items-center gap-2 border-t border-white/10 pt-3">
            {LOCALES.map((locale) => (
              <Link
                key={locale.code}
                href={`/${locale.code}${rest}`}
                onClick={() => setDrawerOpen(false)}
                className={`rounded-full px-3 py-1 text-xs transition ${
                  locale.code === lang ? 'bg-white/20 font-semibold text-white' : 'text-white/60 hover:text-white'
                }`}
              >
                {locale.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  )
}
