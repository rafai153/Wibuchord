'use client'

import { useState } from 'react'
import { chordToImagePath } from '@/lib/chord-image'

type ChordDiagramProps = {
  chord: string
  width?: number
  height?: number
}

export function ChordDiagram({ chord, width = 48, height = 40 }: ChordDiagramProps) {
  const src = chordToImagePath(chord)
  const [failed, setFailed] = useState(false)

  if (!src || failed) {
    return (
      <span
        className="inline-flex items-center justify-center rounded border border-zinc-300 bg-zinc-100 text-[10px] font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
        style={{ width, height }}
      >
        {chord}
      </span>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={chord}
      width={width}
      height={height}
      className="inline-block"
      style={{ width, height }}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  )
}
