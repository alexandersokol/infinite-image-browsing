export interface Size { w: number; h: number }
export interface Point { x: number; y: number }
export interface ZoomState { scale: number; x: number; y: number }

export const MIN_SCALE = 1
export const MAX_SCALE = 5
export const DOUBLE_TAP_SCALE = 2.5
export const IDENTITY: ZoomState = Object.freeze({ scale: 1, x: 0, y: 0 }) as ZoomState

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export const containedSize = (natural: Size, viewport: Size): Size => {
  if (!natural.w || !natural.h) return { ...viewport }
  const k = Math.min(viewport.w / natural.w, viewport.h / natural.h)
  return { w: natural.w * k, h: natural.h * k }
}

export const clampZoom = (z: ZoomState, viewport: Size, content: Size): ZoomState => {
  const scale = clamp(z.scale, MIN_SCALE, MAX_SCALE)
  const maxX = Math.max(0, (content.w * scale - viewport.w) / 2)
  const maxY = Math.max(0, (content.h * scale - viewport.h) / 2)
  return { scale, x: clamp(z.x, -maxX, maxX) + 0, y: clamp(z.y, -maxY, maxY) + 0 }
}

export const pinchZoom = (start: ZoomState, factor: number, startCenter: Point, center: Point, viewport: Size, content: Size): ZoomState => {
  const scale = clamp(start.scale * factor, MIN_SCALE, MAX_SCALE)
  const k = scale / start.scale
  return clampZoom({
    scale,
    x: center.x - (startCenter.x - start.x) * k,
    y: center.y - (startCenter.y - start.y) * k
  }, viewport, content)
}

export const toggleDoubleTapZoom = (z: ZoomState, tap: Point, viewport: Size, content: Size): ZoomState => {
  if (z.scale > 1.01) return { ...IDENTITY }
  return clampZoom({
    scale: DOUBLE_TAP_SCALE,
    x: tap.x * (1 - DOUBLE_TAP_SCALE),
    y: tap.y * (1 - DOUBLE_TAP_SCALE)
  }, viewport, content)
}

export const panBy = (z: ZoomState, dx: number, dy: number, viewport: Size, content: Size): ZoomState =>
  clampZoom({ ...z, x: z.x + dx, y: z.y + dy }, viewport, content)
