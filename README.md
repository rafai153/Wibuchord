# Wibuchord

Guitar & ukulele chord sheets built with Next.js and Supabase.

## Chord scrapers

Scrapers read `.env.local` (or environment variables) and write to Supabase using the service role key.

```bash
# u-Fret (Japanese artists; configured in scripts/scrape-ufret.ts)
npm run scrape:ufret

# ChordTela (Indonesian artists / chordtela.com/chord/<slug>)
npm run scrape:chordtela -- <artist-slug-or-url> [--limit N]

# Ultimate Guitar (artist name, slug, or artist page URL)
npm run scrape:ultimate-guitar -- <artist-name-or-url> [--limit N]

# Run all configured scrapers (u-Fret, ChordTela, Ultimate Guitar)
npm run scrape:all

# Download chord diagram PNGs for all chords currently stored in Supabase
npm run fetch:chord-images
```

Each source is upserted with `source` (`ufret`, `chordtela`, `ultimate-guitar`) and `source_url` attribution.
Songs already owned by another source are skipped instead of overwritten.
`--limit N` is useful for quick tests and does not prune existing rows.
Every parser validates source capo (>= 0) and chord names/order against the scraped page before saving; mismatches fail closed and skip the song.
See `skills.md` for the full scraping, validation, and deployment SOP.
