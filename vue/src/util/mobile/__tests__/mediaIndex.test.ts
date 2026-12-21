import { describe, it, expect } from 'vitest'
import { buildMediaIndex, middleEllipsis, neighborFileIdx, resolveCurrentFileIdx } from '../mediaIndex'

const files = [
  { name: 'sub', type: 'dir' },
  { name: '1.png', type: 'file' },
  { name: 'notes.txt', type: 'file' },
  { name: '2.mp4', type: 'file' },
  { name: '3.jpg', type: 'file' }
]
const isMedia = (n: string) => /\.(png|jpg|mp4)$/.test(n)
const media = buildMediaIndex(files, isMedia)

describe('mediaIndex', () => {
  it('keeps only media files, as indices into files', () => {
    expect(media).toEqual([1, 3, 4])
  })
  it('finds neighbours', () => {
    expect(neighborFileIdx(media, 3, 1)).toBe(4)
    expect(neighborFileIdx(media, 3, -1)).toBe(1)
    expect(neighborFileIdx(media, 4, 1)).toBeNull()
    expect(neighborFileIdx(media, 1, -1)).toBeNull()
    expect(neighborFileIdx(media, 2, 1)).toBeNull()
  })
  it('resolves the current index after the list changed', () => {
    expect(resolveCurrentFileIdx(media, 3)).toBe(3)
    expect(resolveCurrentFileIdx(media, 2)).toBe(3)
    expect(resolveCurrentFileIdx(media, 9)).toBe(4)
    expect(resolveCurrentFileIdx([1], 0)).toBe(1)
    expect(resolveCurrentFileIdx([], 0)).toBeNull()
  })
  it('ellipsizes in the middle', () => {
    expect(middleEllipsis('short.png', 20)).toBe('short.png')
    const r = middleEllipsis('a_very_long_file_name_0042.png', 16)
    expect(r).toHaveLength(16)
    expect(r.startsWith('a_very_l')).toBe(true)
    expect(r.endsWith('042.png')).toBe(true)
    expect(r).toContain('…')
  })
})
