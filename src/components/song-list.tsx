'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { SongListItem } from '@/lib/types'

type SongListProps = {
  lang: string
  artistSlug: string
  songs: SongListItem[]
  labels: {
    searchSongs: string
    capo: string
    noSongs: string
  }
}

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function SongList({ lang, artistSlug, songs, labels }: SongListProps) {
  const [query, setQuery] = useState('')

  const filtered = songs.filter((song) => {
    const q = normalize(query)
    if (!q) return true
    return (
      normalize(song.title_ja).includes(q) ||
      normalize(song.title_romaji ?? '').includes(q) ||
      normalize(song.title_en ?? '').includes(q) ||
      normalize(song.slug).includes(q)
    )
  })

  return (
    <div>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={labels.searchSongs}
        className="mb-4 w-full rounded-lg border border-zinc-300 px-4 py-2 text-sm outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900"
      />

      {filtered.length === 0 ? (
        <p className="text-zinc-500">{labels.noSongs}</p>
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {filtered.map((song) => (
            <li key={song.slug}>
              <Link
                href={`/${lang}/${artistSlug}/${song.slug}`}
                className="flex items-center justify-between py-3 transition hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                <span>
                  <span className="font-medium">{song.title_ja}</span>
                  {song.title_romaji && (
                    <span className="ml-2 text-sm text-zinc-500">{song.title_romaji}</span>
                  )}
                </span>
                <span className="text-xs text-zinc-500">
                  {labels.capo} {song.capo_default}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}