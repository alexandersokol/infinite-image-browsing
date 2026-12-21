import { describe, it, expect } from 'vitest'
import { flattenPanes, paneTitle, pickActivePaneKey, removePane, replacePane } from '../panes'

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

describe('replacePane', () => {
  const mk = (key: string, type = 'local') => ({ key, type })
  it('swaps the pane in place and focuses the new one', () => {
    const tabs = [{ key: 'b', panes: [mk('a'), mk('b'), mk('c')] }]
    expect(replacePane(tabs, 'b', mk('n', 'empty'))).toBe(true)
    expect(tabs[0].panes.map((p) => p.key)).toEqual(['a', 'n', 'c'])
    expect(tabs[0].key).toBe('n')
  })
  it('finds the pane in a later tab', () => {
    const tabs = [{ key: 'a', panes: [mk('a')] }, { key: 'x', panes: [mk('x')] }]
    expect(replacePane(tabs, 'x', mk('n', 'empty'))).toBe(true)
    expect(tabs[1].panes[0].key).toBe('n')
    expect(tabs[0].key).toBe('a')
  })
  it('does nothing on the start page itself', () => {
    const tabs = [{ key: 'e', panes: [mk('e', 'empty')] }]
    expect(replacePane(tabs, 'e', mk('n', 'empty'))).toBe(false)
    expect(tabs[0].panes[0].key).toBe('e')
  })
  it('does nothing for an unknown key', () => {
    const tabs = [{ key: 'a', panes: [mk('a')] }]
    expect(replacePane(tabs, 'zz', mk('n', 'empty'))).toBe(false)
  })
})
