import { comparablePath } from './fixedFolder'
import {
  RUN_SHORTCUT_PREFIX, actionsForKeys, fileSteps, finalAction, shortcutLabel, stepsLeaveFolder
} from '../shortcutPlan'
import { parseShortcutKeys } from '../shortcut'
import type { ShortcutActionContext } from './shortcutActions'

export type RailIcon = 'fav' | 'extra' | 'sfw' | 'psfw' | 'nsfw' | 'wide'

export interface RailContext extends ShortcutActionContext {
  /** full path of the file being viewed */
  filePath: string
}

export interface RailAction {
  icon: RailIcon
  label: string
  /** short text under the icon */
  caption: string
  menuKey: string
  /** nothing to do: the file already is in the target folder and the key has no other action */
  disabled: boolean
  /** the file leaves the folder, so the viewer goes to the next one */
  leaves: boolean
}

/** Targets are looked up by the folder's alias, top to bottom as shown in the viewer. */
const RAIL_TARGETS: { kind: 'copy' | 'move'; alias: string; icon: RailIcon }[] = [
  { kind: 'copy', alias: 'WPPR/FAV', icon: 'fav' },
  { kind: 'copy', alias: 'WPPR/EXTRA', icon: 'extra' },
  { kind: 'move', alias: 'WPPR/SFW', icon: 'sfw' },
  { kind: 'move', alias: 'WPPR/PSFW', icon: 'psfw' },
  { kind: 'move', alias: 'WPPR/NSFW', icon: 'nsfw' },
  { kind: 'move', alias: 'WPPR/WIDE', icon: 'wide' }
]

const parentOf = (path: string) => comparablePath(path).replace(/\/[^/]*$/, '')

/**
 * Every target whose alias exists; unknown aliases are left out. When the copy / move has a key
 * in the settings, the button does everything that key does (the first one, if it has several).
 */
export const listRailActions = (ctx: RailContext): RailAction[] =>
  RAIL_TARGETS.flatMap(({ kind, alias, icon }) => {
    const target = ctx.quickMovePaths.find((v) => v.zh === alias)
    if (!target) return []
    const ownKey = `${kind}-to-${target.dir}`
    const base = { icon, caption: alias.split('/').pop()! }
    const keys = parseShortcutKeys(ctx.shortcut[`${kind}_to_${target.dir}`])[0] ?? ''
    const actions = actionsForKeys(keys, ctx)
    // two moves on one key: only the first runs, so the other one's button must not use the key
    if (actions.length && (kind === 'copy' || finalAction(actions)?.menuKey === ownKey)) {
      const steps = fileSteps(actions, [ctx.filePath])
      return [{
        ...base,
        label: shortcutLabel(actions, ctx),
        menuKey: RUN_SHORTCUT_PREFIX + keys,
        disabled: !steps.length && actions.every((v) => v.tagId === undefined),
        leaves: stepsLeaveFolder(steps)
      }]
    }
    return [{
      ...base,
      label: `${ctx.t(kind === 'copy' ? 'copyTo' : 'moveTo')} ${alias}`,
      menuKey: ownKey,
      disabled: comparablePath(target.dir) === parentOf(ctx.filePath),
      leaves: kind === 'move'
    }]
  })
