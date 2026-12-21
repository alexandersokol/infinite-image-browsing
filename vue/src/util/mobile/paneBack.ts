const handlers = new Map<string, () => boolean>()

export const registerPaneBackHandler = (paneKey: string, fn: () => boolean) => {
  handlers.set(paneKey, fn)
  return () => {
    if (handlers.get(paneKey) === fn) handlers.delete(paneKey)
  }
}

export const runPaneBackHandler = (paneKey: string): boolean => handlers.get(paneKey)?.() ?? false
