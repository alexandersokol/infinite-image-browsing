export interface NamedFile { name: string; type: string }

export const buildMediaIndex = (files: NamedFile[], isMedia: (name: string) => boolean): number[] =>
  files.flatMap((f, i) => (f.type === 'file' && isMedia(f.name) ? [i] : []))

export const neighborFileIdx = (media: number[], fileIdx: number, delta: 1 | -1): number | null => {
  const pos = media.indexOf(fileIdx)
  if (pos === -1) return null
  return media[pos + delta] ?? null
}

/** Keep fileIdx if it is media; else the next media after it; else the last one before it. */
export const resolveCurrentFileIdx = (media: number[], fileIdx: number): number | null => {
  if (media.includes(fileIdx)) return fileIdx
  const after = media.find((i) => i > fileIdx)
  if (after !== undefined) return after
  for (let i = media.length - 1; i >= 0; i--) {
    if (media[i] < fileIdx) return media[i]
  }
  return null
}

export const middleEllipsis = (text: string, max: number): string => {
  if (text.length <= max) return text
  const keep = Math.max(max - 1, 2)
  const head = Math.ceil(keep / 2)
  const tail = keep - head
  return text.slice(0, head) + '…' + text.slice(text.length - tail)
}
