import { describe, it, expect, vi } from 'vitest'
import { createBackStack } from '../backStack'

const setup = (guardBuffer = 3) => {
  let now = 0
  const deps = { pushGuard: vi.fn(), go: vi.fn(), showExitHint: vi.fn(), now: () => now, guardBuffer }
  const stack = createBackStack(deps)
  return { stack, deps, advance: (ms: number) => { now += ms } }
}

describe('createBackStack', () => {
  it('refill pushes guards up to the buffer, numbered from 1', () => {
    const { stack, deps } = setup(3)
    stack.refill()
    expect(deps.pushGuard.mock.calls.map((c) => c[0])).toEqual([1, 2, 3])
    stack.refill()
    expect(deps.pushGuard).toHaveBeenCalledTimes(3)
  })

  it('refill only tops up what back presses used', () => {
    const { stack, deps } = setup(3)
    stack.refill()
    stack.setFallback(() => true)
    stack.onPopState(2)
    stack.onPopState(1)
    deps.pushGuard.mockClear()
    stack.refill()
    expect(deps.pushGuard.mock.calls.map((c) => c[0])).toEqual([2, 3])
  })

  it('back presses in a row never push history (Chrome would skip those entries)', () => {
    const { stack, deps } = setup(3)
    stack.refill()
    deps.pushGuard.mockClear()
    const close = vi.fn()
    stack.pushLayer(close)
    stack.setFallback(() => true)
    stack.onPopState(2) // closes the viewer
    stack.onPopState(1) // folder up
    expect(close).toHaveBeenCalledTimes(1)
    expect(deps.pushGuard).not.toHaveBeenCalled()
    expect(deps.go).not.toHaveBeenCalled()
  })

  it('pushing a layer does not touch history', () => {
    const { stack, deps } = setup()
    stack.pushLayer(() => {})
    expect(deps.pushGuard).not.toHaveBeenCalled()
  })

  it('back closes the top layer only', () => {
    const { stack } = setup()
    stack.refill()
    const a = vi.fn()
    const b = vi.fn()
    stack.pushLayer(a)
    stack.pushLayer(b)
    stack.onPopState(2)
    expect(b).toHaveBeenCalledTimes(1)
    expect(a).not.toHaveBeenCalled()
    expect(stack.depth()).toBe(1)
  })

  it('removeLayer drops a layer without closing it', () => {
    const { stack } = setup()
    stack.refill()
    const a = vi.fn()
    const b = vi.fn()
    stack.pushLayer(a)
    const idB = stack.pushLayer(b)
    stack.removeLayer(idB)
    stack.onPopState(2)
    expect(b).not.toHaveBeenCalled()
    expect(a).toHaveBeenCalledTimes(1)
  })

  it('uses the pane fallback when no layer is open', () => {
    const { stack, deps } = setup()
    stack.refill()
    const fallback = vi.fn(() => true)
    stack.setFallback(fallback)
    stack.onPopState(2)
    expect(fallback).toHaveBeenCalledTimes(1)
    expect(deps.showExitHint).not.toHaveBeenCalled()
  })

  it('at the root: first back hints, second back within 2s goes down to the page entry, then leaves', () => {
    const { stack, deps, advance } = setup(3)
    stack.setFallback(() => false)
    stack.refill()
    stack.onPopState(2)
    expect(deps.showExitHint).toHaveBeenCalledTimes(1)
    advance(1500)
    stack.onPopState(1)
    expect(deps.go).toHaveBeenLastCalledWith(-1) // from guard 1 down to the page entry
    stack.onPopState(0) // the page entry: now step out of the page
    expect(deps.go).toHaveBeenCalledTimes(2)
    expect(deps.go).toHaveBeenLastCalledWith(-1)
    expect(deps.showExitHint).toHaveBeenCalledTimes(1)
  })

  it('leaving from a deeper guard jumps straight to the page entry', () => {
    const { stack, deps, advance } = setup(5)
    stack.refill()
    stack.onPopState(4)
    advance(100)
    stack.onPopState(3)
    expect(deps.go).toHaveBeenCalledWith(-3)
  })

  it('leaving from the page entry steps back once', () => {
    const { stack, deps, advance } = setup(1)
    stack.refill()
    stack.onPopState(0) // hint; out of guards, so one is pushed again
    expect(deps.pushGuard).toHaveBeenLastCalledWith(1)
    advance(100)
    stack.onPopState(0)
    expect(deps.go).toHaveBeenCalledWith(-1)
  })

  it('at the root: a second back after the window hints again', () => {
    const { stack, deps, advance } = setup()
    stack.refill()
    stack.onPopState(2)
    advance(2500)
    stack.onPopState(1)
    expect(deps.showExitHint).toHaveBeenCalledTimes(2)
    expect(deps.go).not.toHaveBeenCalled()
  })

  it('out of guards: a handled back keeps one guard so the next back still reaches the app', () => {
    const { stack, deps } = setup(1)
    stack.refill()
    stack.setFallback(() => true)
    deps.pushGuard.mockClear()
    stack.onPopState(0)
    expect(deps.pushGuard).toHaveBeenCalledWith(1)
  })

  it('forward navigation is ignored', () => {
    const { stack, deps } = setup(3)
    stack.refill()
    const close = vi.fn()
    stack.pushLayer(close)
    stack.onPopState(2)
    stack.onPopState(3)
    expect(close).toHaveBeenCalledTimes(1)
    expect(deps.showExitHint).not.toHaveBeenCalled()
  })

  it('refill does nothing while leaving the page', () => {
    const { stack, deps, advance } = setup(3)
    stack.refill()
    stack.onPopState(2)
    advance(100)
    stack.onPopState(1) // starts leaving: go(-1)
    deps.pushGuard.mockClear()
    stack.refill()
    expect(deps.pushGuard).not.toHaveBeenCalled()
  })
})
