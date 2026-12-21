import { describe, it, expect } from 'vitest'
import { flattenPanes, paneTitle, pickActivePaneKey, removePane } from '../panes'

describe('flattenPanes', () => {
  it('lists panes across tabs with their indices', () => {
    const res = flattenPanes([{ panes: [{ key: 'a' }, { key: 'b' }] }, { panes: [{ key: 'c' }] }])
    expect(res).toEqual([
      { tabIdx: 0, paneIdx: 0, pane: { key: 'a' } },
      { tabIdx: 0, paneIdx: 1, pane: { key: 'b' } },
      { tabIdx: 1, paneIdx: 0, pane: { key: 'c' } }
    ])
  })
})

describe('pickActivePaneKey', () => {
  it('initial load uses the preferred key, else the first', () => {
    expect(pickActivePaneKey(['a', 'b'], [], '', 'b')).toBe('b')
    expect(pickActivePaneKey(['a', 'b'], [], '')).toBe('a')
  })
  it('a newly added pane becomes active', () => {
    expect(pickActivePaneKey(['a', 'b', 'c'], ['a', 'b'], 'a')).toBe('c')
  })
  it('keeps the current pane when nothing was added', () => {
    expect(pickActivePaneKey(['a', 'b'], ['a', 'b'], 'b')).toBe('b')
  })
  it('when the current pane is removed, picks the one that took its place', () => {
    expect(pickActivePaneKey(['a', 'c'], ['a', 'b', 'c'], 'b')).toBe('c')
    expect(pickActivePaneKey(['a'], ['a', 'b'], 'b')).toBe('a')
  })
  it('a full replacement (workspace restore) uses the preferred key', () => {
    expect(pickActivePaneKey(['x', 'y'], ['a'], 'a', 'y')).toBe('y')
  })
  it('returns empty when there are no panes', () => {
    expect(pickActivePaneKey([], ['a'], 'a')).toBe('')
  })
})

describe('removePane', () => {
  it('removes a pane and moves the tab key to its left neighbour', () => {
    const tabs = [{ panes: [{ key: 'a' }, { key: 'b' }], key: 'b', id: 't1' }]
    removePane(tabs, 0, 'b', () => ({ key: 'e' }), () => 'n')
    expect(tabs).toEqual([{ panes: [{ key: 'a' }], key: 'a', id: 't1' }])
  })
  it('removing the last pane leaves a fresh empty tab', () => {
    const tabs = [{ panes: [{ key: 'a' }], key: 'a', id: 't1' }]
    removePane(tabs, 0, 'a', () => ({ key: 'e' }), () => 'n')
    expect(tabs).toEqual([{ panes: [{ key: 'e' }], key: 'e', id: 'n' }])
  })
})

describe('paneTitle', () => {
  it('uses a string name, else the fallback', () => {
    expect(paneTitle({ name: 'Local' })).toBe('Local')
    expect(paneTitle({ name: {}, nameFallbackStr: 'F' })).toBe('F')
    expect(paneTitle({ name: {} })).toBe('')
  })
})
