'use client'

import { useState, type ReactNode } from 'react'

type ChordSheetToolbarProps = {
  capo: number
  onCapoChange: (capo: number) => void
  locale: 'en' | 'ja' | 'id'
  semitones: number
  onTransposeChange: (semitones: number) => void
  canReset: boolean
  onReset: () => void
  hint?: string
  romajiEnabled: boolean
  onRomajiToggle: () => void
  children?: ReactNode
}

export function ChordSheetToolbar({
  capo,
  onCapoChange,
  locale,
  semitones,
  onTransposeChange,
  canReset,
  onReset,
  hint,
  romajiEnabled,
  onRomajiToggle,
  children,
}: ChordSheetToolbarProps) {
  const [instrument, setInstrument] = useState('guitar')

  const labels = {
    en: {
      capo: 'Capo',
      transpose: 'Transpose',
      reset: 'Reset',
      instrument: 'Instrument',
      guitar: 'Guitar',
      ukulele: 'Ukulele',
      piano: 'Piano',
      bass: 'Bass',
      powerChords: 'Power Chords',
      romaji: 'Romaji',
    },
    ja: {
      capo: 'カポ',
      transpose: 'トランスポーズ',
      reset: 'リセット',
      instrument: '楽器',
      guitar: 'ギター',
      ukulele: 'ウクレレ',
      piano: 'ピアノ',
      bass: 'ベース',
      powerChords: 'パワーコード',
      romaji: 'ローマ字',
    },
    id: {
      capo: 'Capo',
      transpose: 'Transposisi',
      reset: 'Reset',
      instrument: 'Instrumen',
      guitar: 'Gitar',
      ukulele: 'Ukulele',
      piano: 'Piano',
      bass: 'Bass',
      powerChords: 'Power Chords',
      romaji: 'Romaji',
    },
  }[locale]

  function handleTranspose(delta: number) {
    onTransposeChange(Math.max(-6, Math.min(6, semitones + delta)))
  }

  function handleCapoChange(delta: number) {
    onCapoChange(Math.max(0, Math.min(12, capo + delta)))
  }

  const instruments = [
    { id: 'guitar', label: labels.guitar },
    { id: 'ukulele', label: labels.ukulele },
    { id: 'piano', label: labels.piano },
    { id: 'bass', label: labels.bass },
    { id: 'power', label: labels.powerChords },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          {labels.instrument}
        </span>
        <div className="flex flex-wrap gap-1">
          {instruments.map((inst) => (
            <button
              key={inst.id}
              type="button"
              onClick={() => setInstrument(inst.id)}
              aria-pressed={instrument === inst.id}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                instrument === inst.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-zinc-700 ring-1 ring-zinc-300 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700 dark:hover:bg-zinc-800'
              }`}
            >
              {inst.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            {labels.capo}
          </span>
          <button
            type="button"
            onClick={() => handleCapoChange(-1)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white font-bold ring-1 ring-zinc-300 hover:bg-zinc-100 dark:bg-zinc-900 dark:ring-zinc-700 dark:hover:bg-zinc-800"
            aria-label="capo down"
          >
            −
          </button>
          <span className="min-w-8 text-center text-sm font-bold">{capo}</span>
          <button
            type="button"
            onClick={() => handleCapoChange(1)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white font-bold ring-1 ring-zinc-300 hover:bg-zinc-100 dark:bg-zinc-900 dark:ring-zinc-700 dark:hover:bg-zinc-800"
            aria-label="capo up"
          >
            +
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            {labels.transpose}
          </span>
          <button
            type="button"
            onClick={() => handleTranspose(-1)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white font-bold ring-1 ring-zinc-300 hover:bg-zinc-100 dark:bg-zinc-900 dark:ring-zinc-700 dark:hover:bg-zinc-800"
            aria-label="transpose down"
          >
            −
          </button>
          <span className="min-w-8 text-center text-sm font-bold">
            {semitones >= 0 ? `+${semitones}` : semitones}
          </span>
          <button
            type="button"
            onClick={() => handleTranspose(1)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white font-bold ring-1 ring-zinc-300 hover:bg-zinc-100 dark:bg-zinc-900 dark:ring-zinc-700 dark:hover:bg-zinc-800"
            aria-label="transpose up"
          >
            +
          </button>
          {canReset && (
            <button
              type="button"
              onClick={onReset}
              className="ml-1 rounded-full bg-white px-3 py-1 text-xs ring-1 ring-zinc-300 hover:bg-zinc-100 dark:bg-zinc-900 dark:ring-zinc-700 dark:hover:bg-zinc-800"
            >
              {labels.reset}
            </button>
          )}
        </div>
      </div>

      {hint && <p className="-mt-1 text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <button
          type="button"
          onClick={onRomajiToggle}
          aria-pressed={romajiEnabled}
          className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
            romajiEnabled
              ? 'bg-blue-600 text-white'
              : 'bg-white text-zinc-700 ring-1 ring-zinc-300 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700 dark:hover:bg-zinc-800'
          }`}
        >
          {labels.romaji}
        </button>

        {children && <div className="flex min-w-0 flex-1 justify-start sm:justify-end">{children}</div>}
      </div>
    </div>
  )
}
