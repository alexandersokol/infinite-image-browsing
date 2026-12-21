export type MobileLayoutMode = 'auto' | 'mobile' | 'desktop'

export const MOBILE_MAX_WIDTH = 768
const MOBILE_UA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i

export const resolveMobileLayout = (mode: MobileLayoutMode, viewportWidth: number, userAgent: string): boolean => {
  if (mode === 'mobile') return true
  if (mode === 'desktop') return false
  return viewportWidth <= MOBILE_MAX_WIDTH || MOBILE_UA.test(userAgent)
}

/**
 * Cell width for `cols` grid columns. In mobile mode the grid has 16px of
 * horizontal padding (view 4+4, list 4+4) and each FileItem adds 16px margin
 * (gridSize = cellWidth + 16 in useFilesDisplay).
 */
export const cellWidthForColumns = (viewportWidth: number, cols: number): number => {
  const gridSize = Math.floor((viewportWidth - 16) / cols)
  return Math.max(48, gridSize - 16)
}
