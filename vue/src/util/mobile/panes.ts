export interface PaneRef<P> { tabIdx: number; paneIdx: number; pane: P }

export const flattenPanes = <P extends { key: string }>(tabs: { panes: P[] }[]): PaneRef<P>[] =>
  tabs.flatMap((tab, tabIdx) => tab.panes.map((pane, paneIdx) => ({ tabIdx, paneIdx, pane })))

export const pickActivePaneKey = (keys: string[], prevKeys: string[], current: string, preferredKey?: string): string => {
  const added = keys.filter((k) => !prevKeys.includes(k))
  if (added.length === keys.length) {
    // first load or a whole-workspace replacement
    return preferredKey && keys.includes(preferredKey) ? preferredKey : keys[0] ?? ''
  }
  if (added.length) return added[added.length - 1]
  if (keys.includes(current)) return current
  const oldPos = Math.max(prevKeys.indexOf(current), 0)
  return keys[Math.min(oldPos, keys.length - 1)] ?? ''
}

/** Same rules as SplitViewTab.onEdit('del'). Mutates tabList. */
export const removePane = <P extends { key: string }>(
  tabList: { panes: P[]; key: string; id: string }[],
  tabIdx: number,
  key: string,
  createEmpty: () => P,
  newId: () => string
) => {
  const tab = tabList[tabIdx]
  if (!tab) return
  const paneIdx = tab.panes.findIndex((v) => v.key === key)
  if (paneIdx === -1) return
  if (tab.key === key) tab.key = tab.panes[paneIdx - 1]?.key ?? tab.panes[1]?.key ?? ''
  tab.panes.splice(paneIdx, 1)
  if (tab.panes.length === 0) tabList.splice(tabIdx, 1)
  if (tabList.length === 0) {
    const pane = createEmpty()
    tabList.push({ panes: [pane], key: pane.key, id: newId() })
  }
}

export const paneTitle = (pane: { name: unknown; nameFallbackStr?: string }): string =>
  typeof pane.name === 'string' ? pane.name : pane.nameFallbackStr ?? ''
