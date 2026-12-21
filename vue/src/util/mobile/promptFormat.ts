export const escapeHtml = (s: string) => s
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

const getTextLength = (text: string): number => {
  let length = 0
  for (const char of text) {
    length += /[\u4e00-\u9fa5]/.test(char) ? 3 : 1
  }
  return length
}

const isTagStylePrompt = (tags: string[]): boolean => {
  if (tags.length === 0) return false
  let totalLength = 0
  for (const tag of tags) {
    const tagLength = getTextLength(tag)
    totalLength += tagLength
    if (tagLength > 50) return false
  }
  return totalLength / tags.length <= 30
}

/** Input must already be HTML-escaped (see escapeHtml). */
export const spanWrap = (text: string, showComma: boolean): string => {
  if (!text) return ''
  const specBreakTag = 'BREAK'
  const values = text
    .replace(/&gt;\s/g, '> ,')
    .replace(/\sBREAK\s/g, ',' + specBreakTag + ',')
    .split(/[\n,]+/)
    .map((v) => v.trim())
    .filter((v) => v)
  if (!isTagStylePrompt(values)) {
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line)
      .map((line) => `<p class="natural-text">${line}</p>`)
      .join('')
  }
  const frags = [] as string[]
  let parenthesisActive = false
  for (const value of values) {
    if (value === specBreakTag) {
      frags.push('<br><span class="tag" style="color:var(--zp-secondary)">BREAK</span><br>')
      continue
    }
    if (!parenthesisActive) parenthesisActive = value.includes('(')
    const classList = ['tag']
    if (parenthesisActive) classList.push('has-parentheses')
    if (value.length < 32) classList.push('short-tag')
    frags.push(`<span class="${classList.join(' ')}">${value}</span>`)
    if (parenthesisActive) parenthesisActive = !value.includes(')')
  }
  return frags.join(showComma ? ',' : ' ')
}
