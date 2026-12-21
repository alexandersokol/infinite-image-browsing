import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createGestureRecognizer, type GestureHandlers, type GestureOptions } from '../gesture'

const P = (id: number, x: number, y: number, t: number) => ({ id, x, y, t })
const mk = (opts: Partial<GestureOptions> = {}) => {
  const h = {
    onDrag: vi.fn(), onSwipe: vi.fn(), onDragCancel: vi.fn(), onTap: vi.fn(), onDoubleTap: vi.fn(),
    onPinchStart: vi.fn(), onPinch: vi.fn(), onPinchEnd: vi.fn(), onPan: vi.fn()
  } satisfies GestureHandlers
  return { h, g: createGestureRecognizer(h, opts) }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('taps', () => {
  it('fires a tap after the double-tap window', () => {
    const { h, g } = mk()
    g.down(P(1, 100, 100, 0))
    g.up(P(1, 100, 100, 80))
    expect(h.onTap).not.toHaveBeenCalled()
    vi.advanceTimersByTime(250)
    expect(h.onTap).toHaveBeenCalledWith(100, 100)
  })
  it('detects a double tap and suppresses the single tap', () => {
    const { h, g } = mk()
    g.down(P(1, 100, 100, 0)); g.up(P(1, 100, 100, 80))
    g.down(P(1, 105, 102, 150)); g.up(P(1, 105, 102, 200))
    expect(h.onDoubleTap).toHaveBeenCalledWith(105, 102)
    vi.advanceTimersByTime(300)
    expect(h.onTap).not.toHaveBeenCalled()
  })
  it('a long press is not a tap', () => {
    const { h, g } = mk()
    g.down(P(1, 100, 100, 0)); g.up(P(1, 100, 100, 400))
    vi.advanceTimersByTime(300)
    expect(h.onTap).not.toHaveBeenCalled()
  })
})

describe('swipes', () => {
  it('locks to the dominant axis', () => {
    const { h, g } = mk()
    g.down(P(1, 300, 400, 0))
    g.move(P(1, 330, 405, 20))
    expect(h.onDrag).toHaveBeenLastCalledWith('x', 30, 5)
  })
  it('swipe left by distance', () => {
    const { h, g } = mk()
    g.down(P(1, 300, 400, 0))
    g.move(P(1, 280, 402, 50))
    g.move(P(1, 200, 405, 300))
    g.up(P(1, 200, 405, 400))
    expect(h.onSwipe).toHaveBeenCalledWith('left')
  })
  it('swipe up by velocity (flick)', () => {
    const { h, g } = mk()
    g.down(P(1, 200, 500, 0))
    g.move(P(1, 200, 470, 30))
    g.up(P(1, 200, 460, 50))
    expect(h.onSwipe).toHaveBeenCalledWith('up')
  })
  it('a slow short drag snaps back', () => {
    const { h, g } = mk()
    g.down(P(1, 200, 500, 0))
    g.move(P(1, 200, 480, 100))
    g.up(P(1, 200, 470, 1000))
    expect(h.onSwipe).not.toHaveBeenCalled()
    expect(h.onDragCancel).toHaveBeenCalledWith('y')
  })
  it('cancel never swipes', () => {
    const { h, g } = mk()
    g.down(P(1, 300, 400, 0))
    g.move(P(1, 150, 400, 50))
    g.cancel(P(1, 150, 400, 60))
    expect(h.onSwipe).not.toHaveBeenCalled()
    expect(h.onDragCancel).toHaveBeenCalledWith('x')
  })
})

describe('pan mode', () => {
  it('emits incremental pans instead of drags and swipes', () => {
    const { h, g } = mk({ isPanMode: () => true })
    g.down(P(1, 100, 100, 0))
    g.move(P(1, 120, 100, 20))
    g.move(P(1, 130, 110, 40))
    g.up(P(1, 130, 110, 60))
    expect(h.onPan).toHaveBeenNthCalledWith(1, 20, 0)
    expect(h.onPan).toHaveBeenNthCalledWith(2, 10, 10)
    expect(h.onDrag).not.toHaveBeenCalled()
    expect(h.onSwipe).not.toHaveBeenCalled()
    vi.advanceTimersByTime(300)
    expect(h.onTap).not.toHaveBeenCalled()
  })
})

describe('pinch', () => {
  it('reports scale relative to the start distance and its centre', () => {
    const { h, g } = mk()
    g.down(P(1, 100, 100, 0))
    g.down(P(2, 200, 100, 10))
    expect(h.onPinchStart).toHaveBeenCalledWith(150, 100)
    g.move(P(2, 300, 100, 20))
    expect(h.onPinch).toHaveBeenLastCalledWith(2, 200, 100)
    g.up(P(2, 300, 100, 30))
    expect(h.onPinchEnd).toHaveBeenCalledTimes(1)
    g.up(P(1, 100, 100, 40))
    vi.advanceTimersByTime(300)
    expect(h.onTap).not.toHaveBeenCalled()
    expect(h.onSwipe).not.toHaveBeenCalled()
  })
})
