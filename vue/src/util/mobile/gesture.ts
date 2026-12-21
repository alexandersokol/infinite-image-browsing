export type SwipeDirection = 'left' | 'right' | 'up' | 'down'
export type Axis = 'x' | 'y'
export interface PointerSample { id: number; x: number; y: number; t: number }

export interface GestureHandlers {
  onDrag?: (axis: Axis, dx: number, dy: number) => void
  onSwipe?: (dir: SwipeDirection) => void
  onDragCancel?: (axis: Axis) => void
  onTap?: (x: number, y: number) => void
  onDoubleTap?: (x: number, y: number) => void
  onPinchStart?: (cx: number, cy: number) => void
  onPinch?: (scale: number, cx: number, cy: number) => void
  onPinchEnd?: () => void
  onPan?: (dx: number, dy: number) => void
}

export interface GestureOptions {
  axisLockPx: number
  swipeDistancePx: number
  swipeVelocity: number
  tapMaxMs: number
  doubleTapMs: number
  doubleTapSlopPx: number
  isPanMode: () => boolean
}

export const defaultGestureOptions: GestureOptions = {
  axisLockPx: 10,
  swipeDistancePx: 60,
  swipeVelocity: 0.4,
  tapMaxMs: 250,
  doubleTapMs: 250,
  doubleTapSlopPx: 30,
  isPanMode: () => false
}

type State = 'idle' | 'pending' | 'drag' | 'pan' | 'pinch' | 'ignore'

export const createGestureRecognizer = (h: GestureHandlers, partial: Partial<GestureOptions> = {}) => {
  const o: GestureOptions = { ...defaultGestureOptions, ...partial }
  const pointers = new Map<number, PointerSample>()
  let state: State = 'idle'
  let start: PointerSample | null = null
  let last: PointerSample | null = null
  let axis: Axis = 'y'
  let pinchStartDist = 1
  let lastTap: PointerSample | null = null
  let tapTimer: ReturnType<typeof setTimeout> | null = null

  const pair = () => {
    const [a, b] = [...pointers.values()]
    return { a, b }
  }
  const dist = () => {
    const { a, b } = pair()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const center = () => {
    const { a, b } = pair()
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }

  const down = (p: PointerSample) => {
    pointers.set(p.id, p)
    if (pointers.size === 2) {
      if (state === 'drag') h.onDragCancel?.(axis)
      state = 'pinch'
      pinchStartDist = Math.max(dist(), 1)
      const c = center()
      h.onPinchStart?.(c.x, c.y)
      return
    }
    if (pointers.size > 2) return
    state = 'pending'
    start = p
    last = p
  }

  const move = (p: PointerSample) => {
    if (!pointers.has(p.id)) return
    pointers.set(p.id, p)
    if (state === 'pinch') {
      if (pointers.size < 2) return
      const c = center()
      h.onPinch?.(dist() / pinchStartDist, c.x, c.y)
      return
    }
    if (!start || !last || state === 'ignore' || state === 'idle') return
    const dx = p.x - start.x
    const dy = p.y - start.y
    if (state === 'pending' && Math.max(Math.abs(dx), Math.abs(dy)) >= o.axisLockPx) {
      if (o.isPanMode()) {
        state = 'pan'
      } else {
        state = 'drag'
        axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      }
    }
    if (state === 'pan') h.onPan?.(p.x - last.x, p.y - last.y)
    else if (state === 'drag') h.onDrag?.(axis, dx, dy)
    last = p
  }

  const finish = (p: PointerSample, cancelled: boolean) => {
    if (!pointers.has(p.id)) return
    pointers.delete(p.id)
    const prev = state
    if (prev === 'pinch' || prev === 'ignore') {
      if (prev === 'pinch') h.onPinchEnd?.()
      state = pointers.size ? 'ignore' : 'idle'
      return
    }
    state = 'idle'
    if (!start) return
    const dx = p.x - start.x
    const dy = p.y - start.y
    const dt = Math.max(p.t - start.t, 1)
    if (prev === 'drag') {
      const d = axis === 'x' ? dx : dy
      const committed = Math.abs(d) >= o.swipeDistancePx || Math.abs(d) / dt >= o.swipeVelocity
      if (!cancelled && committed) {
        h.onSwipe?.(axis === 'x' ? (d < 0 ? 'left' : 'right') : (d < 0 ? 'up' : 'down'))
      } else {
        h.onDragCancel?.(axis)
      }
      return
    }
    if (prev === 'pending' && !cancelled && dt <= o.tapMaxMs) {
      const isDouble = lastTap &&
        p.t - lastTap.t <= o.doubleTapMs &&
        Math.hypot(p.x - lastTap.x, p.y - lastTap.y) <= o.doubleTapSlopPx
      if (isDouble) {
        if (tapTimer) clearTimeout(tapTimer)
        tapTimer = null
        lastTap = null
        h.onDoubleTap?.(p.x, p.y)
        return
      }
      lastTap = p
      tapTimer = setTimeout(() => {
        tapTimer = null
        lastTap = null
        h.onTap?.(p.x, p.y)
      }, o.doubleTapMs)
    }
  }

  const reset = () => {
    pointers.clear()
    state = 'idle'
    if (tapTimer) clearTimeout(tapTimer)
    tapTimer = null
    lastTap = null
  }

  return {
    down,
    move,
    up: (p: PointerSample) => finish(p, false),
    cancel: (p: PointerSample) => finish(p, true),
    reset
  }
}
