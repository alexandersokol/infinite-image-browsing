import { getParentDirectory } from '@/util/path'

/** Slash- and (for drive paths) case-insensitive form, only for comparing. */
export const comparablePath = (path: string) => {
  const p = path.replace(/\\/g, '/').replace(/\/+$/, '')
  return /^[a-z]:/i.test(p) ? p.toLowerCase() : p
}

const contains = (dir: string, path: string) => path === dir || path.startsWith(`${dir}/`)

export interface FixedFolderContext {
  /** folder shown now */
  current: string
  /** folder the tab was opened at; not the pane's `path`, which follows the current folder */
  openedAt?: string
  /** folders added to the start page in Fixed mode */
  fixedDirs: string[]
}

/**
 * Where back / up leads inside a Fixed-mode tab, or null at its top.
 *
 * The top is the folder the tab was opened at. A tab opened (or restored) somewhere below a
 * folder from the start page can go up to that folder. Outside both, only a drive / root stops it.
 */
export const fixedFolderParent = ({ current, openedAt, fixedDirs }: FixedFolderContext): string | null => {
  const curr = comparablePath(current)
  const opened = openedAt ? comparablePath(openedAt) : ''
  const registered = fixedDirs.map(comparablePath).filter((d) => d && contains(d, curr))
  const nearest = registered.sort((a, b) => b.length - a.length)[0]
  const openedIsTop = !!opened && contains(opened, curr) &&
    (!nearest || !contains(nearest, opened) || nearest === opened)
  if (curr === (openedIsTop ? opened : nearest)) return null
  const parent = getParentDirectory(current.replace(/[\\/]+$/, ''))
  // '', '.' or a bare drive such as 'D:' is not a folder that can be listed
  return /[\\/]/.test(parent) ? parent : null
}
