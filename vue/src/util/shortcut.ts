export const getShortcutStrFromEvent = (e: KeyboardEvent) => {
  const keys = [] as string[]
  if (e.shiftKey) {
    keys.push('Shift')
  }
  if (e.ctrlKey) {
    keys.push('Ctrl')
  }
  if (e.metaKey) {
    keys.push('Cmd')
  }
  if (e.code.startsWith('Key') || e.code.startsWith('Digit')) {
    keys.push(e.code)
  }
  if (e.key ==='Escape') {
    keys.push('Esc')
  }
  const keysStr = keys.join(' + ')
  return keysStr
}

/** An action can have several keys; they are stored as one string, so a single key looks as before. */
const KEY_SEPARATOR = ', '

export const parseShortcutKeys = (value: string | undefined): string[] =>
  [...new Set((value ?? '').split(',').map((v) => v.trim()).filter(Boolean))]

export const addShortcutKey = (value: string | undefined, keys: string): string =>
  [...new Set([...parseShortcutKeys(value), keys])].join(KEY_SEPARATOR)

export const removeShortcutKey = (value: string | undefined, keys: string): string =>
  parseShortcutKeys(value).filter((v) => v !== keys).join(KEY_SEPARATOR)

/** False while only Shift / Ctrl / Cmd are held. */
export const isCompleteShortcut = (keys: string): boolean => /(^|\+ )(Key\w|Digit\d|Esc)$/.test(keys)
