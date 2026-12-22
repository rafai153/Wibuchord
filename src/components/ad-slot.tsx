import Script from 'next/script'

type AdSlotProps = {
  slot?: string
  format?: 'auto' | 'rectangle' | 'vertical' | 'horizontal'
  layout?: 'display' | 'in-article'
  className?: string
}

export function AdSlot({ slot, format = 'auto', layout = 'display', className = '' }: AdSlotProps) {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT

  if (!client) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 text-xs text-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-500 ${className}`}
        style={{ minHeight: 90 }}
      >
        Ad slot (set NEXT_PUBLIC_ADSENSE_CLIENT)
      </div>
    )
  }

  return (
    <div className={className}>
      <ins
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive="true"
        data-ad-layout={layout}
      />
      <Script id={`adsbygoogle-${slot ?? format}`} strategy="afterInteractive">
        {`(adsbygoogle = window.adsbygoogle || []).push({});`}
      </Script>
    </div>
  )
}

export function AdSenseHead() {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT
  if (!client) return null

  return (
    <Script
      async
      strategy="afterInteractive"
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`}
      crossOrigin="anonymous"
    />
  )
}