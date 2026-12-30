import type { ChordRow } from '../src/lib/types'

export function extractSheetChordNames(rows: ChordRow[]): string[] {
  const names: string[] = []
  for (const row of rows) {
    for (const segment of row.segments) {
      if (segment.type === 'chord') names.push(segment.name)
    }
  }
  return names
}

function fail(source: string, message: string): never {
  throw new Error(`[source-fidelity:${source}] ${message}`)
}

export function assertSourceCapo(source: string, capo: number): number {
  if (!Number.isInteger(capo) || capo < 0) {
    fail(source, `invalid capo_default=${capo} (must be a non-negative integer)`)
  }
  return capo
}

export function assertChordSequence(
  source: string,
  expected: string[],
  actual: string[],
  context: string
) {
  const length = Math.max(expected.length, actual.length)
  for (let i = 0; i < length; i++) {
    if (expected[i] !== actual[i]) {
      fail(
        source,
        `${context}: chord #${i + 1} mismatch (source "${expected[i] ?? '<missing>'}" vs parsed "${actual[i] ?? '<missing>'}")`
      )
    }
  }
}

export function assertChordSubsequence(
  source: string,
  expected: string[],
  actual: string[],
  context: string
) {
  let cursor = 0
  for (const name of expected) {
    let found = -1
    for (let i = cursor; i < actual.length; i++) {
      if (actual[i] === name) {
        found = i
        break
      }
    }
    if (found === -1) {
      fail(source, `${context}: source chord "${name}" is missing or out of order in parsed sheet`)
    }
    cursor = found + 1
  }
}
