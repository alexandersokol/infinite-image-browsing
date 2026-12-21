export interface AlphabetTag { name: string; display_name?: string | null }

export const groupTagsAlphabetically = <T extends AlphabetTag>(
  tags: T[],
  getSpell: (char: string) => unknown
): [string, T[]][] => {
  const groups: Record<string, T[]> = {}
  for (const tag of tags) {
    const char = tag.display_name?.[0] || tag.name?.[0] || ''
    let pos = '#'
    if (/[a-z]/i.test(char)) {
      pos = char.toUpperCase()
    } else if (/[\u4e00-\u9fa5]/.test(char)) {
      try {
        pos = /^\[?(\w)/.exec(getSpell(char) + '')?.[1] ?? '#'
      } catch (error) {
        console.log('err', error)
      }
    }
    pos = pos.toUpperCase()
    ;(groups[pos] ||= []).push(tag)
  }
  return Object.entries(groups).sort((a, b) => a[0].charCodeAt(0) - b[0].charCodeAt(0))
}
