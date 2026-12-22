import { describe, it, expect } from 'vitest'
import { fixedFolderParent } from '../fixedFolder'

const src = 'D:\\out\\src'
describe('fixedFolderParent', () => {
  it('goes up one folder at a time and stops where the tab was opened', () => {
    const ctx = { openedAt: src, fixedDirs: [src] }
    expect(fixedFolderParent({ ...ctx, current: 'D:\\out\\src\\a\\b' })).toBe('D:\\out\\src\\a')
    expect(fixedFolderParent({ ...ctx, current: 'D:\\out\\src\\a' })).toBe(src)
    expect(fixedFolderParent({ ...ctx, current: 'd:/out/src/' })).toBeNull()
  })
  it('stops at the opened folder when nothing is registered', () => {
    expect(fixedFolderParent({ current: src, openedAt: src, fixedDirs: [] })).toBeNull()
    expect(fixedFolderParent({ current: `${src}\\a`, openedAt: src, fixedDirs: [] })).toBe(src)
  })
  it('a tab restored inside a registered folder can go up to it', () => {
    const ctx = { openedAt: `${src}\\a\\b`, fixedDirs: [src] }
    expect(fixedFolderParent({ ...ctx, current: `${src}\\a\\b` })).toBe(`${src}\\a`)
    expect(fixedFolderParent({ ...ctx, current: src })).toBeNull()
  })
  it('nested registered folders: the one the tab was opened at is the top', () => {
    const fixedDirs = ['D:\\out', src]
    expect(fixedFolderParent({ current: src, openedAt: src, fixedDirs })).toBeNull()
    expect(fixedFolderParent({ current: src, openedAt: 'D:\\out', fixedDirs })).toBe('D:\\out')
  })
  it('does not mistake a sibling with the same prefix for a subfolder', () => {
    expect(fixedFolderParent({ current: 'D:\\out\\src2\\a', openedAt: src, fixedDirs: [src] })).toBe('D:\\out\\src2')
  })
  it('after a jump elsewhere it stops at a registered folder or below the drive', () => {
    expect(fixedFolderParent({ current: 'E:\\x', openedAt: src, fixedDirs: [src, 'E:\\x'] })).toBeNull()
    expect(fixedFolderParent({ current: 'E:\\x\\y', openedAt: src, fixedDirs: [src] })).toBe('E:\\x')
    expect(fixedFolderParent({ current: 'E:\\x', openedAt: src, fixedDirs: [src] })).toBeNull()
  })
  it('handles POSIX paths', () => {
    expect(fixedFolderParent({ current: '/data/out/a', openedAt: '/data/out', fixedDirs: [] })).toBe('/data/out')
    expect(fixedFolderParent({ current: '/data', openedAt: '/other', fixedDirs: [] })).toBeNull()
  })
})
