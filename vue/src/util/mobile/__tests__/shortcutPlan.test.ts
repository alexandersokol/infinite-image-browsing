import { describe, it, expect } from 'vitest'
import {
  actionsForKeys, fileSteps, finalAction, listShortcutRows, stepsKeepTags, stepsLeaveFolder, tagChange
} from '../../shortcutPlan'
import { addShortcutKey, isCompleteShortcut, removeShortcutKey } from '../../shortcut'

const tags = [{ id: 1, name: 'SFW' }, { id: 2, name: 'PSFW' }, { id: 3, name: 'FAV' }]
const quickMovePaths = ['SFW', 'PSFW', 'FAV'].map((n) => ({ dir: `D:\\wp\\-${n}`, zh: n }))
const t = (k: string, named?: Record<string, unknown>) => (named ? `${k}(${String(named.tag)})` : k)
const ctx = (shortcut: Record<string, string | undefined>) => ({ shortcut, tags, quickMovePaths, t })
const img = 'D:\\out\\a.png'

// the user's cases
const real = ctx({
  delete: 'KeyX', download: '',
  'move_to_D:\\wp\\-SFW': 'Digit1', toggle_tag_SFW: 'Digit1',
  'move_to_D:\\wp\\-PSFW': 'Digit2', toggle_tag_FAV: 'Digit2', toggle_tag_PSFW: 'Digit2'
})
const boundTags = (keys: string, c = real) => actionsForKeys(keys, c).flatMap((a) => (a.tagId === undefined ? [] : [a.tagId]))

describe('several actions on one key', () => {
  it('1: SFW tag, then move to SFW', () => {
    expect(boundTags('Digit1')).toEqual([1])
    expect(fileSteps(actionsForKeys('Digit1', real), [img])).toEqual(['move-to-D:\\wp\\-SFW'])
  })
  it('2: PSFW and FAV tags, then move to PSFW', () => {
    expect(boundTags('Digit2')).toEqual([2, 3])
    expect(fileSteps(actionsForKeys('Digit2', real), [img])).toEqual(['move-to-D:\\wp\\-PSFW'])
  })
  it('copies run before the move', () => {
    const c = ctx({ 'move_to_D:\\wp\\-SFW': 'KeyA', 'copy_to_D:\\wp\\-FAV': 'KeyA', download: 'KeyA' })
    expect(fileSteps(actionsForKeys('KeyA', c), [img])).toEqual(['copy-to-D:\\wp\\-FAV', 'download', 'move-to-D:\\wp\\-SFW'])
  })
  it('only one move runs, and a move wins over delete', () => {
    const c = ctx({ delete: 'KeyA', 'move_to_D:\\wp\\-SFW': 'KeyA', 'move_to_D:\\wp\\-FAV': 'KeyA' })
    const actions = actionsForKeys('KeyA', c)
    expect(finalAction(actions)?.action).toBe('move_to_D:\\wp\\-SFW')
    expect(fileSteps(actions, [img])).toEqual(['move-to-D:\\wp\\-SFW'])
    // already in SFW: must not fall through to the other move or to delete
    expect(fileSteps(actions, ['d:/wp/-SFW/a.png'])).toEqual([])
  })
  it('unbound or empty keys do nothing', () => {
    expect(actionsForKeys('KeyZ', real)).toEqual([])
    expect(actionsForKeys('', real)).toEqual([])
  })
  it('a folder no longer listed runs alone, but never next to visible actions', () => {
    const gone = { 'move_to_D:\\gone': 'KeyF' }
    expect(actionsForKeys('KeyF', ctx(gone)).map((a) => a.menuKey)).toEqual(['move-to-D:\\gone'])
    expect(actionsForKeys('KeyF', ctx({ ...gone, toggle_tag_FAV: 'KeyF' })).map((a) => a.menuKey)).toEqual(['toggle-tag-3'])
  })
})

