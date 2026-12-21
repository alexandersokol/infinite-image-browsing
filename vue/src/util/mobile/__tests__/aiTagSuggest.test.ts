import { describe, it, expect } from 'vitest'
import { buildAiTagMessages, pickTagsFromAiReply } from '../aiTagSuggest'

describe('aiTagSuggest', () => {
  it('builds system + user messages', () => {
    const msgs = buildAiTagMessages('1girl, cat ears', ['like', 'cat'])
    expect(msgs[0].role).toBe('system')
    expect(msgs[0].content).toContain('Available tags: like, cat')
    expect(msgs[1]).toEqual({ role: 'user', content: 'Please analyze this prompt and return matching tags: 1girl, cat ears' })
  })
  it('matches case-insensitively and by containment, skipping already applied', () => {
    const all = [{ id: 1, name: 'cat' }, { id: 2, name: 'catgirl' }, { id: 3, name: 'bird' }]
    const { matched, toAdd } = pickTagsFromAiReply(' Cat, dog ', all, new Set([1]))
    expect(matched.map((t) => t.id)).toEqual([1, 2])
    expect(toAdd.map((t) => t.id)).toEqual([2])
  })
  it('handles an empty reply', () => {
    expect(pickTagsFromAiReply('  ', [{ id: 1, name: 'cat' }], new Set())).toEqual({ matched: [], toAdd: [] })
  })
})
