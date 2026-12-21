const handlers = new Map<string, () => boolean>()

export const registerPaneBackHandler = (paneKey: string, fn: () => boolean) => {
  handlers.set(paneKey, fn)
  return () => {
    if (handlers.get(paneKey) === fn) handlers.delete(paneKey)
  }
}

export const runPaneBackHandler = (paneKey: string): boolean => handlers.get(paneKey)?.() ?? false

let rootExit: ((paneKey: string) => boolean) | null = null

/** Set by the mobile shell: what happens when back / up is pressed at a pane's top. */
export const setPaneRootExit = (fn: ((paneKey: string) => boolean) | null) => {
  rootExit = fn
}

/** Leave pane `paneKey` for the start page. False when it already is the start page. */
export const exitPaneRoot = (paneKey: string): boolean => rootExit?.(paneKey) ?? false
