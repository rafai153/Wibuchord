'use client'

import { useEffect, useState } from 'react'

type AutoScrollProps = {
  t: Record<string, string>
}

export function AutoScroll({ t }: AutoScrollProps) {
  const [speed, setSpeed] = useState(21)
  const [scrolling, setScrolling] = useState(false)

  useEffect(() => {
    if (!scrolling) return

    let raf = 0
    let last = performance.now()
    let pending = 0

    const step = (now: number) => {
      const dt = Math.min(now - last, 100)
      last = now

      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      if (atBottom) {
        setScrolling(false)
        return
      }

      pending += (speed * 4 * dt) / 1000
      const pixels = Math.floor(pending)
      if (pixels > 0) {
        pending -= pixels
        window.scrollBy(0, pixels)
      }

      raf = requestAnimationFrame(step)
    }

    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [scrolling, speed])

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setScrolling((value) => !value)}
        aria-pressed={scrolling}
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
          scrolling
            ? 'bg-blue-600 text-white hover:bg-blue-700'
            : 'bg-white text-zinc-700 ring-1 ring-zinc-300 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700 dark:hover:bg-zinc-800'
        }`}
        title={t.autoScrollHint}
      >
        <span aria-hidden>{scrolling ? '⏸' : '▶'}</span>
        {scrolling ? t.pause : t.play}
      </button>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSpeed((value) => Math.max(1, value - 1))}
          aria-label="slower"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-sm font-bold text-zinc-700 ring-1 ring-zinc-300 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700 dark:hover:bg-zinc-800"
        >
          −
        </button>
        <input
          type="range"
          min={1}
          max={30}
          value={speed}
          onChange={(event) => setSpeed(Number(event.target.value))}
          aria-label={t.autoScrollSpeed}
          className="w-24 accent-blue-600"
        />
        <button
          type="button"
          onClick={() => setSpeed((value) => Math.min(30, value + 1))}
          aria-label="faster"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-sm font-bold text-zinc-700 ring-1 ring-zinc-300 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700 dark:hover:bg-zinc-800"
        >
          +
        </button>
      </div>

      <span className="text-xs text-zinc-500 dark:text-zinc-400">
        {t.speed} {speed}
      </span>
    </div>
  )
}
