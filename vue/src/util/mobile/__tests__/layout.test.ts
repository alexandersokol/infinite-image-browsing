import { describe, it, expect } from 'vitest'
import { resolveMobileLayout, cellWidthForColumns } from '../layout'

const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'

describe('resolveMobileLayout', () => {
  it('forced mobile wins on a desktop', () => {
    expect(resolveMobileLayout('mobile', 1920, DESKTOP_UA)).toBe(true)
  })
  it('forced desktop wins on a phone', () => {
    expect(resolveMobileLayout('desktop', 360, ANDROID_UA)).toBe(false)
  })
  it('auto: 768px is mobile', () => {
    expect(resolveMobileLayout('auto', 768, DESKTOP_UA)).toBe(true)
  })
  it('auto: 769px desktop browser is desktop', () => {
    expect(resolveMobileLayout('auto', 769, DESKTOP_UA)).toBe(false)
  })
  it('auto: mobile UA is mobile even when wide', () => {
    expect(resolveMobileLayout('auto', 1280, ANDROID_UA)).toBe(true)
  })
})

describe('cellWidthForColumns', () => {
  it('fits 3 columns on a 390px phone', () => {
    expect(cellWidthForColumns(390, 3)).toBe(108)
  })
  it('fits 4 columns on a 360px phone', () => {
    expect(cellWidthForColumns(360, 4)).toBe(70)
  })
  it('never goes below 48px', () => {
    expect(cellWidthForColumns(200, 4)).toBe(48)
  })
})
