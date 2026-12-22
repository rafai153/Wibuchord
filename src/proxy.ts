import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { defaultLocale, locales } from '@/lib/i18n'

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  const hasLocale = locales.some(
    (locale) => pathname === `/${locale}` || pathname.startsWith(`/${locale}/`)
  )
  if (hasLocale) return

  const accept = request.headers.get('accept-language') ?? ''
  const preferred = accept
    .split(',')
    .map((part) => part.split(';')[0].trim().toLowerCase())
    .find((tag) => locales.some((locale) => locale === tag || tag.startsWith(`${locale}-`)))

  const locale =
    locales.find((l) => preferred === l) ??
    locales.find((l) => preferred?.startsWith(`${l}-`)) ??
    defaultLocale

  request.nextUrl.pathname = `/${locale}${pathname}`
  return NextResponse.redirect(request.nextUrl)
}

export const config = {
  matcher: '/((?!_next|api|favicon.ico|.*\\.).*)',
}