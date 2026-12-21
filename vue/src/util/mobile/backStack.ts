export interface BackStackDeps {
  pushState: () => void
  goBack: () => void
  showExitHint: () => void
  now: () => number
  exitWindowMs?: number
}

export interface BackStack {
  arm(): void
  onPopState(): void
  pushLayer(close: () => void): number
  removeLayer(id: number): void
  setFallback(fn: (() => boolean) | null): void
  depth(): number
}

/**
 * history keeps exactly one guard entry above the page's own entry.
 * A popstate means "back was pressed": close the top layer, else let the
 * active pane go up, else run the double-press-to-exit logic.
 */
export const createBackStack = (deps: BackStackDeps): BackStack => {
  const layers: { id: number; close: () => void }[] = []
  const windowMs = deps.exitWindowMs ?? 2000
  let armed = false
  let nextId = 1
  let exitHintAt = Number.NEGATIVE_INFINITY
  let fallback: (() => boolean) | null = null

  const arm = () => {
    if (armed) return
    armed = true
    deps.pushState()
  }

  const onPopState = () => {
    armed = false
    const top = layers.pop()
    if (top) {
      top.close()
      arm()
      return
    }
    if (fallback?.()) {
      arm()
      return
    }
    const now = deps.now()
    if (now - exitHintAt <= windowMs) {
      exitHintAt = Number.NEGATIVE_INFINITY
      deps.goBack()
      return
    }
    exitHintAt = now
    deps.showExitHint()
    arm()
  }

  const pushLayer = (close: () => void) => {
    const id = nextId++
    layers.push({ id, close })
    arm()
    return id
  }

  const removeLayer = (id: number) => {
    const idx = layers.findIndex((l) => l.id === id)
    if (idx !== -1) layers.splice(idx, 1)
  }

  return {
    arm,
    onPopState,
    pushLayer,
    removeLayer,
    setFallback: (fn) => { fallback = fn },
    depth: () => layers.length
  }
}
