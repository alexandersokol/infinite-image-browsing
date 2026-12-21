import { describe, it, expect, vi } from 'vitest'
import { createBackStack } from '../backStack'

const setup = () => {
  let now = 0
  const deps = { pushState: vi.fn(), goBack: vi.fn(), showExitHint: vi.fn(), now: () => now }
  const stack = createBackStack(deps)
  return { stack, deps, advance: (ms: number) => { now += ms } }
}

describe('createBackStack', () => {
  it('arms the history guard only once', () => {
    const { stack, deps } = setup()
    stack.arm()
    stack.arm()
    expect(deps.pushState).toHaveBeenCalledTimes(1)
  })

  it('pushing a layer arms the guard', () => {
    const { stack, deps } = setup()
    stack.pushLayer(() => {})
    expect(deps.pushState).toHaveBeenCalledTimes(1)
  })

  it('back closes the top layer only and re-arms', () => {
    const { stack, deps } = setup()
    const a = vi.fn()
    const b = vi.fn()
    stack.pushLayer(a)
    stack.pushLayer(b)
    stack.onPopState()
    expect(b).toHaveBeenCalledTimes(1)
    expect(a).not.toHaveBeenCalled()
    expect(stack.depth()).toBe(1)
    expect(deps.pushState).toHaveBeenCalledTimes(2)
  })

  it('removeLayer drops a layer without closing it', () => {
    const { stack } = setup()
    const a = vi.fn()
    const b = vi.fn()
    stack.pushLayer(a)
    const idB = stack.pushLayer(b)
    stack.removeLayer(idB)
    stack.onPopState()
    expect(b).not.toHaveBeenCalled()
    expect(a).toHaveBeenCalledTimes(1)
  })

  it('uses the pane fallback when no layer is open', () => {
    const { stack, deps } = setup()
    const fallback = vi.fn(() => true)
    stack.setFallback(fallback)
    stack.arm()
    stack.onPopState()
    expect(fallback).toHaveBeenCalledTimes(1)
    expect(deps.showExitHint).not.toHaveBeenCalled()
    expect(deps.pushState).toHaveBeenCalledTimes(2)
  })

  it('at the root: first back hints, second back within 2s leaves', () => {
    const { stack, deps, advance } = setup()
    stack.setFallback(() => false)
    stack.arm()
    stack.onPopState()
    expect(deps.showExitHint).toHaveBeenCalledTimes(1)
    expect(deps.pushState).toHaveBeenCalledTimes(2)
    advance(1500)
    stack.onPopState()
    expect(deps.goBack).toHaveBeenCalledTimes(1)
    expect(deps.pushState).toHaveBeenCalledTimes(2)
  })

  it('at the root: a second back after the window hints again', () => {
    const { stack, deps, advance } = setup()
    stack.arm()
    stack.onPopState()
    advance(2500)
    stack.onPopState()
    expect(deps.showExitHint).toHaveBeenCalledTimes(2)
    expect(deps.goBack).not.toHaveBeenCalled()
  })
})
