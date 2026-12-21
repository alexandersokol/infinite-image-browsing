import { describe, it, expect } from 'vitest'
import { listAssignedShortcutActions, shortcutActionToMenuKey } from '../shortcutActions'

const tags = [{ id: 7, name: 'like' }, { id: 9, name: 'nsfw' }]
const quickMovePaths = [{ dir: 'D:/out/keep', zh: 'Keep' }]
const t = (k: string, named?: Record<string, unknown>) => (named ? `${k}(${String(named.tag)})` : k)

describe('shortcutActionToMenuKey', () => {
  it('maps built-in actions', () => {
    expect(shortcutActionToMenuKey('delete', tags)).toBe('deleteFiles')
    expect(shortcutActionToMenuKey('download', tags)).toBe('download')
  })
  it('maps a tag toggle by tag name to the tag id', () => {
    expect(shortcutActionToMenuKey('toggle_tag_nsfw', tags)).toBe('toggle-tag-9')
  })
  it('returns null for a tag that no longer exists', () => {
    expect(shortcutActionToMenuKey('toggle_tag_gone', tags)).toBeNull()
  })
  it('maps copy and move targets', () => {
    expect(shortcutActionToMenuKey('copy_to_D:/out/keep', tags)).toBe('copy-to-D:/out/keep')
    expect(shortcutActionToMenuKey('move_to_D:/out/keep', tags)).toBe('move-to-D:/out/keep')
  })
  it('returns null for unknown actions', () => {
    expect(shortcutActionToMenuKey('something', tags)).toBeNull()
  })
})

describe('listAssignedShortcutActions', () => {
  it('lists only actions with a key, in settings order', () => {
    const shortcut = { delete: 'KeyD', download: '', toggle_tag_like: 'KeyL', 'move_to_D:/out/keep': 'Shift + KeyM' }
    const res = listAssignedShortcutActions({ shortcut, tags, quickMovePaths, t })
    expect(res.map((r) => r.action)).toEqual(['delete', 'toggle_tag_like', 'move_to_D:/out/keep'])
    expect(res[0]).toMatchObject({ label: 'deleteSelected', keys: 'KeyD', menuKey: 'deleteFiles' })
    expect(res[1]).toMatchObject({ label: 'toggleTagSelection(like)', menuKey: 'toggle-tag-7', tagId: 7 })
    expect(res[2]).toMatchObject({ label: 'moveTo Keep', keys: 'Shift + KeyM', menuKey: 'move-to-D:/out/keep' })
  })
  it('returns an empty list when nothing is assigned', () => {
    expect(listAssignedShortcutActions({ shortcut: { delete: '', download: '' }, tags, quickMovePaths, t })).toEqual([])
  })
})
