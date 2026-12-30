'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { Artist, SongSearchItem } from '@/lib/types'

type HomeArtist = Artist & { songCount: number }

type HomeSearchProps = {
  lang: string
  artists: HomeArtist[]
  songs: SongSearchItem[]
  labels: {
    searchSongs: string
    noSongs: string
    noSearchResults: string
    songCount: string
    capo: string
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

export function HomeSearch({ lang, artists, songs, labels }: HomeSearchProps) {
  const [query, setQuery] = useState('')
  const q = normalize(query)

  const filtered = q
    ? songs.filter(
        (song) =>
          normalize(song.title_ja).includes(q) ||
          normalize(song.title_romaji ?? '').includes(q) ||
          normalize(song.title_en ?? '').includes(q) ||
          normalize(song.slug).includes(q) ||
          normalize(song.artist_name).includes(q) ||
          normalize(song.artist_slug).includes(q)
      )
    : []

  return (
    <div>
      <div className="relative mb-8">
        <label htmlFor="home-search" className="sr-only">
          {labels.searchSongs}
        </label>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-zinc-400"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          id="home-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={labels.searchSongs}
          autoComplete="off"
          className="w-full rounded-xl border border-zinc-300 bg-white py-3 pr-4 pl-11 text-sm outline-none transition focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-400 dark:focus:ring-zinc-800"
        />
      </div>

      {!q ? (
        artists.length === 0 ? (
          <p className="text-zinc-500">{labels.noSongs}</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {artists.map((artist) => (
              <li key={artist.id}>
                <Link
                  href={`/${lang}/${artist.slug}`}
                  className="block rounded-xl border border-zinc-200 p-5 transition hover:border-zinc-400 hover:shadow-sm dark:border-zinc-800 dark:hover:border-zinc-600"
                >
                  <span className="text-lg font-semibold">{artist.name_ja}</span>
                  {artist.name_en && (
                    <span className="ml-2 text-sm text-zinc-500">{artist.name_en}</span>
                  )}
                  <p className="mt-1 text-xs text-zinc-400">
                    {artist.songCount} {labels.songCount}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : filtered.length === 0 ? (
        <p className="text-zinc-500">{labels.noSearchResults}</p>
      ) : (
        <>
          <p className="mb-2 text-sm text-zinc-500">
            {filtered.length} {labels.songCount}
          </p>
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {filtered.map((song) => (
              <li key={`${song.artist_slug}/${song.slug}`}>
                <Link
                  href={`/${lang}/${song.artist_slug}/${song.slug}`}
                  className="flex items-center justify-between gap-4 py-3 transition hover:bg-zinc-50 dark:hover:bg-zinc-900"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{song.title_ja}</span>
                    {song.title_romaji && (
                      <span className="ml-2 text-sm text-zinc-500">{song.title_romaji}</span>
                    )}
                    <span className="block text-xs text-zinc-500">{song.artist_name}</span>
                  </span>
                  <span className="shrink-0 text-xs text-zinc-500">
                    {labels.capo} {Math.max(0, song.capo_default)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
