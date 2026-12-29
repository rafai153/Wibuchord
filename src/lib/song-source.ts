export type SongSourceMeta = {
  source: string
  source_url: string | null
}

const SOURCE_REF_PREFIX = '__wibuchord_source__:'

export function encodeSourceRef(meta: SongSourceMeta): string {
  return `${SOURCE_REF_PREFIX}${JSON.stringify(meta)}`
}

export function decodeSourceRef(value: string | null | undefined): SongSourceMeta | null {
  if (!value || !value.startsWith(SOURCE_REF_PREFIX)) return null
  try {
    const parsed = JSON.parse(value.slice(SOURCE_REF_PREFIX.length)) as Partial<SongSourceMeta>
    if (typeof parsed.source !== 'string' || !parsed.source) return null
    return {
      source: parsed.source,
      source_url: typeof parsed.source_url === 'string' ? parsed.source_url : null,
    }
  } catch {
    return null
  }
}

export function resolveSongSource(row: {
  source?: string | null
  source_url?: string | null
  ufret_id?: string | null
}): SongSourceMeta {
  if (row.source) {
    return { source: row.source, source_url: row.source_url ?? null }
  }

  return decodeSourceRef(row.ufret_id) ?? { source: 'ufret', source_url: null }
}
