export interface BackStackDeps {
  /** history.pushState for guard entry number `pos` (1-based, the page's own entry is 0) */
  pushGuard: (pos: number) => void
  /** history.go */
  go: (delta: number) => void
  showExitHint: () => void
  now: () => number
  exitWindowMs?: number
  /** how many guard entries to keep above the page's own entry */
  guardBuffer?: number
  /** guard position at startup (history.state after a reload) */
  initialPos?: number
}

export interface BackStack {
  /** Top the guard entries back up. Call only from a user-activation event (pointerup, keydown). */
  refill(): void
  /** A popstate landed on guard entry `pos` (0 = the page's own entry). */
  onPopState(pos: number): void
  pushLayer(close: () => void): number
  removeLayer(id: number): void
  setFallback(fn: (() => boolean) | null): void
  depth(): number
}

/**
 * Android back handling through history guard entries.
 *
 * Chrome skips history entries a page adds without a user gesture (its "history manipulation
 * intervention"), so guards are never added in the popstate handler: a back press only consumes
 * one, and the stock is refilled on the next tap. That way several back presses in a row
 * (close viewer, folder up, folder up...) each land on a guard instead of leaving the page.
 *
 * A back press closes the top layer, else lets the active pane go up, else runs the
 * double-press-to-exit logic.
 */
export const createBackStack = (deps: BackStackDeps): BackStack => {
  const layers: { id: number; close: () => void }[] = []
  const windowMs = deps.exitWindowMs ?? 2000
  const buffer = deps.guardBuffer ?? 12
  let pos = deps.initialPos ?? 0
  let exiting = false
  let nextId = 1
  let exitHintAt = Number.NEGATIVE_INFINITY
  let fallback: (() => boolean) | null = null

  const refill = () => {
    if (exiting) return
    while (pos < buffer) {
      pos++
      deps.pushGuard(pos)
    }
  }

  const leave = () => {
    exitHintAt = Number.NEGATIVE_INFINITY
    if (pos > 0) {
      // first back down to the page's own entry, then one more step leaves the page
      exiting = true
      deps.go(-pos)
    } else {
      deps.go(-1)
    }
  }

  const onPopState = (newPos: number) => {
    if (exiting) {
      exiting = false
      pos = newPos
      deps.go(-1)
      return
    }
    if (newPos > pos) {
      // forward button: nothing to undo
      pos = newPos
      return
    }
    pos = newPos
    let handled = false
    const top = layers.pop()
    if (top) {
      top.close()
      handled = true
    } else if (fallback?.()) {
      handled = true
    } else if (deps.now() - exitHintAt <= windowMs) {
      leave()
      return
    } else {
      exitHintAt = deps.now()
      deps.showExitHint()
      handled = true
    }
    if (handled && pos === 0) {
      // out of guards without a tap in between: keep one so the next back still reaches us
      pos = 1
      deps.pushGuard(pos)
    }
  }

  const pushLayer = (close: () => void) => {
    const id = nextId++
    layers.push({ id, close })
    return id
  }

  const removeLayer = (id: number) => {
    const idx = layers.findIndex((l) => l.id === id)
    if (idx !== -1) layers.splice(idx, 1)
  }

  return {
    refill,
    onPopState,
    pushLayer,
    removeLayer,
    setFallback: (fn) => { fallback = fn },
    depth: () => layers.length
  }
}
