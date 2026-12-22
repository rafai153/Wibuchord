'use client'

import { useState } from 'react'
import type { ChordRow, Segment } from '@/lib/types'
import { ChordDiagram } from '@/components/chord-diagram'
import { ChordSheetToolbar } from '@/components/chord-sheet-toolbar'
import { AutoScroll } from '@/components/auto-scroll'

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

function transposeChord(name: string, semitones: number): string {
  const slash = name.split('/')
  return slash
    .map((part) => {
      const match = part.match(/^([A-G])([#b]?)(.*)$/)
      if (!match) return part

      const [, letter, accidental, suffix] = match
      const baseIndex = SHARP.indexOf(letter)
      const acc = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0
      const newIndex = (baseIndex + acc + semitones + 24) % 12

      const useFlat = ['F', 'D', 'A', 'E', 'C'].includes(SHARP[newIndex]) && semitones < 0
      const notes = useFlat ? FLAT : SHARP
      return `${notes[newIndex]}${suffix}`
    })
    .join('/')
}

type LyricSegment = Extract<Segment, { type: 'lyric' }>

type ChordSheetProps = {
  rows: ChordRow[]
  capoDefault: number
  locale: 'en' | 'ja' | 'id'
  t: Record<string, string>
}

export function ChordSheet({ rows, capoDefault, locale, t }: ChordSheetProps) {
  const [semitones, setSemitones] = useState(0)
  const [romajiEnabled, setRomajiEnabled] = useState(false)

  function hasKanji(text: string): boolean {
    return /[\p{Script=Han}]/u.test(text)
  }

  function renderLyricDual(lyric: LyricSegment) {
    const { text, romaji } = lyric

    if (!romajiEnabled || !romaji) {
      return <span className="inline-block">{text}</span>
    }

    if (!hasKanji(text)) {
      return <span className="inline-block">{romaji}</span>
    }

    return (
      <span className="inline-block">
        <span className="text-zinc-500 dark:text-zinc-400">{romaji}</span>
        <span className="mx-1 text-zinc-300 dark:text-zinc-600">/</span>
        <span className="text-zinc-700 dark:text-zinc-300">{text}</span>
      </span>
    )
  }

  return (
    <div>
      <section
        aria-label={t.features}
        className="mb-6 rounded-2xl border border-zinc-200 bg-zinc-50/80 p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/60"
      >
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          {t.features}
        </h2>
        <ChordSheetToolbar
          capoDefault={capoDefault}
          locale={locale}
          semitones={semitones}
          onTransposeChange={setSemitones}
          romajiEnabled={romajiEnabled}
          onRomajiToggle={() => setRomajiEnabled((enabled) => !enabled)}
        >
          <AutoScroll t={t} />
        </ChordSheetToolbar>
      </section>

      <div id="chord-sheet" className="space-y-3 leading-relaxed">
        {rows.map((row, i) => {
          if (row.segments.length === 0) {
            return <div key={i} className="h-1" />
          }

          const pairs: { chord: string; lyrics: LyricSegment[] }[] = []
          let currentChord = ''
          let currentLyrics: LyricSegment[] = []

          for (const seg of row.segments) {
            if (seg.type === 'chord') {
              if (currentChord || currentLyrics.length > 0) {
                pairs.push({ chord: currentChord, lyrics: currentLyrics })
              }
              currentChord = transposeChord(seg.name, semitones)
              currentLyrics = []
            } else {
              currentLyrics.push(seg)
            }
          }
          if (currentChord || currentLyrics.length > 0) {
            pairs.push({ chord: currentChord, lyrics: currentLyrics })
          }

          return (
            <div key={i} className="flex flex-wrap items-end gap-x-1.5 gap-y-3">
              {pairs.map((pair, j) => (
                <div key={j} className="inline-flex flex-col justify-end">
                  {pair.chord && <ChordDiagram chord={pair.chord} width={48} height={40} />}
                  {pair.chord && (
                    <span className="font-bold text-[14px] leading-5 text-rose-600 dark:text-rose-400">
                      {pair.chord}
                    </span>
                  )}
                  {pair.lyrics.length > 0 && (
                    <span className="mt-1 text-[16px] font-bold leading-6 text-zinc-700 dark:text-zinc-300">
                      {pair.lyrics.map((lyric, k) => (
                        <span key={k} className="inline-block">
                          {renderLyricDual(lyric)}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
