export type RailIcon = 'delete' | 'fav' | 'extra' | 'sfw' | 'psfw' | 'nsfw' | 'wide'

export interface RailContext {
  quickMovePaths: { dir: string; zh: string }[]
  /** full path of the file being viewed */
  filePath: string
  t: (key: string) => string
}

export interface RailAction {
  icon: RailIcon
  label: string
  /** short text under the icon */
  caption: string
  menuKey: string
  /** the file already is in the target folder */
  disabled: boolean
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

const comparable = (path: string) => {
  const p = path.replace(/\\/g, '/').replace(/\/+$/, '')
  return /^[a-z]:/i.test(p) ? p.toLowerCase() : p
}
const parentOf = (path: string) => comparable(path).replace(/\/[^/]*$/, '')

/** Delete plus every target whose alias exists; unknown aliases are left out. */
export const listRailActions = ({ quickMovePaths, filePath, t }: RailContext): RailAction[] => [
  { icon: 'delete', label: t('deleteSelected'), caption: '', menuKey: 'deleteFiles', disabled: false },
  ...RAIL_TARGETS.flatMap(({ kind, alias, icon }) => {
    const target = quickMovePaths.find((v) => v.zh === alias)
    if (!target) return []
    return [{
      icon,
      label: `${t(kind === 'copy' ? 'copyTo' : 'moveTo')} ${alias}`,
      caption: alias.split('/').pop()!,
      menuKey: `${kind}-to-${target.dir}`,
      disabled: comparable(target.dir) === parentOf(filePath)
    }]
  })
]
