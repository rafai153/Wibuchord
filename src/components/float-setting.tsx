'use client'

import { useState, useEffect, useRef } from 'react'

type FloatSettingProps = {
  t: Record<string, string>
  targetId?: string
}

export function FloatSetting({ t, targetId = 'chord-sheet' }: FloatSettingProps) {
  const [open, setOpen] = useState(false)
  const [speed, setSpeed] = useState(21)
  const [scrolling, setScrolling] = useState(false)
  const rafRef = useRef<number>(0)

  useEffect(() => {
    if (!scrolling) return

    const el = document.getElementById(targetId)
    if (!el) return

    let last = performance.now()
    const step = (now: number) => {
      const dt = now - last
      last = now
      // speed 1-30 → px per second (slower = smaller)
      const pxPerSec = speed * 4
      el.scrollBy(0, (pxPerSec * dt) / 1000)
      rafRef.current = requestAnimationFrame(step)
    }
    rafRef.current = requestAnimationFrame(step)

    return () => cancelAnimationFrame(rafRef.current)
  }, [scrolling, speed, targetId])

  return (
    <>
      {/* Toggle button (fixed bottom-right) */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="fixed right-4 bottom-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg transition hover:bg-blue-700"
        aria-label={t.settings}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 1v6m0 6v6m-9-9h6m6 0h6m-4.2-6.8l4.2-4.2M6.8 17.2l-4.2 4.2m0-12.6l4.2 4.2m10.4 4.2l4.2 4.2" />
        </svg>
      </button>

      {/* Float panel (slide-up from bottom) */}
      <div
        className={`fixed right-0 bottom-0 left-0 z-30 rounded-t-3xl bg-zinc-100 px-6 pt-6 pb-10 shadow-[0_-4px_27px_rgba(0,0,0,0.12)] transition-transform duration-500 ${
          open ? 'translate-y-0' : 'translate-y-[105%]'
        }`}
      >
        {/* Head */}
        <div className="flex items-center justify-between border-b border-zinc-400 pb-3">
          <h2 className="text-lg font-bold">{t.settings}</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-sm text-blue-600 hover:underline"
          >
            {t.close}
          </button>
        </div>

        {/* Body */}
        <div className="mt-5 space-y-6">
          {/* Auto scroll speed */}
          <div>
            <h3 className="text-sm font-bold">{t.autoScrollSpeed}</h3>
            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSpeed((s) => Math.max(1, s - 1))}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-white transition hover:bg-blue-700"
                aria-label="slower"
              >
                −
              </button>
              <div className="flex flex-1 items-center">
                <input
                  type="range"
                  min={1}
                  max={30}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
              <button
                type="button"
                onClick={() => setSpeed((s) => Math.min(30, s + 1))}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-white transition hover:bg-blue-700"
                aria-label="faster"
              >
                +
              </button>
              <span className="ml-2 text-xs text-zinc-500">
                {t.speed} {speed}
              </span>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScrolling(true)}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                  scrolling ? 'bg-zinc-300 text-zinc-600' : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
                aria-label="play"
              >
                ▶
              </button>
              <button
                type="button"
                onClick={() => setScrolling(false)}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                  scrolling ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-zinc-300 text-zinc-600'
                }`}
                aria-label="pause"
              >
                ⏸
              </button>
            </div>
          </div>

          {/* Capo */}
          <div>
            <h3 className="text-sm font-bold">{t.capo}</h3>
            <p className="mt-2 text-xs text-zinc-500">{t.capoHint}</p>
          </div>
        </div>
      </div>
    </>
  )
}