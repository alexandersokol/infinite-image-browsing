import { describe, it, expect } from 'vitest'
import { groupTagsAlphabetically } from '../tagAlphabet'

const tag = (name: string, display_name: string | null = null) => ({ name, display_name })

describe('groupTagsAlphabetically', () => {
  it('groups by first letter, # first, keeps input order inside groups', () => {
    const res = groupTagsAlphabetically([tag('apple'), tag('Banana'), tag('1x'), tag('avocado')], () => '')
    expect(res.map(([k, v]) => [k, v.map((x) => x.name)])).toEqual([
      ['#', ['1x']],
      ['A', ['apple', 'avocado']],
      ['B', ['Banana']]
    ])
  })
  it('prefers display_name', () => {
    expect(groupTagsAlphabetically([tag('zzz', 'Alpha')], () => '')[0][0]).toBe('A')
  })
  it('uses pinyin for chinese and # when it fails', () => {
    expect(groupTagsAlphabetically([tag('猫')], () => '[mao]')[0][0]).toBe('M')
    expect(groupTagsAlphabetically([tag('猫')], () => { throw new Error('x') })[0][0]).toBe('#')
  })
})
