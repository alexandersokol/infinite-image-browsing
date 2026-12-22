import { parseShortcutKeys } from '../shortcut'

export interface ShortcutTag { id: number | string; name: string }

export interface ShortcutActionContext {
  shortcut: Record<string, string | undefined>
  tags: ShortcutTag[]
  quickMovePaths: { dir: string; zh: string }[]
  t: (key: string, named?: Record<string, unknown>) => string
}

export interface AssignedShortcutAction {
  action: string
  label: string
  keys: string
  menuKey: string
  tagId?: number | string
}

/** Menu key (see onContextMenuClick in useFileItemActions.tsx) for an action from the settings. */
export const shortcutActionToMenuKey = (action: string, tags: ShortcutTag[]): string | null => {
  if (action === 'delete') return 'deleteFiles'
  if (action === 'download') return 'download'
  if (action.startsWith('toggle_tag_')) {
    const name = action.slice('toggle_tag_'.length)
    const tag = tags.find((v) => v.name === name)
    return tag ? `toggle-tag-${tag.id}` : null
  }
  if (action.startsWith('copy_to_')) return `copy-to-${action.slice('copy_to_'.length)}`
  if (action.startsWith('move_to_')) return `move-to-${action.slice('move_to_'.length)}`
  return null
}

/** One entry per assigned key, in the order Global Settings lists the actions. */
export const listAssignedShortcutActions = (ctx: ShortcutActionContext): AssignedShortcutAction[] => {
  const candidates: { action: string; label: string; tagId?: number | string }[] = [
    { action: 'download', label: ctx.t('download') },
    { action: 'delete', label: ctx.t('deleteSelected') },
    ...ctx.tags.map((tag) => ({
      action: `toggle_tag_${tag.name}`,
      label: ctx.t('toggleTagSelection', { tag: tag.name }),
      tagId: tag.id
    })),
    ...ctx.quickMovePaths.map((p) => ({ action: `copy_to_${p.dir}`, label: `${ctx.t('copyTo')} ${p.zh}` })),
    ...ctx.quickMovePaths.map((p) => ({ action: `move_to_${p.dir}`, label: `${ctx.t('moveTo')} ${p.zh}` }))
  ]
  const seen = new Set<string>() // a folder can be listed twice (preset and added by hand)
  return candidates.flatMap((c) => {
    if (seen.has(c.action)) return []
    seen.add(c.action)
    const menuKey = shortcutActionToMenuKey(c.action, ctx.tags)
    return menuKey ? parseShortcutKeys(ctx.shortcut[c.action]).map((keys) => ({ ...c, keys, menuKey })) : []
  })
}
