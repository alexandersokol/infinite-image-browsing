import { comparablePath } from './mobile/fixedFolder'
import { parseShortcutKeys } from './shortcut'
import {
  listAssignedShortcutActions,
  shortcutActionToMenuKey,
  type AssignedShortcutAction,
  type ShortcutActionContext
} from './mobile/shortcutActions'

type TagId = number | string

export const RUN_SHORTCUT_PREFIX = 'run-shortcut-'

const isCopy = (menuKey: string) => menuKey.startsWith('copy-to-')
const isMove = (menuKey: string) => menuKey.startsWith('move-to-')
/** Takes the file out of the folder, so only one of these can run per key press. */
const isFinal = (menuKey: string) => isMove(menuKey) || menuKey === 'deleteFiles'
export const isFinalShortcutAction = (action: string) => action === 'delete' || action.startsWith('move_to_')

/**
 * Everything bound to `keys`, in the order Global Settings lists it.
 * A copy / move target that is no longer on the start page can't be seen in the settings, so it
 * runs only while nothing visible uses the key.
 */
export const actionsForKeys = (keys: string, ctx: ShortcutActionContext): AssignedShortcutAction[] => {
  if (!keys) return []
  const listed = listAssignedShortcutActions(ctx).filter((v) => v.keys === keys)
  if (listed.length) return listed
  const action = Object.keys(ctx.shortcut).find((k) =>
    /^(copy|move)_to_/.test(k) && parseShortcutKeys(ctx.shortcut[k]).includes(keys))
  const menuKey = action && shortcutActionToMenuKey(action, ctx.tags)
  return action && menuKey ? [{ action, label: action, keys, menuKey }] : []
}

/** The one move / delete that runs. A move wins over delete, so an overlap never loses a file. */
export const finalAction = (actions: AssignedShortcutAction[]) =>
  actions.find((v) => isMove(v.menuKey)) ?? actions.find((v) => isFinal(v.menuKey))

/** Actions of one key in running order: tags, copies, download, then move or delete. */
export const orderActions = (actions: AssignedShortcutAction[]): AssignedShortcutAction[] => {
  const final = finalAction(actions)
  return [
    ...actions.filter((v) => v.tagId !== undefined),
    ...actions.filter((v) => isCopy(v.menuKey)),
    ...actions.filter((v) => v.menuKey === 'download'),
    ...(final ? [final] : [])
  ]
}

const parentOf = (path: string) => comparablePath(path).replace(/\/[^/]*$/, '')

/** Menu keys of the file operations to run; copies / moves into the files' own folder are left out. */
export const fileSteps = (actions: AssignedShortcutAction[], filePaths: string[]): string[] =>
  orderActions(actions)
    .filter((v) => v.tagId === undefined)
    .map((v) => v.menuKey)
    .filter((key) => {
      if (!isCopy(key) && !isMove(key)) return true
      const target = comparablePath(key.slice('copy-to-'.length)) // both prefixes have the same length
      return !filePaths.every((p) => parentOf(p) === target)
    })

export const stepsLeaveFolder = (steps: string[]) => steps.some(isFinal)
/** With a copy, move or delete on the key, tags are only ever added. */
export const stepsKeepTags = (steps: string[]) => steps.some((v) => isCopy(v) || isFinal(v))

/**
 * What a press does to the tags bound to the key: add the missing ones; when none is missing,
 * remove them all, unless `keep` is set.
 */
export const tagChange = (bound: TagId[], tagsPerImage: TagId[][], keep: boolean): { add: TagId[]; remove: TagId[] } => {
  const add = bound.filter((id) => tagsPerImage.some((tags) => !tags.includes(id)))
  return { add, remove: add.length || keep ? [] : [...bound] }
}

export interface ShortcutRow {
  keys: string
  label: string
  menuKey: string
  tagIds: TagId[]
}

export const shortcutLabel = (actions: AssignedShortcutAction[], ctx: ShortcutActionContext): string => {
  const names = actions.flatMap((v) => (v.tagId === undefined ? [] : [ctx.tags.find((x) => x.id === v.tagId)?.name]))
  return [
    ...(names.length ? [ctx.t('quickTagLabel', { tag: names.join(', ') })] : []),
    ...orderActions(actions).filter((v) => v.tagId === undefined).map((v) => v.label)
  ].join(' + ')
}

/** One row per key, for the phone's quick actions list. */
export const listShortcutRows = (ctx: ShortcutActionContext): ShortcutRow[] => {
  const keys = [...new Set(listAssignedShortcutActions(ctx).map((v) => v.keys))].sort()
  return keys.map((k) => {
    const actions = actionsForKeys(k, ctx)
    return {
      keys: k,
      label: shortcutLabel(actions, ctx),
      menuKey: RUN_SHORTCUT_PREFIX + k,
      tagIds: actions.flatMap((v) => (v.tagId === undefined ? [] : [v.tagId]))
    }
  })
}
