import { describe, it, expect } from 'vitest'
import { escapeHtml, spanWrap } from '../promptFormat'

describe('promptFormat', () => {
  it('escapes html', () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;')
  })
  it('returns empty for empty input', () => {
    expect(spanWrap('', false)).toBe('')
  })
  it('wraps tag-style prompts in spans', () => {
    const html = spanWrap('1girl, solo, (masterpiece:1.2), smile', false)
    expect(html).toContain('<span class="tag short-tag">1girl</span>')
    expect(html).toContain('<span class="tag has-parentheses short-tag">(masterpiece:1.2)</span>')
    expect(html).toContain('</span> <span')
  })
  it('joins with commas when showComma is on', () => {
    expect(spanWrap('a, b', true)).toBe('<span class="tag short-tag">a</span>,<span class="tag short-tag">b</span>')
  })
  it('keeps natural language as paragraphs', () => {
    const text = 'A photo of a cat sitting on a windowsill in the warm afternoon light'
    expect(spanWrap(text, false)).toBe(`<p class="natural-text">${text}</p>`)
  })
  it('renders BREAK markers', () => {
    expect(spanWrap('a, b BREAK c', false)).toContain('BREAK</span><br>')
  })
})
