import Link from 'next/link'

type SiteFooterProps = {
  lang: string
  t: Record<string, string>
}

export function SiteFooter({ lang, t }: SiteFooterProps) {
  return (
    <footer className="mt-10 w-full bg-[#d6dbe0] py-10 pb-6 text-zinc-700">
      <div className="mx-auto max-w-7xl px-4">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Link href={`/${lang}`} className="text-lg font-bold text-zinc-900">
              wibuchord
            </Link>
            <p className="mt-2 text-xs text-zinc-600">{t.siteTagline}</p>
            <div className="mt-4 flex gap-4">
              <a
                href="https://x.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X"
                className="text-zinc-600 hover:text-zinc-900"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a
                href="https://youtube.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="YouTube"
                className="text-zinc-600 hover:text-zinc-900"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
              </a>
            </div>
          </div>

          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">{t.artists}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href={`/${lang}`} className="hover:text-zinc-900 hover:underline">
                  {t.home}
                </Link>
              </li>
              <li>
                <Link href={`/${lang}/yorushika`} className="hover:text-zinc-900 hover:underline">
                  ヨルシカ
                </Link>
              </li>
              <li>
                <Link href={`/${lang}/yoasobi`} className="hover:text-zinc-900 hover:underline">
                  YOASOBI
                </Link>
              </li>
              <li>
                <Link href={`/${lang}/zutomayo`} className="hover:text-zinc-900 hover:underline">
                  ずっと真夜中でいいのに。
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">{t.features}</h2>
            <ul className="mt-3 space-y-2 text-sm text-zinc-600">
              <li>{t.transpose}</li>
              <li>{t.capo}</li>
              <li>{t.romajiLabel}</li>
              <li>{t.autoScroll}</li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Language</h2>
            <ul className="mt-3 flex flex-wrap gap-2 text-sm">
              <li>
                <Link
                  href="/en"
                  className={`rounded-full px-3 py-1 ring-1 ring-zinc-400/60 hover:bg-zinc-200/60 ${
                    lang === 'en' ? 'bg-zinc-200 font-semibold text-zinc-900' : ''
                  }`}
                >
                  English
                </Link>
              </li>
              <li>
                <Link
                  href="/ja"
                  className={`rounded-full px-3 py-1 ring-1 ring-zinc-400/60 hover:bg-zinc-200/60 ${
                    lang === 'ja' ? 'bg-zinc-200 font-semibold text-zinc-900' : ''
                  }`}
                >
                  日本語
                </Link>
              </li>
              <li>
                <Link
                  href="/id"
                  className={`rounded-full px-3 py-1 ring-1 ring-zinc-400/60 hover:bg-zinc-200/60 ${
                    lang === 'id' ? 'bg-zinc-200 font-semibold text-zinc-900' : ''
                  }`}
                >
                  Indonesia
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <p className="mt-8 border-t border-zinc-400/40 pt-4 text-xs text-zinc-500">
          {t.footer} · {t.attribution}
        </p>
      </div>
    </footer>
  )
}