describe('tagChange', () => {
  it('one tag: on, then off', () => {
    expect(tagChange([1], [[]], false)).toEqual({ add: [1], remove: [] })
    expect(tagChange([1], [[1, 9]], false)).toEqual({ add: [], remove: [1] })
  })
  it('several tags: adds the missing ones, then removes all, then adds all', () => {
    expect(tagChange([2, 3], [[3]], false)).toEqual({ add: [2], remove: [] })
    expect(tagChange([2, 3], [[2, 3]], false)).toEqual({ add: [], remove: [2, 3] })
    expect(tagChange([2, 3], [[]], false)).toEqual({ add: [2, 3], remove: [] })
  })
  it('never removes when the key also moves or copies', () => {
    expect(tagChange([1], [[1]], true)).toEqual({ add: [], remove: [] })
  })
  it('several images: adds while any image misses a tag', () => {
    expect(tagChange([1], [[1], []], true)).toEqual({ add: [1], remove: [] })
  })
})

describe('step kinds', () => {
  it('tells what keeps tags and what leaves the folder', () => {
    expect([stepsKeepTags(['copy-to-x']), stepsLeaveFolder(['copy-to-x'])]).toEqual([true, false])
    expect([stepsKeepTags(['move-to-x']), stepsLeaveFolder(['move-to-x'])]).toEqual([true, true])
    expect([stepsKeepTags(['download']), stepsLeaveFolder(['download'])]).toEqual([false, false])
  })
})

describe('listShortcutRows', () => {
  it('shows one row per key', () => {
    expect(listShortcutRows(real)).toEqual([
      { keys: 'Digit1', label: 'quickTagLabel(SFW) + moveTo SFW', menuKey: 'run-shortcut-Digit1', tagIds: [1] },
      { keys: 'Digit2', label: 'quickTagLabel(PSFW, FAV) + moveTo PSFW', menuKey: 'run-shortcut-Digit2', tagIds: [2, 3] },
      { keys: 'KeyX', label: 'deleteSelected', menuKey: 'run-shortcut-KeyX', tagIds: [] }
    ])
  })
})

describe('several keys for one action', () => {
  const c = ctx({
    'copy_to_D:\\wp\\-FAV': 'KeyQ', toggle_tag_FAV: 'Digit2, KeyQ',
    'move_to_D:\\wp\\-PSFW': 'Digit2', toggle_tag_PSFW: 'Digit2', 'move_to_D:\\gone': 'KeyF, KeyG'
  })
  it('the FAV tag runs on 2 and on Q', () => {
    expect(actionsForKeys('KeyQ', c).map((a) => a.menuKey)).toEqual(['toggle-tag-3', 'copy-to-D:\\wp\\-FAV'])
    expect(boundTags('Digit2', c)).toEqual([2, 3])
    expect(actionsForKeys('Digit2, KeyQ', c)).toEqual([])
    expect(actionsForKeys('KeyG', c).map((a) => a.menuKey)).toEqual(['move-to-D:\\gone'])
  })
  it('lists a row for each key', () => {
    expect(listShortcutRows(c).map((r) => [r.keys, r.label])).toEqual([
      ['Digit2', 'quickTagLabel(PSFW, FAV) + moveTo PSFW'],
      ['KeyQ', 'quickTagLabel(FAV) + copyTo FAV']
    ])
  })
  it('adds and removes keys without duplicates; one key is stored as before', () => {
    expect(addShortcutKey('', 'KeyQ')).toBe('KeyQ')
    expect(addShortcutKey(undefined, 'KeyQ')).toBe('KeyQ')
    expect(addShortcutKey('Digit2', 'Shift + KeyQ')).toBe('Digit2, Shift + KeyQ')
    expect(addShortcutKey('Digit2, KeyQ', 'KeyQ')).toBe('Digit2, KeyQ')
    expect(removeShortcutKey('Digit2, KeyQ', 'Digit2')).toBe('KeyQ')
    expect(removeShortcutKey('KeyQ', 'KeyQ')).toBe('')
  })
  it('modifiers alone are not a key', () => {
    expect(['Shift', 'Ctrl', 'Cmd', 'Shift + Ctrl', ''].some(isCompleteShortcut)).toBe(false)
    expect(['KeyA', 'Digit1', 'Shift + Ctrl + KeyA', 'Shift + Esc', 'Esc'].every(isCompleteShortcut)).toBe(true)
  })
})
