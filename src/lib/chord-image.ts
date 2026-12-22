export function chordToImagePath(chord: string): string {
  const name = chord.trim().toLowerCase()
  if (!name) return ''

  let dir = name.substring(0, 1)
  if (name.length > 1) {
    const t = name.substring(1, 2)
    if (t === '#') dir += '1'
    else if (t === '♭') dir += '2'
  }

  const mapped = name
    .replace(/#/g, '1')
    .replace(/♭/g, '2')
    .replace(/\//g, '_')
    .replace(/\./g, '3')

  return `/chord_data/${dir}/${mapped}.png`
}