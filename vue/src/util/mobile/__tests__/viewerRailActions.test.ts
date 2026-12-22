import { describe, it, expect } from 'vitest'
import { listRailActions } from '../viewerRailActions'

const t = (k: string, named?: Record<string, unknown>) => (named ? `${k}(${String(named.tag)})` : k)
const tags = [{ id: 1, name: 'SFW' }, { id: 2, name: 'FAV' }]
const none = { shortcut: {}, tags }
const names = ['NSFW', 'FAV', 'WIDE', 'EXTRA', 'SFW', 'PSFW']
const quickMovePaths = [
  { dir: 'D:\\out\\wp', zh: 'WPPR' },
  ...names.map((n) => ({ dir: `D:\\out\\wp\\-${n}`, zh: `WPPR/${n}` }))
]

describe('listRailActions', () => {
  it('lists copies and moves in the fixed top-to-bottom order', () => {
    const res = listRailActions({ quickMovePaths, ...none, filePath: 'D:\\out\\a.png', t })
    expect(res.map((r) => r.menuKey)).toEqual([
      'copy-to-D:\\out\\wp\\-FAV',
      'copy-to-D:\\out\\wp\\-EXTRA',
      'move-to-D:\\out\\wp\\-SFW',
      'move-to-D:\\out\\wp\\-PSFW',
      'move-to-D:\\out\\wp\\-NSFW',
      'move-to-D:\\out\\wp\\-WIDE'
    ])
    expect(res[0]).toMatchObject({ label: 'copyTo WPPR/FAV', caption: 'FAV' })
    expect(res[2]).toMatchObject({ label: 'moveTo WPPR/SFW', caption: 'SFW' })
    expect(res.every((r) => !r.disabled)).toBe(true)
  })
  it('leaves out targets whose alias does not exist', () => {
    const res = listRailActions({ quickMovePaths: [quickMovePaths[2]], ...none, filePath: 'D:\\out\\a.png', t })
    expect(res.map((r) => r.icon)).toEqual(['fav'])
  })
  it('disables only the folder the file is already in, ignoring slashes and drive case', () => {
    const res = listRailActions({ quickMovePaths, ...none, filePath: 'd:/out/wp/-SFW/a.png', t })
    expect(res.filter((r) => r.disabled).map((r) => r.icon)).toEqual(['sfw'])
  })
  it('does not disable for a file in a subfolder of the target', () => {
    const res = listRailActions({ quickMovePaths, ...none, filePath: 'D:\\out\\wp\\-SFW\\sub\\a.png', t })
    expect(res.some((r) => r.disabled)).toBe(false)
  })
  it('a button does everything bound to the key of its move', () => {
    const shortcut = { 'move_to_D:\\out\\wp\\-SFW': 'Digit1', toggle_tag_SFW: 'Digit1' }
    const at = (filePath: string) => listRailActions({ quickMovePaths, shortcut, tags, filePath, t }).find((r) => r.icon === 'sfw')
    expect(at('D:\\out\\a.png')).toMatchObject({
      menuKey: 'run-shortcut-Digit1', label: 'quickTagLabel(SFW) + moveTo WPPR/SFW', disabled: false, leaves: true
    })
    // already there: only the tag is left to toggle, the image stays
    expect(at('D:\\out\\wp\\-SFW\\a.png')).toMatchObject({ disabled: false, leaves: false })
  })
  it('a second move on the same key keeps its own button action', () => {
    const shortcut = { 'move_to_D:\\out\\wp\\-SFW': 'Digit1', 'move_to_D:\\out\\wp\\-NSFW': 'Digit1' }
    const res = listRailActions({ quickMovePaths, shortcut, tags, filePath: 'D:\\out\\a.png', t })
    expect(res.find((r) => r.icon === 'nsfw')?.menuKey).toBe('run-shortcut-Digit1')
    expect(res.find((r) => r.icon === 'sfw')?.menuKey).toBe('move-to-D:\\out\\wp\\-SFW')
  })
})
