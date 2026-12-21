import { describe, it, expect } from 'vitest'
import { listRailActions } from '../viewerRailActions'

const t = (k: string) => k
const names = ['NSFW', 'FAV', 'WIDE', 'EXTRA', 'SFW', 'PSFW']
const quickMovePaths = [
  { dir: 'D:\\out\\wp', zh: 'WPPR' },
  ...names.map((n) => ({ dir: `D:\\out\\wp\\-${n}`, zh: `WPPR/${n}` }))
]

describe('listRailActions', () => {
  it('lists delete, copies and moves in the fixed top-to-bottom order', () => {
    const res = listRailActions({ quickMovePaths, filePath: 'D:\\out\\a.png', t })
    expect(res.map((r) => r.menuKey)).toEqual([
      'deleteFiles',
      'copy-to-D:\\out\\wp\\-FAV',
      'copy-to-D:\\out\\wp\\-EXTRA',
      'move-to-D:\\out\\wp\\-SFW',
      'move-to-D:\\out\\wp\\-PSFW',
      'move-to-D:\\out\\wp\\-NSFW',
      'move-to-D:\\out\\wp\\-WIDE'
    ])
    expect(res[1]).toMatchObject({ label: 'copyTo WPPR/FAV', caption: 'FAV' })
    expect(res[3]).toMatchObject({ label: 'moveTo WPPR/SFW', caption: 'SFW' })
    expect(res.every((r) => !r.disabled)).toBe(true)
  })
  it('leaves out targets whose alias does not exist', () => {
    const res = listRailActions({ quickMovePaths: [quickMovePaths[2]], filePath: 'D:\\out\\a.png', t })
    expect(res.map((r) => r.icon)).toEqual(['delete', 'fav'])
  })
  it('disables only the folder the file is already in, ignoring slashes and drive case', () => {
    const res = listRailActions({ quickMovePaths, filePath: 'd:/out/wp/-SFW/a.png', t })
    expect(res.filter((r) => r.disabled).map((r) => r.icon)).toEqual(['sfw'])
  })
  it('does not disable for a file in a subfolder of the target', () => {
    const res = listRailActions({ quickMovePaths, filePath: 'D:\\out\\wp\\-SFW\\sub\\a.png', t })
    expect(res.some((r) => r.disabled)).toBe(false)
  })
})
