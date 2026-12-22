# Mobile Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Infinite Image Browsing a phone layout: a single-pane shell with bottom navigation, a folder top bar, a gesture-driven full-screen viewer (swipe panels, pinch zoom, quick actions) and Android back-button handling.

**Architecture:** Mobile mode is a shared `isMobileLayout` flag (auto ≤768 px / mobile UA, or forced by a setting). `App.vue` renders `MobileShell` instead of `SplitViewTab` when it's on. Grid pages render `MobileImageViewer` / `MobileSelectionBar` instead of the ant-design preview. Logic that can be pure (gestures, zoom maths, back stack, shortcut mapping, pane bookkeeping) lives in unit-tested TS modules. Vue components stay thin. New code lives in new files, and upstream files only get small guarded hooks, so merging `zanllp/main` later stays cheap.

**Tech Stack:** Vue 3.3 (`<script setup>`), TypeScript 5, ant-design-vue 3.2, pinia, @vueuse/core 10, Vite 4, Vitest 0.34 (new, dev only).

**Spec:** `docs/superpowers/specs/2026-12-21-mobile-layout-design.md`

## Global Constraints

- All commands run from `D:\stable-diffusion\v1.10.1\extensions\sd-webui-infinite-image-browsing\vue` unless stated otherwise.
- New code goes in `vue/src/util/mobile/`, `vue/src/components/mobile/`, `vue/src/page/mobile/`. Edits to existing (upstream) files stay small and are guarded by `isMobileLayout`.
- When `isMobileLayout` is false, desktop behaviour must not change.
- Breakpoint: `768` px. Mode values: `'auto' | 'mobile' | 'desktop'`, default `'auto'`.
- z-index: viewer `5000`, selection bar `4000`, bottom sheets `6000` (ant modals/messages are already `100000` globally in `index.scss`).
- Gestures: axis lock `10` px; swipe commits at `60` px or `0.4` px/ms; tap ≤ `250` ms; double-tap within `250` ms and `30` px; zoom `1`–`5`×, double-tap zoom `2.5`×; pager animation `250` ms.
- Back model: one history guard entry, a layer stack, the active pane's "go up" fallback, and a `2000` ms "press back again to exit" window.
- i18n: new keys go in `src/i18n/zh-hans.ts` (it is the `IIBI18nMap` type source) and `src/i18n/en.ts`. `zh-hant.ts` / `de.ts` are partial maps and are left alone.
- No new runtime dependencies. Dev dependency: `vitest@^0.34.6` only.
- `$t(...)` in templates is typed to take no extra arguments. Use the script-level `t` from `@/i18n` when interpolation is needed.

---

### Task 1: Tooling, layout mode and the "Mobile layout" setting

**Files:**
- Modify: `vue/package.json` (script + devDependency)
- Modify: `vue/vite.config.ts`
- Create: `vue/src/util/mobile/layout.ts`
- Create: `vue/src/util/mobile/__tests__/layout.test.ts`
- Create: `vue/src/util/mobile/useMobileLayout.ts`
- Modify: `vue/src/store/useGlobalStore.ts` (around lines 205-240, 333, 474)
- Modify: `vue/src/i18n/zh-hans.ts`, `vue/src/i18n/en.ts` (append keys at the end of the object)
- Modify: `vue/src/page/globalSetting/globalSetting.vue` (script + after the "TikTok view" section, around line 183)
- Modify: `vue/src/App.vue` (script)

**Interfaces:**
- Produces: `type MobileLayoutMode = 'auto' | 'mobile' | 'desktop'`; `resolveMobileLayout(mode: MobileLayoutMode, viewportWidth: number, userAgent: string): boolean`; `cellWidthForColumns(viewportWidth: number, cols: number): number`; `useMobileLayout(): { isMobileLayout: ComputedRef<boolean> }` (shared singleton, toggles `body.iib-mobile`); store field `global.mobileLayoutMode: Ref<MobileLayoutMode>`; all i18n keys used by later tasks.

- [ ] **Step 1: Branch, install, baseline**

```powershell
cd D:\stable-diffusion\v1.10.1\extensions\sd-webui-infinite-image-browsing
git checkout -b feature/mobile-layout
cd vue
yarn install
yarn type-check
```
Expected: `yarn type-check` exits 0. If it already fails on `main`, write down the existing errors. "Type-check passes" in later steps then means "no new errors".

- [ ] **Step 2: Add Vitest**

```powershell
yarn add -D vitest@^0.34.6
```
In `vue/package.json` add to `"scripts"`:
```json
"test": "vitest run",
```
In `vue/vite.config.ts` add as the very first line:
```ts
/// <reference types="vitest" />
```
and add inside the `defineConfig({ ... })` object (next to `server:`):
```ts
  test: {
    environment: 'node',
    include: ['src/**/__tests__/**/*.test.ts']
  },
```

- [ ] **Step 3: Write the failing test**

`vue/src/util/mobile/__tests__/layout.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { resolveMobileLayout, cellWidthForColumns } from '../layout'

const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'

describe('resolveMobileLayout', () => {
  it('forced mobile wins on a desktop', () => {
    expect(resolveMobileLayout('mobile', 1920, DESKTOP_UA)).toBe(true)
  })
  it('forced desktop wins on a phone', () => {
    expect(resolveMobileLayout('desktop', 360, ANDROID_UA)).toBe(false)
  })
  it('auto: 768px is mobile', () => {
    expect(resolveMobileLayout('auto', 768, DESKTOP_UA)).toBe(true)
  })
  it('auto: 769px desktop browser is desktop', () => {
    expect(resolveMobileLayout('auto', 769, DESKTOP_UA)).toBe(false)
  })
  it('auto: mobile UA is mobile even when wide', () => {
    expect(resolveMobileLayout('auto', 1280, ANDROID_UA)).toBe(true)
  })
})

describe('cellWidthForColumns', () => {
  it('fits 3 columns on a 390px phone', () => {
    expect(cellWidthForColumns(390, 3)).toBe(108)
  })
  it('fits 4 columns on a 360px phone', () => {
    expect(cellWidthForColumns(360, 4)).toBe(70)
  })
  it('never goes below 48px', () => {
    expect(cellWidthForColumns(200, 4)).toBe(48)
  })
})
```

- [ ] **Step 4: Run it to make sure it fails**

Run: `yarn test src/util/mobile/__tests__/layout.test.ts`
Expected: FAIL, `Failed to resolve import "../layout"`.

- [ ] **Step 5: Implement `layout.ts`**

`vue/src/util/mobile/layout.ts`:
```ts
export type MobileLayoutMode = 'auto' | 'mobile' | 'desktop'

export const MOBILE_MAX_WIDTH = 768
const MOBILE_UA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i

export const resolveMobileLayout = (mode: MobileLayoutMode, viewportWidth: number, userAgent: string): boolean => {
  if (mode === 'mobile') return true
  if (mode === 'desktop') return false
  return viewportWidth <= MOBILE_MAX_WIDTH || MOBILE_UA.test(userAgent)
}

/**
 * Cell width for `cols` grid columns. In mobile mode the grid has 16px of
 * horizontal padding (view 4+4, list 4+4) and each FileItem adds 16px margin
 * (gridSize = cellWidth + 16 in useFilesDisplay).
 */
export const cellWidthForColumns = (viewportWidth: number, cols: number): number => {
  const gridSize = Math.floor((viewportWidth - 16) / cols)
  return Math.max(48, gridSize - 16)
}
```

- [ ] **Step 6: Run the test, expect it to pass**

Run: `yarn test src/util/mobile/__tests__/layout.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 7: Store field**

In `vue/src/store/useGlobalStore.ts`:
- add at the top with the other imports: `import type { MobileLayoutMode } from '@/util/mobile/layout'`
- append `'mobileLayoutMode'` as the last entry of the `presistKeys` array (after `'fullscreenMenuBlockVisibility'`)
- after `const longPressOpenContextMenu = ref(false)` (≈ line 333) add:
```ts
    const mobileLayoutMode = ref<MobileLayoutMode>('auto')
```
- in the returned object, after `shortcut,` (≈ line 474) add:
```ts
      mobileLayoutMode,
```

- [ ] **Step 8: `useMobileLayout.ts`**

`vue/src/util/mobile/useMobileLayout.ts`:
```ts
import { computed, effectScope, watch, type ComputedRef } from 'vue'
import { useWindowSize } from '@vueuse/core'
import { useGlobalStore } from '@/store/useGlobalStore'
import { resolveMobileLayout } from './layout'

let shared: { isMobileLayout: ComputedRef<boolean> } | undefined

/** Shared, never-disposed mobile flag. Call from any setup(); the first call creates it. */
export const useMobileLayout = () => {
  if (!shared) {
    const scope = effectScope(true)
    shared = scope.run(() => {
      const global = useGlobalStore()
      const { width } = useWindowSize()
      const isMobileLayout = computed(() =>
        resolveMobileLayout(global.mobileLayoutMode, width.value, navigator.userAgent)
      )
      watch(isMobileLayout, (v) => document.body.classList.toggle('iib-mobile', v), { immediate: true })
      return { isMobileLayout }
    })!
  }
  return shared
}
```

- [ ] **Step 9: i18n keys**

Append to the object in `vue/src/i18n/zh-hans.ts` (before the closing `}`):
```ts
  mobileLayout: '移动端布局',
  mobileLayoutDesc: '自动：屏幕宽度不超过 768px 或使用移动浏览器时启用手机布局',
  mobileLayoutAuto: '自动',
  mobileLayoutMobile: '始终使用移动端',
  mobileLayoutDesktop: '始终使用桌面端',
  pressBackAgainToExit: '再按一次返回键退出',
  quickActions: '快捷操作',
  mobileHome: '首页',
  mobileTabs: '标签页',
  mobileNewTab: '新标签页',
  mobileColumns: '列数',
  mobileFolderActions: '文件夹操作',
  mobileSelectedCount: '已选择 {count} 项',
  mobileTagsTitle: '标签',
  mobileInfoTitle: '信息',
  mobileCopyPath: '复制路径',
  mobileGenInfoLoadFailed: '生成信息加载失败',
  mobileRetry: '重试',
```
Append to `vue/src/i18n/en.ts`:
```ts
  mobileLayout: 'Mobile layout',
  mobileLayoutDesc: 'Auto uses the phone layout on screens up to 768px wide and on mobile browsers',
  mobileLayoutAuto: 'Auto',
  mobileLayoutMobile: 'Always mobile',
  mobileLayoutDesktop: 'Always desktop',
  pressBackAgainToExit: 'Press back again to exit',
  quickActions: 'Quick actions',
  mobileHome: 'Home',
  mobileTabs: 'Tabs',
  mobileNewTab: 'New tab',
  mobileColumns: 'Columns',
  mobileFolderActions: 'Folder actions',
  mobileSelectedCount: '{count} selected',
  mobileTagsTitle: 'Tags',
  mobileInfoTitle: 'Info',
  mobileCopyPath: 'Copy path',
  mobileGenInfoLoadFailed: 'Failed to load generation info',
  mobileRetry: 'Retry',
```

- [ ] **Step 10: Settings UI**

In `vue/src/page/globalSetting/globalSetting.vue` `<script setup>`, after the `const disableMaximize = ...` line add:
```ts
const mobileLayoutOptions = computed(() => [
  { value: 'auto', label: t('mobileLayoutAuto') },
  { value: 'mobile', label: t('mobileLayoutMobile') },
  { value: 'desktop', label: t('mobileLayoutDesktop') }
])
```
In the template, directly after the `showTiktokNavigator` `</a-form-item>` (the end of the "TikTok view" section), add:
```html
      <h2>{{ t('mobileLayout') }}</h2>
      <a-form-item :label="$t('mobileLayout')">
        <a-select v-model:value="globalStore.mobileLayoutMode" :options="mobileLayoutOptions" style="width: 200px" />
        <span style="margin-left: 8px;color: #666;">{{ t('mobileLayoutDesc') }}</span>
      </a-form-item>
```

- [ ] **Step 11: Initialise in `App.vue`**

In `vue/src/App.vue` `<script setup>` add the import and call it right after `const queue = createReactiveQueue()`:
```ts
import { useMobileLayout } from '@/util/mobile/useMobileLayout'
// ...
const { isMobileLayout } = useMobileLayout()
```
(`isMobileLayout` is used in Task 10. Until then, the lint "unused" warning is fine. If type-check flags it as unused, prefix with `void isMobileLayout`.)

- [ ] **Step 12: Verify**

Run: `yarn test` → all pass. Run: `yarn type-check` → no new errors.
Manual check (dev server, see Task 7 Step 9 for how to start it): Global Settings shows "Mobile layout". Choosing "Always mobile" makes `document.body.classList.contains('iib-mobile')` true in the browser console. Choosing "Always desktop" makes it false.

- [ ] **Step 13: Commit**

```powershell
git add package.json yarn.lock vite.config.ts src/util/mobile src/store/useGlobalStore.ts src/i18n/zh-hans.ts src/i18n/en.ts src/page/globalSetting/globalSetting.vue src/App.vue
git commit -m "feat(mobile): layout mode setting, vitest tooling"
```

---

### Task 2: Shortcut actions for the quick-actions sheet

**Files:**
- Create: `vue/src/util/mobile/shortcutActions.ts`
- Test: `vue/src/util/mobile/__tests__/shortcutActions.test.ts`

**Interfaces:**
- Produces:
```ts
interface ShortcutTag { id: number | string; name: string }
interface ShortcutActionContext {
  shortcut: Record<string, string | undefined>
  tags: ShortcutTag[]
  quickMovePaths: { dir: string; zh: string }[]
  t: (key: string, named?: Record<string, unknown>) => string
}
interface AssignedShortcutAction { action: string; label: string; keys: string; menuKey: string; tagId?: number | string }
shortcutActionToMenuKey(action: string, tags: ShortcutTag[]): string | null
listAssignedShortcutActions(ctx: ShortcutActionContext): AssignedShortcutAction[]
```
`menuKey` is the key `onContextMenuClick` understands (`deleteFiles`, `download`, `toggle-tag-<id>`, `copy-to-<dir>`, `move-to-<dir>`). The mapping matches the desktop keydown handler in `useFileItemActions.tsx` (≈ lines 386-412), which stays unchanged.

- [ ] **Step 1: Write the failing test**

`vue/src/util/mobile/__tests__/shortcutActions.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { listAssignedShortcutActions, shortcutActionToMenuKey } from '../shortcutActions'

const tags = [{ id: 7, name: 'like' }, { id: 9, name: 'nsfw' }]
const quickMovePaths = [{ dir: 'D:/out/keep', zh: 'Keep' }]
const t = (k: string, named?: Record<string, unknown>) => (named ? `${k}(${String(named.tag)})` : k)

describe('shortcutActionToMenuKey', () => {
  it('maps built-in actions', () => {
    expect(shortcutActionToMenuKey('delete', tags)).toBe('deleteFiles')
    expect(shortcutActionToMenuKey('download', tags)).toBe('download')
  })
  it('maps a tag toggle by tag name to the tag id', () => {
    expect(shortcutActionToMenuKey('toggle_tag_nsfw', tags)).toBe('toggle-tag-9')
  })
  it('returns null for a tag that no longer exists', () => {
    expect(shortcutActionToMenuKey('toggle_tag_gone', tags)).toBeNull()
  })
  it('maps copy and move targets', () => {
    expect(shortcutActionToMenuKey('copy_to_D:/out/keep', tags)).toBe('copy-to-D:/out/keep')
    expect(shortcutActionToMenuKey('move_to_D:/out/keep', tags)).toBe('move-to-D:/out/keep')
  })
  it('returns null for unknown actions', () => {
    expect(shortcutActionToMenuKey('something', tags)).toBeNull()
  })
})

describe('listAssignedShortcutActions', () => {
  it('lists only actions with a key, in settings order', () => {
    const shortcut = { delete: 'KeyD', download: '', toggle_tag_like: 'KeyL', 'move_to_D:/out/keep': 'Shift + KeyM' }
    const res = listAssignedShortcutActions({ shortcut, tags, quickMovePaths, t })
    expect(res.map((r) => r.action)).toEqual(['delete', 'toggle_tag_like', 'move_to_D:/out/keep'])
    expect(res[0]).toMatchObject({ label: 'deleteSelected', keys: 'KeyD', menuKey: 'deleteFiles' })
    expect(res[1]).toMatchObject({ label: 'toggleTagSelection(like)', menuKey: 'toggle-tag-7', tagId: 7 })
    expect(res[2]).toMatchObject({ label: 'moveTo Keep', keys: 'Shift + KeyM', menuKey: 'move-to-D:/out/keep' })
  })
  it('returns an empty list when nothing is assigned', () => {
    expect(listAssignedShortcutActions({ shortcut: { delete: '', download: '' }, tags, quickMovePaths, t })).toEqual([])
  })
})
```

- [ ] **Step 2: Run it, expect failure**

Run: `yarn test src/util/mobile/__tests__/shortcutActions.test.ts`
Expected: FAIL, cannot resolve `../shortcutActions`.

- [ ] **Step 3: Implement**

`vue/src/util/mobile/shortcutActions.ts`:
```ts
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

/** Same mapping as the desktop keydown handler in useFileItemActions.tsx. */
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

/** Shortcuts that have a key assigned, in the order Global Settings lists them. */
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
  return candidates.flatMap((c) => {
    const keys = ctx.shortcut[c.action]
    const menuKey = shortcutActionToMenuKey(c.action, ctx.tags)
    return keys && menuKey ? [{ ...c, keys, menuKey }] : []
  })
}
```

- [ ] **Step 4: Run, expect pass**

Run: `yarn test src/util/mobile/__tests__/shortcutActions.test.ts` → PASS (7 tests).

- [ ] **Step 5: Commit**

```powershell
git add src/util/mobile/shortcutActions.ts src/util/mobile/__tests__/shortcutActions.test.ts
git commit -m "feat(mobile): shortcut action list for quick actions"
```

---

### Task 3: Back stack (Android back button)

**Files:**
- Create: `vue/src/util/mobile/backStack.ts`
- Test: `vue/src/util/mobile/__tests__/backStack.test.ts`
- Create: `vue/src/util/mobile/useBackStack.ts`

**Interfaces:**
- Produces:
```ts
interface BackStackDeps { pushState: () => void; goBack: () => void; showExitHint: () => void; now: () => number; exitWindowMs?: number }
interface BackStack {
  arm(): void                                   // push the guard entry if not already armed
  onPopState(): void                            // the guard was consumed by a back press
  pushLayer(close: () => void): number          // returns a layer id; arms the guard
  removeLayer(id: number): void                 // UI closed it itself; does not call close
  setFallback(fn: (() => boolean) | null): void // pane "go up"; return true if handled
  depth(): number
}
createBackStack(deps: BackStackDeps): BackStack
getBackStack(): BackStack                       // singleton bound to window.history
useBackLayer(open: Ref<boolean>, close: () => void): void
```

- [ ] **Step 1: Write the failing test**

`vue/src/util/mobile/__tests__/backStack.test.ts`:
```ts
import { describe, it, expect, vi } from 'vitest'
import { createBackStack } from '../backStack'

const setup = () => {
  let now = 0
  const deps = { pushState: vi.fn(), goBack: vi.fn(), showExitHint: vi.fn(), now: () => now }
  const stack = createBackStack(deps)
  return { stack, deps, advance: (ms: number) => { now += ms } }
}

describe('createBackStack', () => {
  it('arms the history guard only once', () => {
    const { stack, deps } = setup()
    stack.arm()
    stack.arm()
    expect(deps.pushState).toHaveBeenCalledTimes(1)
  })

  it('pushing a layer arms the guard', () => {
    const { stack, deps } = setup()
    stack.pushLayer(() => {})
    expect(deps.pushState).toHaveBeenCalledTimes(1)
  })

  it('back closes the top layer only and re-arms', () => {
    const { stack, deps } = setup()
    const a = vi.fn()
    const b = vi.fn()
    stack.pushLayer(a)
    stack.pushLayer(b)
    stack.onPopState()
    expect(b).toHaveBeenCalledTimes(1)
    expect(a).not.toHaveBeenCalled()
    expect(stack.depth()).toBe(1)
    expect(deps.pushState).toHaveBeenCalledTimes(2)
  })

  it('removeLayer drops a layer without closing it', () => {
    const { stack } = setup()
    const a = vi.fn()
    const b = vi.fn()
    stack.pushLayer(a)
    const idB = stack.pushLayer(b)
    stack.removeLayer(idB)
    stack.onPopState()
    expect(b).not.toHaveBeenCalled()
    expect(a).toHaveBeenCalledTimes(1)
  })

  it('uses the pane fallback when no layer is open', () => {
    const { stack, deps } = setup()
    const fallback = vi.fn(() => true)
    stack.setFallback(fallback)
    stack.arm()
    stack.onPopState()
    expect(fallback).toHaveBeenCalledTimes(1)
    expect(deps.showExitHint).not.toHaveBeenCalled()
    expect(deps.pushState).toHaveBeenCalledTimes(2)
  })

  it('at the root: first back hints, second back within 2s leaves', () => {
    const { stack, deps, advance } = setup()
    stack.setFallback(() => false)
    stack.arm()
    stack.onPopState()
    expect(deps.showExitHint).toHaveBeenCalledTimes(1)
    expect(deps.pushState).toHaveBeenCalledTimes(2)
    advance(1500)
    stack.onPopState()
    expect(deps.goBack).toHaveBeenCalledTimes(1)
    expect(deps.pushState).toHaveBeenCalledTimes(2)
  })

  it('at the root: a second back after the window hints again', () => {
    const { stack, deps, advance } = setup()
    stack.arm()
    stack.onPopState()
    advance(2500)
    stack.onPopState()
    expect(deps.showExitHint).toHaveBeenCalledTimes(2)
    expect(deps.goBack).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run, expect failure**

Run: `yarn test src/util/mobile/__tests__/backStack.test.ts` → FAIL (module missing).

- [ ] **Step 3: Implement `backStack.ts`**

```ts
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
```

- [ ] **Step 4: Run, expect pass**

Run: `yarn test src/util/mobile/__tests__/backStack.test.ts` → PASS (7 tests).

- [ ] **Step 5: Vue wrapper `useBackStack.ts`**

```ts
import { onBeforeUnmount, watch, type Ref } from 'vue'
import { message } from 'ant-design-vue'
import { t } from '@/i18n'
import { createBackStack, type BackStack } from './backStack'

let instance: BackStack | null = null

export const getBackStack = (): BackStack => {
  if (!instance) {
    const stack = createBackStack({
      pushState: () => history.pushState({ iibBackGuard: true }, ''),
      goBack: () => history.back(),
      now: () => Date.now(),
      showExitHint: () => { message.info(t('pressBackAgainToExit'), 2) }
    })
    window.addEventListener('popstate', () => stack.onPopState())
    instance = stack
  }
  return instance
}

/** Registers a closable layer while `open` is true. Back closes it via `close`. */
export const useBackLayer = (open: Ref<boolean>, close: () => void) => {
  const stack = getBackStack()
  let id: number | null = null
  const stop = watch(open, (v) => {
    if (v && id === null) {
      id = stack.pushLayer(() => {
        id = null
        close()
      })
    } else if (!v && id !== null) {
      stack.removeLayer(id)
      id = null
    }
  }, { immediate: true })
  onBeforeUnmount(() => {
    stop()
    if (id !== null) {
      stack.removeLayer(id)
      id = null
    }
  })
}
```

- [ ] **Step 6: Type-check and commit**

Run: `yarn type-check` → no new errors.
```powershell
git add src/util/mobile/backStack.ts src/util/mobile/useBackStack.ts src/util/mobile/__tests__/backStack.test.ts
git commit -m "feat(mobile): back stack for android back button"
```

---

### Task 4: Gesture recognizer

**Files:**
- Create: `vue/src/util/mobile/gesture.ts`
- Test: `vue/src/util/mobile/__tests__/gesture.test.ts`

**Interfaces:**
- Produces:
```ts
type SwipeDirection = 'left' | 'right' | 'up' | 'down'
type Axis = 'x' | 'y'
interface PointerSample { id: number; x: number; y: number; t: number }
interface GestureHandlers {
  onDrag?(axis: Axis, dx: number, dy: number): void   // dx/dy from gesture start
  onSwipe?(dir: SwipeDirection): void
  onDragCancel?(axis: Axis): void
  onTap?(x: number, y: number): void                   // delayed by doubleTapMs
  onDoubleTap?(x: number, y: number): void
  onPinchStart?(cx: number, cy: number): void
  onPinch?(scale: number, cx: number, cy: number): void // scale relative to pinch start
  onPinchEnd?(): void
  onPan?(dx: number, dy: number): void                 // incremental, only when isPanMode()
}
interface GestureOptions { axisLockPx; swipeDistancePx; swipeVelocity; tapMaxMs; doubleTapMs; doubleTapSlopPx; isPanMode: () => boolean }
createGestureRecognizer(h: GestureHandlers, o?: Partial<GestureOptions>): { down(p), move(p), up(p), cancel(p), reset() }
```

- [ ] **Step 1: Write the failing test**

`vue/src/util/mobile/__tests__/gesture.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createGestureRecognizer, type GestureHandlers, type GestureOptions } from '../gesture'

const P = (id: number, x: number, y: number, t: number) => ({ id, x, y, t })
const mk = (opts: Partial<GestureOptions> = {}) => {
  const h = {
    onDrag: vi.fn(), onSwipe: vi.fn(), onDragCancel: vi.fn(), onTap: vi.fn(), onDoubleTap: vi.fn(),
    onPinchStart: vi.fn(), onPinch: vi.fn(), onPinchEnd: vi.fn(), onPan: vi.fn()
  } satisfies GestureHandlers
  return { h, g: createGestureRecognizer(h, opts) }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('taps', () => {
  it('fires a tap after the double-tap window', () => {
    const { h, g } = mk()
    g.down(P(1, 100, 100, 0))
    g.up(P(1, 100, 100, 80))
    expect(h.onTap).not.toHaveBeenCalled()
    vi.advanceTimersByTime(250)
    expect(h.onTap).toHaveBeenCalledWith(100, 100)
  })
  it('detects a double tap and suppresses the single tap', () => {
    const { h, g } = mk()
    g.down(P(1, 100, 100, 0)); g.up(P(1, 100, 100, 80))
    g.down(P(1, 105, 102, 150)); g.up(P(1, 105, 102, 200))
    expect(h.onDoubleTap).toHaveBeenCalledWith(105, 102)
    vi.advanceTimersByTime(300)
    expect(h.onTap).not.toHaveBeenCalled()
  })
  it('a long press is not a tap', () => {
    const { h, g } = mk()
    g.down(P(1, 100, 100, 0)); g.up(P(1, 100, 100, 400))
    vi.advanceTimersByTime(300)
    expect(h.onTap).not.toHaveBeenCalled()
  })
})

describe('swipes', () => {
  it('locks to the dominant axis', () => {
    const { h, g } = mk()
    g.down(P(1, 300, 400, 0))
    g.move(P(1, 330, 405, 20))
    expect(h.onDrag).toHaveBeenLastCalledWith('x', 30, 5)
  })
  it('swipe left by distance', () => {
    const { h, g } = mk()
    g.down(P(1, 300, 400, 0))
    g.move(P(1, 280, 402, 50))
    g.move(P(1, 200, 405, 300))
    g.up(P(1, 200, 405, 400))
    expect(h.onSwipe).toHaveBeenCalledWith('left')
  })
  it('swipe up by velocity (flick)', () => {
    const { h, g } = mk()
    g.down(P(1, 200, 500, 0))
    g.move(P(1, 200, 470, 30))
    g.up(P(1, 200, 460, 50))
    expect(h.onSwipe).toHaveBeenCalledWith('up')
  })
  it('a slow short drag snaps back', () => {
    const { h, g } = mk()
    g.down(P(1, 200, 500, 0))
    g.move(P(1, 200, 480, 100))
    g.up(P(1, 200, 470, 1000))
    expect(h.onSwipe).not.toHaveBeenCalled()
    expect(h.onDragCancel).toHaveBeenCalledWith('y')
  })
  it('cancel never swipes', () => {
    const { h, g } = mk()
    g.down(P(1, 300, 400, 0))
    g.move(P(1, 150, 400, 50))
    g.cancel(P(1, 150, 400, 60))
    expect(h.onSwipe).not.toHaveBeenCalled()
    expect(h.onDragCancel).toHaveBeenCalledWith('x')
  })
})

describe('pan mode', () => {
  it('emits incremental pans instead of drags and swipes', () => {
    const { h, g } = mk({ isPanMode: () => true })
    g.down(P(1, 100, 100, 0))
    g.move(P(1, 120, 100, 20))
    g.move(P(1, 130, 110, 40))
    g.up(P(1, 130, 110, 60))
    expect(h.onPan).toHaveBeenNthCalledWith(1, 20, 0)
    expect(h.onPan).toHaveBeenNthCalledWith(2, 10, 10)
    expect(h.onDrag).not.toHaveBeenCalled()
    expect(h.onSwipe).not.toHaveBeenCalled()
    vi.advanceTimersByTime(300)
    expect(h.onTap).not.toHaveBeenCalled()
  })
})

describe('pinch', () => {
  it('reports scale relative to the start distance and its centre', () => {
    const { h, g } = mk()
    g.down(P(1, 100, 100, 0))
    g.down(P(2, 200, 100, 10))
    expect(h.onPinchStart).toHaveBeenCalledWith(150, 100)
    g.move(P(2, 300, 100, 20))
    expect(h.onPinch).toHaveBeenLastCalledWith(2, 200, 100)
    g.up(P(2, 300, 100, 30))
    expect(h.onPinchEnd).toHaveBeenCalledTimes(1)
    g.up(P(1, 100, 100, 40))
    vi.advanceTimersByTime(300)
    expect(h.onTap).not.toHaveBeenCalled()
    expect(h.onSwipe).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run, expect failure**

Run: `yarn test src/util/mobile/__tests__/gesture.test.ts` → FAIL (module missing).

- [ ] **Step 3: Implement `gesture.ts`**

```ts
export type SwipeDirection = 'left' | 'right' | 'up' | 'down'
export type Axis = 'x' | 'y'
export interface PointerSample { id: number; x: number; y: number; t: number }

export interface GestureHandlers {
  onDrag?: (axis: Axis, dx: number, dy: number) => void
  onSwipe?: (dir: SwipeDirection) => void
  onDragCancel?: (axis: Axis) => void
  onTap?: (x: number, y: number) => void
  onDoubleTap?: (x: number, y: number) => void
  onPinchStart?: (cx: number, cy: number) => void
  onPinch?: (scale: number, cx: number, cy: number) => void
  onPinchEnd?: () => void
  onPan?: (dx: number, dy: number) => void
}

export interface GestureOptions {
  axisLockPx: number
  swipeDistancePx: number
  swipeVelocity: number
  tapMaxMs: number
  doubleTapMs: number
  doubleTapSlopPx: number
  isPanMode: () => boolean
}

export const defaultGestureOptions: GestureOptions = {
  axisLockPx: 10,
  swipeDistancePx: 60,
  swipeVelocity: 0.4,
  tapMaxMs: 250,
  doubleTapMs: 250,
  doubleTapSlopPx: 30,
  isPanMode: () => false
}

type State = 'idle' | 'pending' | 'drag' | 'pan' | 'pinch' | 'ignore'

export const createGestureRecognizer = (h: GestureHandlers, partial: Partial<GestureOptions> = {}) => {
  const o: GestureOptions = { ...defaultGestureOptions, ...partial }
  const pointers = new Map<number, PointerSample>()
  let state: State = 'idle'
  let start: PointerSample | null = null
  let last: PointerSample | null = null
  let axis: Axis = 'y'
  let pinchStartDist = 1
  let lastTap: PointerSample | null = null
  let tapTimer: ReturnType<typeof setTimeout> | null = null

  const pair = () => {
    const [a, b] = [...pointers.values()]
    return { a, b }
  }
  const dist = () => {
    const { a, b } = pair()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const center = () => {
    const { a, b } = pair()
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }

  const down = (p: PointerSample) => {
    pointers.set(p.id, p)
    if (pointers.size === 2) {
      if (state === 'drag') h.onDragCancel?.(axis)
      state = 'pinch'
      pinchStartDist = Math.max(dist(), 1)
      const c = center()
      h.onPinchStart?.(c.x, c.y)
      return
    }
    if (pointers.size > 2) return
    state = 'pending'
    start = p
    last = p
  }

  const move = (p: PointerSample) => {
    if (!pointers.has(p.id)) return
    pointers.set(p.id, p)
    if (state === 'pinch') {
      if (pointers.size < 2) return
      const c = center()
      h.onPinch?.(dist() / pinchStartDist, c.x, c.y)
      return
    }
    if (!start || !last || state === 'ignore' || state === 'idle') return
    const dx = p.x - start.x
    const dy = p.y - start.y
    if (state === 'pending' && Math.max(Math.abs(dx), Math.abs(dy)) >= o.axisLockPx) {
      if (o.isPanMode()) {
        state = 'pan'
      } else {
        state = 'drag'
        axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      }
    }
    if (state === 'pan') h.onPan?.(p.x - last.x, p.y - last.y)
    else if (state === 'drag') h.onDrag?.(axis, dx, dy)
    last = p
  }

  const finish = (p: PointerSample, cancelled: boolean) => {
    if (!pointers.has(p.id)) return
    pointers.delete(p.id)
    const prev = state
    if (prev === 'pinch' || prev === 'ignore') {
      if (prev === 'pinch') h.onPinchEnd?.()
      state = pointers.size ? 'ignore' : 'idle'
      return
    }
    state = 'idle'
    if (!start) return
    const dx = p.x - start.x
    const dy = p.y - start.y
    const dt = Math.max(p.t - start.t, 1)
    if (prev === 'drag') {
      const d = axis === 'x' ? dx : dy
      const committed = Math.abs(d) >= o.swipeDistancePx || Math.abs(d) / dt >= o.swipeVelocity
      if (!cancelled && committed) {
        h.onSwipe?.(axis === 'x' ? (d < 0 ? 'left' : 'right') : (d < 0 ? 'up' : 'down'))
      } else {
        h.onDragCancel?.(axis)
      }
      return
    }
    if (prev === 'pending' && !cancelled && dt <= o.tapMaxMs) {
      const isDouble = lastTap &&
        p.t - lastTap.t <= o.doubleTapMs &&
        Math.hypot(p.x - lastTap.x, p.y - lastTap.y) <= o.doubleTapSlopPx
      if (isDouble) {
        if (tapTimer) clearTimeout(tapTimer)
        tapTimer = null
        lastTap = null
        h.onDoubleTap?.(p.x, p.y)
        return
      }
      lastTap = p
      tapTimer = setTimeout(() => {
        tapTimer = null
        lastTap = null
        h.onTap?.(p.x, p.y)
      }, o.doubleTapMs)
    }
  }

  const reset = () => {
    pointers.clear()
    state = 'idle'
    if (tapTimer) clearTimeout(tapTimer)
    tapTimer = null
    lastTap = null
  }

  return {
    down,
    move,
    up: (p: PointerSample) => finish(p, false),
    cancel: (p: PointerSample) => finish(p, true),
    reset
  }
}
```

- [ ] **Step 4: Run, expect pass**

Run: `yarn test src/util/mobile/__tests__/gesture.test.ts` → PASS (10 tests).

- [ ] **Step 5: Commit**

```powershell
git add src/util/mobile/gesture.ts src/util/mobile/__tests__/gesture.test.ts
git commit -m "feat(mobile): pointer gesture recognizer"
```

---

### Task 5: Viewer maths and text helpers

**Files:**
- Create: `vue/src/util/mobile/zoomMath.ts`, `mediaIndex.ts`, `promptFormat.ts`, `tagAlphabet.ts`, `aiTagSuggest.ts` (all in `vue/src/util/mobile/`)
- Test: `vue/src/util/mobile/__tests__/zoomMath.test.ts`, `mediaIndex.test.ts`, `promptFormat.test.ts`, `tagAlphabet.test.ts`, `aiTagSuggest.test.ts`

**Interfaces:**
- Produces:
```ts
// zoomMath.ts — points are relative to the viewport centre; transform is translate(x,y) scale(s), origin centre
interface Size { w: number; h: number }; interface Point { x: number; y: number }
interface ZoomState { scale: number; x: number; y: number }
IDENTITY: ZoomState; MIN_SCALE = 1; MAX_SCALE = 5; DOUBLE_TAP_SCALE = 2.5
containedSize(natural: Size, viewport: Size): Size
clampZoom(z: ZoomState, viewport: Size, content: Size): ZoomState
pinchZoom(start: ZoomState, factor: number, startCenter: Point, center: Point, viewport: Size, content: Size): ZoomState
toggleDoubleTapZoom(z: ZoomState, tap: Point, viewport: Size, content: Size): ZoomState
panBy(z: ZoomState, dx: number, dy: number, viewport: Size, content: Size): ZoomState
// mediaIndex.ts
buildMediaIndex(files: { name: string; type: string }[], isMedia: (name: string) => boolean): number[]
neighborFileIdx(media: number[], fileIdx: number, delta: 1 | -1): number | null
resolveCurrentFileIdx(media: number[], fileIdx: number): number | null
middleEllipsis(text: string, max: number): string
// promptFormat.ts
escapeHtml(s: string): string
spanWrap(text: string, showComma: boolean): string
// tagAlphabet.ts
groupTagsAlphabetically<T extends { name: string; display_name?: string | null }>(tags: T[], getSpell: (char: string) => unknown): [string, T[]][]
// aiTagSuggest.ts
buildAiTagMessages(prompt: string, tagNames: string[]): AIChatMessage[]
pickTagsFromAiReply<T extends { id: number | string; name: string }>(reply: string, allTags: T[], existingIds: Set<T['id']>): { matched: T[]; toAdd: T[] }
```

- [ ] **Step 1: Write the failing tests**

`vue/src/util/mobile/__tests__/zoomMath.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { IDENTITY, clampZoom, containedSize, panBy, pinchZoom, toggleDoubleTapZoom } from '../zoomMath'

const viewport = { w: 400, h: 800 }
const content = { w: 400, h: 300 } // landscape image fitted into a portrait viewport

describe('zoomMath', () => {
  it('fits a landscape image by width', () => {
    expect(containedSize({ w: 1600, h: 1200 }, viewport)).toEqual({ w: 400, h: 300 })
  })
  it('falls back to the viewport when the natural size is unknown', () => {
    expect(containedSize({ w: 0, h: 0 }, viewport)).toEqual(viewport)
  })
  it('clamps scale and forbids panning at 1x', () => {
    expect(clampZoom({ scale: 0.5, x: 50, y: 50 }, viewport, content)).toEqual({ scale: 1, x: 0, y: 0 })
    expect(clampZoom({ scale: 9, x: 0, y: 0 }, viewport, content).scale).toBe(5)
  })
  it('double tap zooms 2.5x around the tap point, then resets', () => {
    const z = toggleDoubleTapZoom(IDENTITY, { x: 100, y: 0 }, viewport, content)
    expect(z).toEqual({ scale: 2.5, x: -150, y: 0 })
    expect(toggleDoubleTapZoom(z, { x: 0, y: 0 }, viewport, content)).toEqual(IDENTITY)
  })
  it('pinch keeps the point under the fingers fixed', () => {
    const z = pinchZoom(IDENTITY, 2, { x: 0, y: 0 }, { x: 0, y: 0 }, viewport, content)
    expect(z).toEqual({ scale: 2, x: 0, y: 0 })
    const z2 = pinchZoom(IDENTITY, 2, { x: 50, y: 0 }, { x: 50, y: 0 }, viewport, content)
    expect(z2).toEqual({ scale: 2, x: -50, y: 0 })
  })
  it('pan is clamped to the image bounds', () => {
    const z = panBy({ scale: 2, x: 0, y: 0 }, 1000, 1000, viewport, content)
    // content 800x600 at 2x: maxX = (800-400)/2 = 200, maxY = max(0,(600-800)/2) = 0
    expect(z).toEqual({ scale: 2, x: 200, y: 0 })
  })
})
```

`vue/src/util/mobile/__tests__/mediaIndex.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { buildMediaIndex, middleEllipsis, neighborFileIdx, resolveCurrentFileIdx } from '../mediaIndex'

const files = [
  { name: 'sub', type: 'dir' },
  { name: '1.png', type: 'file' },
  { name: 'notes.txt', type: 'file' },
  { name: '2.mp4', type: 'file' },
  { name: '3.jpg', type: 'file' }
]
const isMedia = (n: string) => /\.(png|jpg|mp4)$/.test(n)
const media = buildMediaIndex(files, isMedia)

describe('mediaIndex', () => {
  it('keeps only media files, as indices into files', () => {
    expect(media).toEqual([1, 3, 4])
  })
  it('finds neighbours', () => {
    expect(neighborFileIdx(media, 3, 1)).toBe(4)
    expect(neighborFileIdx(media, 3, -1)).toBe(1)
    expect(neighborFileIdx(media, 4, 1)).toBeNull()
    expect(neighborFileIdx(media, 1, -1)).toBeNull()
    expect(neighborFileIdx(media, 2, 1)).toBeNull()
  })
  it('resolves the current index after the list changed', () => {
    expect(resolveCurrentFileIdx(media, 3)).toBe(3)
    expect(resolveCurrentFileIdx(media, 2)).toBe(3)
    expect(resolveCurrentFileIdx(media, 9)).toBe(4)
    expect(resolveCurrentFileIdx([1], 0)).toBe(1)
    expect(resolveCurrentFileIdx([], 0)).toBeNull()
  })
  it('ellipsizes in the middle', () => {
    expect(middleEllipsis('short.png', 20)).toBe('short.png')
    const r = middleEllipsis('a_very_long_file_name_0042.png', 16)
    expect(r).toHaveLength(16)
    expect(r.startsWith('a_very_l')).toBe(true)
    expect(r.endsWith('042.png')).toBe(true)
    expect(r).toContain('…')
  })
})
```

`vue/src/util/mobile/__tests__/promptFormat.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { escapeHtml, spanWrap } from '../promptFormat'

describe('promptFormat', () => {
  it('escapes html', () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;')
  })
  it('returns empty for empty input', () => {
    expect(spanWrap('', false)).toBe('')
  })
  it('wraps tag-style prompts in spans', () => {
    const html = spanWrap('1girl, solo, (masterpiece:1.2), smile', false)
    expect(html).toContain('<span class="tag short-tag">1girl</span>')
    expect(html).toContain('<span class="tag has-parentheses short-tag">(masterpiece:1.2)</span>')
    expect(html).toContain('</span> <span')
  })
  it('joins with commas when showComma is on', () => {
    expect(spanWrap('a, b', true)).toBe('<span class="tag short-tag">a</span>,<span class="tag short-tag">b</span>')
  })
  it('keeps natural language as paragraphs', () => {
    const text = 'A photo of a cat sitting on a windowsill in the warm afternoon light'
    expect(spanWrap(text, false)).toBe(`<p class="natural-text">${text}</p>`)
  })
  it('renders BREAK markers', () => {
    expect(spanWrap('a, b BREAK c', false)).toContain('BREAK</span><br>')
  })
})
```

`vue/src/util/mobile/__tests__/tagAlphabet.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { groupTagsAlphabetically } from '../tagAlphabet'

const tag = (name: string, display_name: string | null = null) => ({ name, display_name })

describe('groupTagsAlphabetically', () => {
  it('groups by first letter, # first, keeps input order inside groups', () => {
    const res = groupTagsAlphabetically([tag('apple'), tag('Banana'), tag('1x'), tag('avocado')], () => '')
    expect(res.map(([k, v]) => [k, v.map((x) => x.name)])).toEqual([
      ['#', ['1x']],
      ['A', ['apple', 'avocado']],
      ['B', ['Banana']]
    ])
  })
  it('prefers display_name', () => {
    expect(groupTagsAlphabetically([tag('zzz', 'Alpha')], () => '')[0][0]).toBe('A')
  })
  it('uses pinyin for chinese and # when it fails', () => {
    expect(groupTagsAlphabetically([tag('猫')], () => '[mao]')[0][0]).toBe('M')
    expect(groupTagsAlphabetically([tag('猫')], () => { throw new Error('x') })[0][0]).toBe('#')
  })
})
```

`vue/src/util/mobile/__tests__/aiTagSuggest.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { buildAiTagMessages, pickTagsFromAiReply } from '../aiTagSuggest'

describe('aiTagSuggest', () => {
  it('builds system + user messages', () => {
    const msgs = buildAiTagMessages('1girl, cat ears', ['like', 'cat'])
    expect(msgs[0].role).toBe('system')
    expect(msgs[0].content).toContain('Available tags: like, cat')
    expect(msgs[1]).toEqual({ role: 'user', content: 'Please analyze this prompt and return matching tags: 1girl, cat ears' })
  })
  it('matches case-insensitively and by containment, skipping already applied', () => {
    const all = [{ id: 1, name: 'cat' }, { id: 2, name: 'catgirl' }, { id: 3, name: 'bird' }]
    const { matched, toAdd } = pickTagsFromAiReply(' Cat, dog ', all, new Set([1]))
    expect(matched.map((t) => t.id)).toEqual([1, 2])
    expect(toAdd.map((t) => t.id)).toEqual([2])
  })
  it('handles an empty reply', () => {
    expect(pickTagsFromAiReply('  ', [{ id: 1, name: 'cat' }], new Set())).toEqual({ matched: [], toAdd: [] })
  })
})
```

- [ ] **Step 2: Run, expect failure**

Run: `yarn test` → the five new files FAIL (modules missing).

- [ ] **Step 3: Implement the modules**

`vue/src/util/mobile/zoomMath.ts`:
```ts
export interface Size { w: number; h: number }
export interface Point { x: number; y: number }
export interface ZoomState { scale: number; x: number; y: number }

export const MIN_SCALE = 1
export const MAX_SCALE = 5
export const DOUBLE_TAP_SCALE = 2.5
export const IDENTITY: ZoomState = Object.freeze({ scale: 1, x: 0, y: 0 }) as ZoomState

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export const containedSize = (natural: Size, viewport: Size): Size => {
  if (!natural.w || !natural.h) return { ...viewport }
  const k = Math.min(viewport.w / natural.w, viewport.h / natural.h)
  return { w: natural.w * k, h: natural.h * k }
}

export const clampZoom = (z: ZoomState, viewport: Size, content: Size): ZoomState => {
  const scale = clamp(z.scale, MIN_SCALE, MAX_SCALE)
  const maxX = Math.max(0, (content.w * scale - viewport.w) / 2)
  const maxY = Math.max(0, (content.h * scale - viewport.h) / 2)
  return { scale, x: clamp(z.x, -maxX, maxX) + 0, y: clamp(z.y, -maxY, maxY) + 0 }
}

export const pinchZoom = (start: ZoomState, factor: number, startCenter: Point, center: Point, viewport: Size, content: Size): ZoomState => {
  const scale = clamp(start.scale * factor, MIN_SCALE, MAX_SCALE)
  const k = scale / start.scale
  return clampZoom({
    scale,
    x: center.x - (startCenter.x - start.x) * k,
    y: center.y - (startCenter.y - start.y) * k
  }, viewport, content)
}

export const toggleDoubleTapZoom = (z: ZoomState, tap: Point, viewport: Size, content: Size): ZoomState => {
  if (z.scale > 1.01) return { ...IDENTITY }
  return clampZoom({
    scale: DOUBLE_TAP_SCALE,
    x: tap.x * (1 - DOUBLE_TAP_SCALE),
    y: tap.y * (1 - DOUBLE_TAP_SCALE)
  }, viewport, content)
}

export const panBy = (z: ZoomState, dx: number, dy: number, viewport: Size, content: Size): ZoomState =>
  clampZoom({ ...z, x: z.x + dx, y: z.y + dy }, viewport, content)
```
(The `+ 0` turns `-0` into `0` so `toEqual` comparisons hold.)

`vue/src/util/mobile/mediaIndex.ts`:
```ts
export interface NamedFile { name: string; type: string }

export const buildMediaIndex = (files: NamedFile[], isMedia: (name: string) => boolean): number[] =>
  files.flatMap((f, i) => (f.type === 'file' && isMedia(f.name) ? [i] : []))

export const neighborFileIdx = (media: number[], fileIdx: number, delta: 1 | -1): number | null => {
  const pos = media.indexOf(fileIdx)
  if (pos === -1) return null
  return media[pos + delta] ?? null
}

/** Keep fileIdx if it is media; else the next media after it; else the last one before it. */
export const resolveCurrentFileIdx = (media: number[], fileIdx: number): number | null => {
  if (media.includes(fileIdx)) return fileIdx
  const after = media.find((i) => i > fileIdx)
  if (after !== undefined) return after
  for (let i = media.length - 1; i >= 0; i--) {
    if (media[i] < fileIdx) return media[i]
  }
  return null
}

export const middleEllipsis = (text: string, max: number): string => {
  if (text.length <= max) return text
  const keep = Math.max(max - 1, 2)
  const head = Math.ceil(keep / 2)
  const tail = keep - head
  return text.slice(0, head) + '…' + text.slice(text.length - tail)
}
```

`vue/src/util/mobile/promptFormat.ts` (copied from `fullScreenContextMenu.vue` lines 186-262, with `showComma` made a parameter):
```ts
export const escapeHtml = (s: string) => s
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

const getTextLength = (text: string): number => {
  let length = 0
  for (const char of text) {
    length += /[\u4e00-\u9fa5]/.test(char) ? 3 : 1
  }
  return length
}

const isTagStylePrompt = (tags: string[]): boolean => {
  if (tags.length === 0) return false
  let totalLength = 0
  for (const tag of tags) {
    const tagLength = getTextLength(tag)
    totalLength += tagLength
    if (tagLength > 50) return false
  }
  return totalLength / tags.length <= 30
}

/** Input must already be HTML-escaped (see escapeHtml). */
export const spanWrap = (text: string, showComma: boolean): string => {
  if (!text) return ''
  const specBreakTag = 'BREAK'
  const values = text
    .replace(/&gt;\s/g, '> ,')
    .replace(/\sBREAK\s/g, ',' + specBreakTag + ',')
    .split(/[\n,]+/)
    .map((v) => v.trim())
    .filter((v) => v)
  if (!isTagStylePrompt(values)) {
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line)
      .map((line) => `<p class="natural-text">${line}</p>`)
      .join('')
  }
  const frags = [] as string[]
  let parenthesisActive = false
  for (const value of values) {
    if (value === specBreakTag) {
      frags.push('<br><span class="tag" style="color:var(--zp-secondary)">BREAK</span><br>')
      continue
    }
    if (!parenthesisActive) parenthesisActive = value.includes('(')
    const classList = ['tag']
    if (parenthesisActive) classList.push('has-parentheses')
    if (value.length < 32) classList.push('short-tag')
    frags.push(`<span class="${classList.join(' ')}">${value}</span>`)
    if (parenthesisActive) parenthesisActive = !value.includes(')')
  }
  return frags.join(showComma ? ',' : ' ')
}
```

`vue/src/util/mobile/tagAlphabet.ts` (copied from `fullScreenContextMenu.vue#tagAlphabet`):
```ts
export interface AlphabetTag { name: string; display_name?: string | null }

export const groupTagsAlphabetically = <T extends AlphabetTag>(
  tags: T[],
  getSpell: (char: string) => unknown
): [string, T[]][] => {
  const groups: Record<string, T[]> = {}
  for (const tag of tags) {
    const char = tag.display_name?.[0] || tag.name?.[0] || ''
    let pos = '#'
    if (/[a-z]/i.test(char)) {
      pos = char.toUpperCase()
    } else if (/[\u4e00-\u9fa5]/.test(char)) {
      try {
        pos = /^\[?(\w)/.exec(getSpell(char) + '')?.[1] ?? '#'
      } catch (error) {
        console.log('err', error)
      }
    }
    pos = pos.toUpperCase()
    ;(groups[pos] ||= []).push(tag)
  }
  return Object.entries(groups).sort((a, b) => a[0].charCodeAt(0) - b[0].charCodeAt(0))
}
```

`vue/src/util/mobile/aiTagSuggest.ts` (prompt text copied verbatim from `fullScreenContextMenu.vue#analyzeTagsWithAI`):
```ts
import type { AIChatMessage } from '@/api'

export const buildAiTagMessages = (prompt: string, tagNames: string[]): AIChatMessage[] => {
  const availableTags = tagNames.join(', ')
  const systemMessage = `You are a professional AI assistant responsible for analyzing Stable Diffusion prompts and categorizing them into appropriate tags.

Your task is:
1. Analyze the given prompt
2. Find all relevant tags from the provided tag list
3. Return only the matching tag names, separated by commas
4. If no tags match, return an empty string
5. Tag matching should be based on semantic similarity and thematic relevance

Available tags: ${availableTags}

Please return only tag names, do not include any other content.`
  return [
    { role: 'system', content: systemMessage },
    { role: 'user', content: `Please analyze this prompt and return matching tags: ${prompt}` }
  ]
}

export const pickTagsFromAiReply = <T extends { id: number | string; name: string }>(
  reply: string,
  allTags: T[],
  existingIds: Set<T['id']>
): { matched: T[]; toAdd: T[] } => {
  const names = reply.trim().split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
  if (!names.length) return { matched: [], toAdd: [] }
  const matched = allTags.filter((tag) => {
    const n = tag.name.toLowerCase()
    return names.some((m) => n === m || n.includes(m) || m.includes(n))
  })
  return { matched, toAdd: matched.filter((tag) => !existingIds.has(tag.id)) }
}
```

- [ ] **Step 4: Run, expect pass**

Run: `yarn test` → all PASS.

- [ ] **Step 5: Type-check and commit**

Run: `yarn type-check` → no new errors.
```powershell
git add src/util/mobile
git commit -m "feat(mobile): zoom maths, media index, prompt/tag helpers"
```

---

### Task 6: Viewer building blocks (sheet, media, info and tags panels)

These components get exercised in Task 7. This task ends with a clean type-check.

**Files:**
- Create: `vue/src/components/mobile/BottomSheet.vue`
- Create: `vue/src/util/mobile/useImageGenInfo.ts`
- Create: `vue/src/components/mobile/ZoomableMedia.vue`
- Create: `vue/src/components/mobile/MobileInfoPanel.vue`
- Create: `vue/src/components/mobile/MobileTagsPanel.vue`

**Interfaces:**
- Consumes: `useBackLayer` (Task 3); `spanWrap`, `escapeHtml`, `groupTagsAlphabetically`, `buildAiTagMessages`, `pickTagsFromAiReply`, `ZoomState` (Task 5).
- Produces:
  - `<BottomSheet v-model:open title?>` with a default slot.
  - `useImageGenInfo(path: Ref<string | undefined>)` → `{ imageGenInfo, loading, failed, geninfoStruct, geninfoStructNoPrompts, extraJsonMetaInfo, exifData, exifLoading, reload(), loadExif() }`.
  - `<ZoomableMedia :file :active :zoom? @natural-size="(w, h) => …">`.
  - `<MobileInfoPanel :file :idx :resolution? @context-menu-click>`.
  - `<MobileTagsPanel :file :idx @context-menu-click>`.

- [ ] **Step 1: `BottomSheet.vue`**

```vue
<script setup lang="ts">
import { toRef } from 'vue'
import { useBackLayer } from '@/util/mobile/useBackStack'

const props = defineProps<{ open: boolean; title?: string }>()
const emit = defineEmits<{ 'update:open': [v: boolean] }>()
const close = () => emit('update:open', false)
useBackLayer(toRef(props, 'open'), close)

let startY: number | null = null
const onHandleDown = (e: PointerEvent) => {
  startY = e.clientY
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
const onHandleUp = (e: PointerEvent) => {
  if (startY !== null && e.clientY - startY > 60) close()
  startY = null
}
</script>

<template>
  <Teleport to="body">
    <Transition name="iib-sheet">
      <div v-if="open" class="iib-sheet-root" @click.self="close">
        <div class="iib-sheet" role="dialog" aria-modal="true">
          <div class="iib-sheet-handle" @pointerdown="onHandleDown" @pointerup="onHandleUp"><span /></div>
          <div v-if="title" class="iib-sheet-title">{{ title }}</div>
          <div class="iib-sheet-body"><slot /></div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped lang="scss">
.iib-sheet-root {
  position: fixed;
  inset: 0;
  z-index: 6000;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.iib-sheet {
  background: var(--zp-primary-background);
  color: var(--zp-primary);
  border-radius: 16px 16px 0 0;
  max-height: 80dvh;
  display: flex;
  flex-direction: column;
  padding-bottom: env(safe-area-inset-bottom);
}
.iib-sheet-handle {
  padding: 10px 0 6px;
  display: flex;
  justify-content: center;
  touch-action: none;
  span {
    width: 40px;
    height: 4px;
    border-radius: 2px;
    background: var(--zp-secondary);
    opacity: 0.5;
  }
}
.iib-sheet-title {
  padding: 4px 16px 8px;
  font-weight: 600;
  font-size: 15px;
}
.iib-sheet-body {
  overflow-y: auto;
  padding-bottom: 8px;
}
.iib-sheet-enter-active,
.iib-sheet-leave-active {
  transition: background 200ms ease;
  .iib-sheet { transition: transform 200ms ease-out; }
}
.iib-sheet-enter-from,
.iib-sheet-leave-to {
  background: rgba(0, 0, 0, 0);
  .iib-sheet { transform: translateY(100%); }
}
</style>
```

- [ ] **Step 2: `useImageGenInfo.ts`**

```ts
import { computed, ref, watch, type Ref } from 'vue'
import { getImageExif, getImageGenerationInfo } from '@/api'
import { parse } from '@/util/stable-diffusion-image-metadata'
import { createReactiveQueue } from '@/util'
import { escapeHtml } from './promptFormat'

export const useImageGenInfo = (path: Ref<string | undefined>) => {
  const q = createReactiveQueue()
  const imageGenInfo = ref('')
  const failed = ref(false)
  const exifData = ref<Record<string, string>>({})
  const exifLoading = ref(false)
  let seq = 0
  let exifPath = ''

  const geninfoStruct = computed(() => parse(escapeHtml(imageGenInfo.value)))
  const geninfoStructNoPrompts = computed(() => {
    const p: Record<string, any> = { ...parse(escapeHtml(imageGenInfo.value)) }
    delete p.prompt
    delete p.negativePrompt
    delete p.extraJsonMetaInfo
    return p
  })
  // parsed from the raw text to avoid double escaping, like the desktop pane
  const extraJsonMetaInfo = computed(() => parse(imageGenInfo.value).extraJsonMetaInfo as Record<string, any> | undefined)

  const reload = () => {
    const p = path.value
    const token = ++seq
    imageGenInfo.value = ''
    failed.value = false
    q.tasks.forEach((v) => v.cancel())
    if (!p) return
    q.pushAction(() => getImageGenerationInfo(p)).res
      .then((v) => { if (token === seq) imageGenInfo.value = v })
      .catch(() => { if (token === seq) failed.value = true })
  }

  const loadExif = async () => {
    const p = path.value
    if (!p || exifPath === p) return
    exifPath = p
    exifLoading.value = true
    try {
      const data = await getImageExif(p)
      if (path.value === p) exifData.value = data
    } catch (error) {
      console.error('Failed to get EXIF data:', error)
      exifPath = ''
    } finally {
      exifLoading.value = false
    }
  }

  watch(path, () => {
    exifData.value = {}
    exifPath = ''
    reload()
  }, { immediate: true })

  return {
    imageGenInfo,
    loading: computed(() => !q.isIdle),
    failed,
    geninfoStruct,
    geninfoStructNoPrompts,
    extraJsonMetaInfo,
    exifData,
    exifLoading,
    reload,
    loadExif
  }
}
```

- [ ] **Step 3: `ZoomableMedia.vue`**

```vue
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FileNodeInfo } from '@/api/files'
import { isVideoFile } from '@/util'
import { toImageUrl, toRawFileUrl, toVideoCoverUrl } from '@/util/file'
import { fallbackImage } from 'vue3-ts-util'
import type { ZoomState } from '@/util/mobile/zoomMath'

const props = defineProps<{ file: FileNodeInfo; active: boolean; zoom?: ZoomState }>()
const emit = defineEmits<{ naturalSize: [w: number, h: number] }>()

const isVideo = computed(() => isVideoFile(props.file.name))
const video = ref<HTMLVideoElement>()
const failed = ref(false)
watch(() => props.file.fullpath, () => { failed.value = false })
watch(() => props.active, (v) => { if (!v) video.value?.pause() })

const imgStyle = computed(() => props.zoom
  ? { transform: `translate(${props.zoom.x}px, ${props.zoom.y}px) scale(${props.zoom.scale})` }
  : undefined)
const onImgLoad = (e: Event) => {
  const el = e.target as HTMLImageElement
  if (!failed.value) emit('naturalSize', el.naturalWidth, el.naturalHeight)
}
const onVideoMeta = () => {
  const v = video.value
  if (v) emit('naturalSize', v.videoWidth, v.videoHeight)
}
</script>

<template>
  <div class="zm">
    <video v-if="isVideo" ref="video" :src="active ? toRawFileUrl(file) : undefined" :poster="toVideoCoverUrl(file)"
      playsinline controls preload="metadata" @loadedmetadata="onVideoMeta" />
    <img v-else :src="failed ? fallbackImage : toImageUrl(file)" :alt="file.name" :style="imgStyle" draggable="false"
      @load="onImgLoad" @error="failed = true" />
  </div>
</template>

<style scoped lang="scss">
.zm {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}
img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  transform-origin: center center;
  user-select: none;
  -webkit-user-drag: none;
  -webkit-touch-callout: none;
}
video {
  max-width: 100%;
  max-height: 100%;
}
</style>
```

- [ ] **Step 4: `MobileInfoPanel.vue`**

```vue
<script setup lang="ts">
import { computed, watch } from 'vue'
import type { FileNodeInfo } from '@/api/files'
import type { MenuInfo } from 'ant-design-vue/lib/menu/src/interface'
import { useLocalStorage } from '@vueuse/core'
import { useGlobalStore } from '@/store/useGlobalStore'
import { copy2clipboardI18n, unescapeHtml } from '@/util'
import { prefix } from '@/util/const'
import { openEditPromptModal } from '@/components/functionalCallableComp'
import ExifBrowser from '@/components/ExifBrowser.vue'
import { EditOutlined } from '@/icon'
import { useImageGenInfo } from '@/util/mobile/useImageGenInfo'
import { spanWrap } from '@/util/mobile/promptFormat'

const props = defineProps<{ file: FileNodeInfo; idx: number; resolution?: string }>()
const emit = defineEmits<{ contextMenuClick: [e: MenuInfo, file: FileNodeInfo, idx: number] }>()
const global = useGlobalStore()

const path = computed(() => props.file?.fullpath)
const gi = useImageGenInfo(path)
const { imageGenInfo, failed, geninfoStruct, geninfoStructNoPrompts, extraJsonMetaInfo, exifData, exifLoading } = gi

// same storage keys as the desktop pane, so the chosen tab and full-path toggle carry over
const tab = useLocalStorage('iib@fullScreenContextMenu.prompt-tab', 'structedData' as 'structedData' | 'sourceText' | 'exif')
const showFullPath = useLocalStorage(prefix + 'contextShowFullPath', false)
watch(tab, (v) => { if (v === 'exif') gi.loadExif() }, { immediate: true })
watch(path, () => { if (tab.value === 'exif') gi.loadExif() })

const act = (key: string) => emit('contextMenuClick', { key } as MenuInfo, props.file, props.idx)
const copyPositivePrompt = () => {
  const neg = 'Negative prompt:'
  const raw = imageGenInfo.value
  const text = raw.includes(neg) ? raw.split(neg)[0] : raw.split('\n')[0] ?? ''
  copy2clipboardI18n(unescapeHtml(text.trim()))
}
const editPrompt = async () => {
  await openEditPromptModal(props.file)
  gi.reload()
}
const copyVal = (val: unknown) => copy2clipboardI18n(typeof val === 'object' ? JSON.stringify(val, null, 4) : String(val))
</script>

<template>
  <div class="m-info">
    <h2 class="m-panel-title">{{ $t('mobileInfoTitle') }}</h2>
    <div class="m-info-actions">
      <a-button size="small" @click="act('download')">{{ $t('download') }}</a-button>
      <a-button v-if="imageGenInfo" size="small" @click="copy2clipboardI18n(imageGenInfo)">{{ $t('copyPrompt') }}</a-button>
      <a-button v-if="imageGenInfo" size="small" @click="copyPositivePrompt">{{ $t('copyPositivePrompt') }}</a-button>
      <a-button size="small" @click="editPrompt"><template #icon><EditOutlined /></template>{{ $t('editPrompt') }}</a-button>
      <a-button size="small" @click="act('tiktokView')">{{ $t('tiktokView') }}</a-button>
    </div>
    <dl class="m-info-meta">
      <dt>{{ $t('fileName') }}</dt>
      <dd @click="showFullPath = !showFullPath">{{ showFullPath ? file.fullpath : file.name }}</dd>
      <dt>{{ $t('fileSize') }}</dt>
      <dd>{{ file.size }}</dd>
      <template v-if="resolution">
        <dt>{{ $t('resolution') }}</dt>
        <dd>{{ resolution }}</dd>
      </template>
    </dl>
    <div v-if="failed" class="m-info-error">
      {{ $t('mobileGenInfoLoadFailed') }} <a @click="gi.reload()">{{ $t('mobileRetry') }}</a>
    </div>
    <a-tabs v-model:activeKey="tab" size="small">
      <a-tab-pane key="structedData" :tab="$t('structuredData')">
        <template v-if="geninfoStruct.prompt">
          <h3>Prompt</h3>
          <code class="m-prompt" v-html="spanWrap(geninfoStruct.prompt ?? '', global.showCommaInInfoPanel)" />
        </template>
        <template v-if="geninfoStruct.negativePrompt">
          <h3>Negative Prompt</h3>
          <code class="m-prompt" v-html="spanWrap(geninfoStruct.negativePrompt ?? '', global.showCommaInInfoPanel)" />
        </template>
        <template v-if="Object.keys(geninfoStructNoPrompts).length">
          <h3>Params</h3>
          <table class="m-params">
            <tr v-for="(val, key) in geninfoStructNoPrompts" :key="key">
              <td class="k">{{ key }}</td>
              <td v-if="typeof val === 'object'" @click="copyVal(val)"><code>{{ val }}</code></td>
              <td v-else @click="copyVal(unescapeHtml(String(val)))">{{ unescapeHtml(String(val)) }}</td>
            </tr>
          </table>
        </template>
        <template v-if="extraJsonMetaInfo && Object.keys(extraJsonMetaInfo).length">
          <h3>Extra Meta Info</h3>
          <table class="m-params">
            <tr v-for="(val, key) in extraJsonMetaInfo" :key="key">
              <td class="k">{{ key }}</td>
              <td @click="copyVal(val)"><code class="m-extra">{{ typeof val === 'string' ? val : JSON.stringify(val, null, 2) }}</code></td>
            </tr>
          </table>
        </template>
      </a-tab-pane>
      <a-tab-pane key="sourceText" :tab="$t('sourceText')">
        <code class="m-source">{{ imageGenInfo }}</code>
      </a-tab-pane>
      <a-tab-pane key="exif" tab="EXIF">
        <a-spin :spinning="exifLoading">
          <ExifBrowser v-if="Object.keys(exifData).length" :data="exifData" />
          <a-empty v-else-if="!exifLoading" description="No EXIF data available" />
        </a-spin>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<style scoped lang="scss">
.m-panel-title { font-size: 16px; margin: 0 0 8px; }
.m-info-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.m-info-meta {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 12px;
  margin: 0 0 12px;
  dt { font-weight: 600; }
  dd { margin: 0; word-break: break-all; }
}
.m-info-error { color: #ff4d4f; margin-bottom: 8px; }
h3 { font-size: 14px; margin: 12px 0 4px; }
code.m-prompt, code.m-source {
  display: block;
  padding: 4px;
  background: var(--zp-primary-background);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.78em;
  font-size: 0.9em;
  :deep() {
    .natural-text { margin: 0.5em 0; line-height: 1.6em; }
    .short-tag { white-space: nowrap; }
    span.tag {
      background: var(--zp-secondary-variant-background);
      color: var(--zp-primary);
      padding: 2px 4px;
      border-radius: 6px;
      margin-right: 6px;
      margin-top: 4px;
      line-height: 1.3em;
      display: inline-block;
    }
    .has-parentheses.tag { background: rgba(255, 100, 100, 0.14); }
  }
}
.m-params {
  width: 100%;
  border-collapse: collapse;
  td {
    padding: 4px;
    border-bottom: 1px solid var(--zp-secondary);
    vertical-align: top;
    word-break: break-word;
  }
  td.k { font-weight: 600; text-transform: capitalize; white-space: nowrap; }
  .m-extra {
    display: block;
    max-height: 200px;
    overflow: auto;
    white-space: pre-wrap;
    font-size: 0.85em;
  }
}
</style>
```

- [ ] **Step 5: `MobileTagsPanel.vue`**

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FileNodeInfo } from '@/api/files'
import type { MenuInfo } from 'ant-design-vue/lib/menu/src/interface'
import type { Tag } from '@/api/db'
import { useLocalStorage } from '@vueuse/core'
import { message } from 'ant-design-vue'
// @ts-ignore
import * as Pinyin from 'jian-pinyin'
import { useGlobalStore } from '@/store/useGlobalStore'
import { useTagStore } from '@/store/useTagStore'
import { prefix } from '@/util/const'
import { aiChat } from '@/api'
import { openAddNewTagModal } from '@/components/functionalCallableComp'
import { SortAscendingOutlined, AppstoreOutlined } from '@/icon'
import { groupTagsAlphabetically } from '@/util/mobile/tagAlphabet'
import { buildAiTagMessages, pickTagsFromAiReply } from '@/util/mobile/aiTagSuggest'
import { useImageGenInfo } from '@/util/mobile/useImageGenInfo'
import { t } from '@/i18n'

const props = defineProps<{ file: FileNodeInfo; idx: number }>()
const emit = defineEmits<{ contextMenuClick: [e: MenuInfo, file: FileNodeInfo, idx: number] }>()
const global = useGlobalStore()
const tagStore = useTagStore()

const allTags = computed<Tag[]>(() => global.conf?.all_custom_tags ?? [])
const selected = computed(() => tagStore.tagMap.get(props.file.fullpath) ?? [])
const isSelected = (tag: Tag) => selected.value.some((v) => v.id === tag.id)
const a2z = useLocalStorage(prefix + 'tagA2ZClassify', false) // same key as the desktop pane
const groups = computed(() => groupTagsAlphabetically(allTags.value, (c) => Pinyin.getSpell(c)))
const toggle = (tag: Tag) => emit('contextMenuClick', { key: `toggle-tag-${tag.id}` } as MenuInfo, props.file, props.idx)

const { geninfoStruct } = useImageGenInfo(computed(() => props.file.fullpath))
const analyzing = ref(false)
const suggest = async () => {
  const prompt = geninfoStruct.value.prompt
  if (!prompt) return message.warning(t('aiAnalyzeTagsNoPrompt'))
  if (!allTags.value.length) return message.warning(t('aiAnalyzeTagsNoCustomTags'))
  analyzing.value = true
  try {
    const res = await aiChat({
      messages: buildAiTagMessages(prompt, allTags.value.map((v) => v.name)),
      temperature: 0.3,
      max_tokens: 200
    })
    const reply = res.choices[0].message.content.trim()
    if (!reply) return message.info(t('aiAnalyzeTagsNoMatchedTags'))
    const { matched, toAdd } = pickTagsFromAiReply(reply, allTags.value, new Set(selected.value.map((v) => v.id)))
    if (!toAdd.length) {
      return message.info(matched.length ? t('aiAnalyzeTagsAllTagsAlreadyAdded') : t('aiAnalyzeTagsNoValidTags'))
    }
    toAdd.forEach(toggle)
    message.success(t('aiAnalyzeTagsSuccess', [toAdd.length.toString(), toAdd.map((v) => v.name).join(', ')]))
  } catch (error) {
    console.error('AI tag analysis failed:', error)
    message.error(t('aiAnalyzeTagsFailed'))
  } finally {
    analyzing.value = false
  }
}
</script>

<template>
  <div class="m-tags">
    <h2 class="m-panel-title">{{ $t('mobileTagsTitle') }}</h2>
    <div class="m-tags-toolbar">
      <span class="m-tags-sort" @click="a2z = !a2z">
        <SortAscendingOutlined v-if="!a2z" />
        <AppstoreOutlined v-else />
      </span>
      <span class="m-tag" :style="{ '--tag-color': 'var(--zp-luminous)' }" @click="openAddNewTagModal()">+ {{ $t('add') }}</span>
      <a-button v-if="allTags.length" size="small" :loading="analyzing" @click="suggest">{{ $t('aiAnalyzeTags') }}</a-button>
    </div>
    <template v-if="a2z">
      <div v-for="[char, items] in groups" :key="char" class="m-tags-group">
        <h4>{{ char }}</h4>
        <div>
          <span v-for="tag in items" :key="tag.id" class="m-tag" :class="{ selected: isSelected(tag) }"
            :style="{ '--tag-color': tagStore.getColor(tag) }" @click="toggle(tag)">{{ tag.name }}</span>
        </div>
      </div>
    </template>
    <div v-else>
      <span v-for="tag in allTags" :key="tag.id" class="m-tag" :class="{ selected: isSelected(tag) }"
        :style="{ '--tag-color': tagStore.getColor(tag) }" @click="toggle(tag)">{{ tag.name }}</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.m-panel-title { font-size: 16px; margin: 0 0 8px; }
.m-tags-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}
.m-tags-sort { padding: 4px 8px; font-size: 18px; }
.m-tags-group {
  display: flex;
  margin-top: 4px;
  h4 { width: 28px; flex-shrink: 0; margin: 6px 0 0; }
}
.m-tag {
  display: inline-block;
  margin: 0 6px 6px 0;
  padding: 6px 14px;
  border-radius: 4px;
  font-weight: bold;
  border: 2px solid var(--tag-color);
  color: var(--tag-color);
  background: var(--zp-primary-background);
  user-select: none;
  transition: 0.2s all ease;
  &.selected {
    background: var(--tag-color);
    color: white;
  }
}
</style>
```

- [ ] **Step 6: Type-check**

Run: `yarn type-check`
Expected: no new errors. If `aiChat`'s `messages` type complains, the fix is `buildAiTagMessages` returning `AIChatMessage[]` (already typed). If `tagStore.getColor` rejects `Tag`, check `useTagStore.getColor(tag: Tag)`; it takes `Tag` (line 46).

- [ ] **Step 7: Commit**

```powershell
git add src/components/mobile src/util/mobile/useImageGenInfo.ts
git commit -m "feat(mobile): bottom sheet, media, info and tags panels"
```

---

### Task 7: Mobile image viewer in the folder browser

**Files:**
- Create: `vue/src/components/mobile/MobileImageViewer.vue`
- Create: `vue/src/util/mobile/longPress.ts`
- Create: `vue/src/page/mobile/mobile.scss`
- Modify: `vue/src/App.vue` (import the scss)
- Modify: `vue/src/components/FileItem.vue` (script; `handleFileClick` ≈ line 294; `<a-dropdown :trigger>` ≈ line 358; `<a-image :preview>` ≈ line 410)
- Modify: `vue/src/page/fileTransfer/hooks/useFileItemActions.tsx` (imports, `onFileItemClick` ≈ lines 72-97)
- Modify: `vue/src/page/fileTransfer/hooks/usePreview.ts`
- Modify: `vue/src/page/fileTransfer/stackView.vue`

**Interfaces:**
- Consumes: everything from Tasks 1-6.
- Produces: `<MobileImageViewer :files v-model:index :load-more? @close @context-menu-click>`; `markLongPress()`, `wasLongPressedRecently(windowMs = 600): boolean`.

- [ ] **Step 1: `longPress.ts`**

```ts
let lastLongPressAt = 0
export const markLongPress = () => { lastLongPressAt = Date.now() }
export const wasLongPressedRecently = (windowMs = 600) => Date.now() - lastLongPressAt < windowMs
```

- [ ] **Step 2: `MobileImageViewer.vue`**

```vue
<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useWindowSize } from '@vueuse/core'
import type { FileNodeInfo } from '@/api/files'
import type { MenuInfo } from 'ant-design-vue/lib/menu/src/interface'
import { ArrowLeftOutlined, EllipsisOutlined, ThunderboltOutlined, CheckOutlined } from '@/icon'
import { isImageFile, isVideoFile } from '@/util'
import { useGlobalStore } from '@/store/useGlobalStore'
import { useTagStore } from '@/store/useTagStore'
import { t } from '@/i18n'
import ContextMenu from '@/components/ContextMenu.vue'
import BottomSheet from './BottomSheet.vue'
import ZoomableMedia from './ZoomableMedia.vue'
import MobileInfoPanel from './MobileInfoPanel.vue'
import MobileTagsPanel from './MobileTagsPanel.vue'
import { useBackLayer } from '@/util/mobile/useBackStack'
import { createGestureRecognizer, type PointerSample, type SwipeDirection } from '@/util/mobile/gesture'
import { buildMediaIndex, middleEllipsis, neighborFileIdx, resolveCurrentFileIdx } from '@/util/mobile/mediaIndex'
import { IDENTITY, containedSize, panBy, pinchZoom, toggleDoubleTapZoom, type ZoomState, type Point } from '@/util/mobile/zoomMath'
import { listAssignedShortcutActions, type AssignedShortcutAction } from '@/util/mobile/shortcutActions'

const props = defineProps<{ files: FileNodeInfo[]; index: number; loadMore?: () => unknown }>()
const emit = defineEmits<{
  'update:index': [idx: number]
  close: []
  contextMenuClick: [e: MenuInfo, file: FileNodeInfo, idx: number]
}>()

const global = useGlobalStore()
const tagStore = useTagStore()
const { width: vw, height: vh } = useWindowSize()
const viewport = computed(() => ({ w: vw.value, h: vh.value }))

// ---- media sequence ----
const media = computed(() => buildMediaIndex(props.files, (n) => isImageFile(n) || isVideoFile(n)))
const file = computed(() => props.files[props.index] as FileNodeInfo | undefined)
const position = computed(() => media.value.indexOf(props.index))
const prevIdx = computed(() => neighborFileIdx(media.value, props.index, -1))
const nextIdx = computed(() => neighborFileIdx(media.value, props.index, 1))
const isVideo = computed(() => !!file.value && isVideoFile(file.value.name))

watch(media, (m) => {
  const resolved = resolveCurrentFileIdx(m, props.index)
  if (resolved === null) emit('close')
  else if (resolved !== props.index) emit('update:index', resolved)
}, { immediate: true })

watch(position, (pos) => {
  if (pos >= 0 && pos >= media.value.length - 3) props.loadMore?.()
}, { immediate: true })

// ---- overlay, panels, sheets ----
const controlsVisible = ref(true)
const panel = ref<null | 'info' | 'tags'>(null)
const menuOpen = ref(false)
const quickOpen = ref(false)
useBackLayer(ref(true), () => emit('close'))
useBackLayer(computed(() => panel.value !== null), () => { panel.value = null })

watch(() => file.value?.fullpath, (p) => { if (p) tagStore.fetchImageTags([p]) }, { immediate: true })
const selectedTags = computed(() => (file.value && tagStore.tagMap.get(file.value.fullpath)) || [])

const quickActions = computed(() => listAssignedShortcutActions({
  shortcut: global.shortcut as Record<string, string | undefined>,
  tags: global.conf?.all_custom_tags ?? [],
  quickMovePaths: global.quickMovePaths,
  t: (k, named) => (named ? t(k, named) : t(k))
}))
const isQuickChecked = (a: AssignedShortcutAction) =>
  a.tagId !== undefined && selectedTags.value.some((x) => x.id === a.tagId)

const forward = (e: MenuInfo, f: FileNodeInfo, i: number) => emit('contextMenuClick', e, f, i)
const onMenuClick = (e: MenuInfo, f: FileNodeInfo, i: number) => {
  menuOpen.value = false
  forward(e, f, i)
}
const runQuick = (a: AssignedShortcutAction) => {
  quickOpen.value = false
  if (file.value) forward({ key: a.menuKey } as MenuInfo, file.value, props.index)
}

const filename = computed(() => middleEllipsis(file.value?.name ?? '', Math.max(12, Math.floor((vw.value - 128) / 7))))

// ---- pager ----
const ANIM_MS = 250
const dragY = ref(0)
const animating = ref(false)
let animTimer: ReturnType<typeof setTimeout> | null = null
onBeforeUnmount(() => { if (animTimer) clearTimeout(animTimer) })

const slots = computed(() => ([
  { role: -1, idx: prevIdx.value },
  { role: 0, idx: props.index as number | null },
  { role: 1, idx: nextIdx.value }
] as { role: number; idx: number | null }[])
  .filter((s): s is { role: number; idx: number } => s.idx !== null && !!props.files[s.idx]))
const slotStyle = (role: number) => ({ transform: `translate3d(0, calc(${role * 100}% + ${dragY.value}px), 0)` })

const settle = () => {
  animating.value = true
  dragY.value = 0
  animTimer = setTimeout(() => { animating.value = false }, ANIM_MS)
}
const commit = (dir: 1 | -1) => {
  const target = dir === 1 ? nextIdx.value : prevIdx.value
  if (target === null) {
    if (dir === 1) props.loadMore?.()
    settle()
    return
  }
  animating.value = true
  dragY.value = -dir * vh.value
  animTimer = setTimeout(() => {
    animating.value = false
    emit('update:index', target)
    dragY.value = 0
  }, ANIM_MS)
}

// ---- zoom ----
const zoom = ref<ZoomState>({ ...IDENTITY })
const natural = reactive(new Map<string, { w: number; h: number }>())
const content = computed(() => {
  const n = file.value ? natural.get(file.value.fullpath) : undefined
  return containedSize(n ?? viewport.value, viewport.value)
})
const resolution = computed(() => {
  const n = file.value ? natural.get(file.value.fullpath) : undefined
  return n ? `${n.w} x ${n.h}` : ''
})
watch(() => props.index, () => { zoom.value = { ...IDENTITY } })
const rel = (x: number, y: number): Point => ({ x: x - vw.value / 2, y: y - vh.value / 2 })
let pinchStart: { zoom: ZoomState; c: Point } | null = null

// ---- gestures ----
const recognizer = createGestureRecognizer({
  onDrag: (axis, _dx, dy) => {
    if (axis !== 'y' || animating.value) return
    const resist = (dy > 0 && prevIdx.value === null) || (dy < 0 && nextIdx.value === null)
    dragY.value = resist ? dy * 0.3 : dy
  },
  onDragCancel: (axis) => { if (axis === 'y') settle() },
  onSwipe: (dir: SwipeDirection) => {
    if (animating.value) return
    if (dir === 'up') commit(1)
    else if (dir === 'down') commit(-1)
    else if (dir === 'left') panel.value = 'info'
    else panel.value = 'tags'
  },
  onTap: () => { controlsVisible.value = !controlsVisible.value },
  onDoubleTap: (x, y) => {
    if (!isVideo.value) zoom.value = toggleDoubleTapZoom(zoom.value, rel(x, y), viewport.value, content.value)
  },
  onPinchStart: (x, y) => { pinchStart = isVideo.value ? null : { zoom: { ...zoom.value }, c: rel(x, y) } },
  onPinch: (scale, x, y) => {
    if (pinchStart) zoom.value = pinchZoom(pinchStart.zoom, scale, pinchStart.c, rel(x, y), viewport.value, content.value)
  },
  onPinchEnd: () => {
    pinchStart = null
    if (zoom.value.scale <= 1.01) zoom.value = { ...IDENTITY }
  },
  onPan: (dx, dy) => { zoom.value = panBy(zoom.value, dx, dy, viewport.value, content.value) }
}, { isPanMode: () => zoom.value.scale > 1.01 })

const panelRecognizer = createGestureRecognizer({
  onSwipe: (dir) => {
    if ((panel.value === 'info' && dir === 'right') || (panel.value === 'tags' && dir === 'left')) panel.value = null
  }
})

const sample = (e: PointerEvent): PointerSample => ({ id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp })
const isOnVideoControls = (e: PointerEvent) => {
  const el = e.target as HTMLElement
  return el.tagName === 'VIDEO' && e.clientY > el.getBoundingClientRect().bottom - 56
}
const onStageDown = (e: PointerEvent) => { if (!isOnVideoControls(e)) recognizer.down(sample(e)) }
const onStageMove = (e: PointerEvent) => recognizer.move(sample(e))
const onStageUp = (e: PointerEvent) => recognizer.up(sample(e))
const onStageCancel = (e: PointerEvent) => recognizer.cancel(sample(e))
const onPanelDown = (e: PointerEvent) => panelRecognizer.down(sample(e))
const onPanelMove = (e: PointerEvent) => panelRecognizer.move(sample(e))
const onPanelUp = (e: PointerEvent) => panelRecognizer.up(sample(e))
const onPanelCancel = (e: PointerEvent) => panelRecognizer.cancel(sample(e))
</script>

<template>
  <Teleport to="body">
    <div class="miv" @contextmenu.prevent>
      <div class="miv-stage" @pointerdown="onStageDown" @pointermove="onStageMove" @pointerup="onStageUp"
        @pointercancel="onStageCancel">
        <div v-for="s in slots" :key="files[s.idx].fullpath" class="miv-slot" :class="{ anim: animating }"
          :style="slotStyle(s.role)">
          <ZoomableMedia :file="files[s.idx]" :active="s.role === 0" :zoom="s.role === 0 ? zoom : undefined"
            @natural-size="(w: number, h: number) => natural.set(files[s.idx].fullpath, { w, h })" />
        </div>
      </div>

      <div v-show="controlsVisible" class="miv-overlay">
        <div class="miv-top">
          <button class="miv-btn" aria-label="back" @click="emit('close')"><ArrowLeftOutlined /></button>
          <span class="miv-pos">{{ position + 1 }} / {{ media.length }}</span>
          <button class="miv-btn" aria-label="menu" @click="menuOpen = true"><EllipsisOutlined /></button>
        </div>
        <button v-if="quickActions.length" class="miv-btn miv-quick" aria-label="quick actions" @click="quickOpen = true">
          <ThunderboltOutlined />
        </button>
        <div class="miv-bottom">
          <div class="miv-filename">{{ filename }}</div>
        </div>
      </div>

      <div v-if="panel" class="miv-backdrop" @click="panel = null" />
      <Transition name="miv-right">
        <div v-if="panel === 'info' && file" class="miv-panel right" @pointerdown="onPanelDown"
          @pointermove="onPanelMove" @pointerup="onPanelUp" @pointercancel="onPanelCancel">
          <MobileInfoPanel :file="file" :idx="index" :resolution="resolution" @context-menu-click="forward" />
        </div>
      </Transition>
      <Transition name="miv-left">
        <div v-if="panel === 'tags' && file" class="miv-panel left" @pointerdown="onPanelDown"
          @pointermove="onPanelMove" @pointerup="onPanelUp" @pointercancel="onPanelCancel">
          <MobileTagsPanel :file="file" :idx="index" @context-menu-click="forward" />
        </div>
      </Transition>

      <BottomSheet v-model:open="menuOpen">
        <ContextMenu v-if="file" mode="inline" :file="file" :idx="index" :selected-tag="selectedTags"
          @context-menu-click="onMenuClick" />
      </BottomSheet>
      <BottomSheet v-model:open="quickOpen" :title="t('quickActions')">
        <ul class="m-list">
          <li v-for="a in quickActions" :key="a.action" @click="runQuick(a)">
            <span class="m-list-main">{{ a.label }}</span>
            <CheckOutlined v-if="isQuickChecked(a)" />
            <kbd class="m-kbd">{{ a.keys }}</kbd>
          </li>
        </ul>
      </BottomSheet>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.miv {
  position: fixed;
  inset: 0;
  z-index: 5000;
  background: #000;
  color: #fff;
  overflow: hidden;
}
.miv-stage {
  position: absolute;
  inset: 0;
  touch-action: none;
}
.miv-slot {
  position: absolute;
  inset: 0;
  will-change: transform;
  &.anim { transition: transform 250ms ease-out; }
}
.miv-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.miv-top {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(env(safe-area-inset-top) + 8px) 8px 24px;
  background: linear-gradient(rgba(0, 0, 0, 0.55), transparent);
}
.miv-bottom {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 24px 8px calc(env(safe-area-inset-bottom) + 12px);
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.55));
}
.miv-btn {
  pointer-events: auto;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: none;
  background: rgba(0, 0, 0, 0.35);
  color: #fff;
  font-size: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.miv-pos {
  font-size: 14px;
  text-shadow: 0 1px 2px #000;
}
.miv-quick {
  position: absolute;
  right: 12px;
  bottom: calc(env(safe-area-inset-bottom) + 48px);
  z-index: 1;
}
.miv-filename {
  text-align: center;
  font-size: 13px;
  padding: 0 64px;
  white-space: nowrap;
  overflow: hidden;
  text-shadow: 0 1px 2px #000;
}
.miv-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
}
.miv-panel {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 88vw;
  background: var(--zp-primary-background);
  color: var(--zp-primary);
  overflow-y: auto;
  touch-action: pan-y;
  padding: calc(env(safe-area-inset-top) + 12px) 12px calc(env(safe-area-inset-bottom) + 12px);
  &.right { right: 0; }
  &.left { left: 0; }
}
.miv-right-enter-active, .miv-right-leave-active,
.miv-left-enter-active, .miv-left-leave-active {
  transition: transform 220ms ease-out;
}
.miv-right-enter-from, .miv-right-leave-to { transform: translateX(100%); }
.miv-left-enter-from, .miv-left-leave-to { transform: translateX(-100%); }
</style>
```

- [ ] **Step 3: `mobile.scss` and import**

`vue/src/page/mobile/mobile.scss`:
```scss
body.iib-mobile {
  --iib-m-nav-h: calc(56px + env(safe-area-inset-bottom));
  overscroll-behavior-y: none;

  // hover-only float buttons on file tiles make no sense on touch
  .file-item-trigger .more {
    display: none;
  }
}

// shared list style for bottom sheets
.m-list {
  list-style: none;
  margin: 0;
  padding: 0;
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--zp-border);
    &.on { font-weight: 600; color: var(--zp-luminous); }
    &.danger { color: #ff4d4f; }
  }
  .m-list-main { flex: 1; }
}
.m-kbd {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 4px;
  border: 1px solid var(--zp-border);
  opacity: 0.7;
}
.m-section-title {
  padding: 12px 16px 4px;
  font-size: 12px;
  text-transform: uppercase;
  opacity: 0.6;
}
```
In `vue/src/App.vue` `<script setup>` add: `import '@/page/mobile/mobile.scss'`.

- [ ] **Step 4: `FileItem.vue`**

Script, after the existing imports add:
```ts
import { useMobileLayout } from '@/util/mobile/useMobileLayout'
import { wasLongPressedRecently } from '@/util/mobile/longPress'
const { isMobileLayout } = useMobileLayout()
```
At the very start of `handleFileClick` (before the `magicSwitchTiktokView` check) insert:
```ts
  if (isMobileLayout.value) {
    if (wasLongPressedRecently()) {
      event.stopPropagation()
      event.preventDefault()
      return
    }
    if (props.file.type === 'file' && (isImageFile(props.file.name) || isVideoFile(props.file.name))) {
      // mobile: no ant preview / inline video; the page opens MobileImageViewer
      event.stopPropagation()
      event.preventDefault()
      emit('fileItemClick', event, props.file, props.idx)
      return
    }
  }
```
Template: change the outer dropdown trigger
```html
<a-dropdown :trigger="isMobileLayout ? [] : ['contextmenu']" ...
```
and the `<a-image>` preview binding to:
```html
<a-image :src="lazyImageSrc" :fallback="fallbackImage" :alt="file.name" decoding="async" :preview="isMobileLayout ? false : {
    src: fullScreenPreviewImageUrl,
    onVisibleChange: (v: boolean, lv: boolean) => emit('previewVisibleChange', v, lv)
  }" />
```

- [ ] **Step 5: `useFileItemActions.tsx#onFileItemClick`**

Add `isVideoFile` to the existing `from '@/util'` import block, and add:
```ts
import { useMobileLayout } from '@/util/mobile/useMobileLayout'
```
Inside `useFileItemActions`, after the `useHookShareState().toRefs()` destructure, add `const { isMobileLayout } = useMobileLayout()`. Replace the final `else { await openNext(file) }` branch of `onFileItemClick` with:
```ts
    } else if (isMobileLayout.value && file.type === 'file' && (isImageFile(file.name) || isVideoFile(file.name))) {
      previewing.value = true
    } else {
      await openNext(file)
    }
```

- [ ] **Step 6: `usePreview.ts` (scroll the grid back on close)**

Add imports:
```ts
import { watch } from 'vue'
import { useMobileLayout } from '@/util/mobile/useMobileLayout'
```
After the `scrollToIndex` function definition add:
```ts
  const { isMobileLayout } = useMobileLayout()
  watch(previewing, (v, lv) => {
    if (isMobileLayout.value && lv && !v) scrollToIndex(previewIdx.value)
  })
```

- [ ] **Step 7: `stackView.vue`**

Script imports:
```ts
import MobileImageViewer from '@/components/mobile/MobileImageViewer.vue'
import { useMobileLayout } from '@/util/mobile/useMobileLayout'
```
After `const tiktokStore = useTiktokStore()` add `const { isMobileLayout } = useMobileLayout()`.

Template changes:
- `<div v-if="previewing" class="preview-switch">` → `<div v-if="previewing && !isMobileLayout" class="preview-switch">`
- `<fullScreenContextMenu v-if="previewing" ...` → `<fullScreenContextMenu v-if="previewing && !isMobileLayout" ...`
- directly after the `<fullScreenContextMenu ... />` element add:
```html
    <MobileImageViewer v-if="previewing && isMobileLayout && sortedFiles[previewIdx]" :files="sortedFiles"
      v-model:index="previewIdx" :load-more="loadNextDir" @close="previewing = false"
      @context-menu-click="onContextMenuClick" />
```
(`loadNextDir` already no-ops unless the pane is in walk mode and can load more.)

- [ ] **Step 8: Type-check and tests**

Run: `yarn type-check` → no new errors. Run: `yarn test` → all pass.

- [ ] **Step 9: Manual check in the browser pane**

Start the backend on the dev proxy port (separate terminal, from the extension root):
```powershell
cd D:\stable-diffusion\v1.10.1\extensions\sd-webui-infinite-image-browsing
D:\stable-diffusion\envs\v1101\python.exe app.py --port=7866 --sd_webui_config="D:\stable-diffusion\v1.10.1\config.json"
```
Start the dev server (another terminal, in `vue/`): `yarn dev`, then open `http://localhost:3002`. In Global Settings set Mobile layout = Always mobile (the desktop shell is still shown; the shell comes in Task 10). Resize the browser pane to 390×844. Open a folder with images and check:
- Tapping an image opens the black full-screen viewer showing `n / total` and the filename.
- Mouse-dragging up or down past 60 px changes image; a short drag snaps back; at the first or last image the drag resists.
- Dragging left opens Info (gen-info tabs load); dragging right inside the panel closes it. Dragging right on the image opens Tags; tapping a tag toggles it, and the grid tile shows it after closing.
- Clicking the image toggles the overlay. Double-clicking zooms 2.5×, dragging pans without changing image, and double-clicking again resets.
- ⋮ opens the context menu as a sheet with inline submenus. "Copy file path" works and closes the sheet.
- ⚡ appears only after assigning a shortcut in Settings (e.g. Delete = `KeyD`); its sheet lists exactly the assigned actions; tapping Delete deletes and the viewer shows the next image.
- The browser back button closes the sheet → panel → viewer, in that order.
- Set Mobile layout = Always desktop: the old a-image preview and right pane work exactly as before.

- [ ] **Step 10: Commit**

```powershell
git add src/components/mobile/MobileImageViewer.vue src/util/mobile/longPress.ts src/page/mobile/mobile.scss src/App.vue src/components/FileItem.vue src/page/fileTransfer/hooks/useFileItemActions.tsx src/page/fileTransfer/hooks/usePreview.ts src/page/fileTransfer/stackView.vue
git commit -m "feat(mobile): full-screen gesture viewer in folder browser"
```

---

### Task 8: Viewer in search results and random image pages

**Files:**
- Modify: `vue/src/page/TagSearch/MatchedImageGrid.vue` (script; template lines ≈ 184 and 195-200)
- Modify: `vue/src/page/TagSearch/SubstrSearch.vue` (script; template lines ≈ 406 and 411-412)
- Modify: `vue/src/page/TopicSearch/MatchedImageGrid.vue` (script; template lines ≈ 193 and 199-204)
- Modify: `vue/src/page/randomImage/randomImage.vue` (script; template lines ≈ 151 and 155-156)

**Interfaces:**
- Consumes: `MobileImageViewer` (Task 7), `useMobileLayout` (Task 1). These pages all expose `images`, `previewIdx`, `previewing` and `onContextMenuClickU` in setup scope. The three search pages also expose `iter` with `next()`.

- [ ] **Step 1: Apply the same edit to each of the four files**

Script, in each file add:
```ts
import MobileImageViewer from '@/components/mobile/MobileImageViewer.vue'
import { useMobileLayout } from '@/util/mobile/useMobileLayout'
const { isMobileLayout } = useMobileLayout()
```
Template, in each file:
- `<div v-if="previewing" class="preview-switch">` → `<div v-if="previewing && !isMobileLayout" class="preview-switch">`
- add `&& !isMobileLayout` to the existing `<fullScreenContextMenu v-if="previewing && images && images[previewIdx]"` condition, i.e. `v-if="previewing && images && images[previewIdx] && !isMobileLayout"`
- directly after the `<fullScreenContextMenu ... />` element add, for the three search pages:
```html
    <MobileImageViewer v-if="previewing && isMobileLayout && images && images[previewIdx]" :files="images"
      v-model:index="previewIdx" :load-more="() => iter.next()" @close="previewing = false"
      @context-menu-click="onContextMenuClickU" />
```
and for `randomImage.vue` (no paging source):
```html
    <MobileImageViewer v-if="previewing && isMobileLayout && images && images[previewIdx]" :files="images"
      v-model:index="previewIdx" @close="previewing = false" @context-menu-click="onContextMenuClickU" />
```

- [ ] **Step 2: Type-check**

Run: `yarn type-check` → no new errors. If `images` is typed as a `ComputedRef<FileNodeInfo[] | undefined>` in one page, the `images &&` guard in `v-if` already narrows it; pass `:files="images"` as-is.

- [ ] **Step 3: Manual check (Always mobile, 390×844)**

- Fuzzy search with a common word, then tap a result: the viewer opens; swiping up past the loaded results fetches more (the counter total grows).
- Tag search results: same as above.
- Random image: tapping opens the viewer.

- [ ] **Step 4: Commit**

```powershell
git add src/page/TagSearch/MatchedImageGrid.vue src/page/TagSearch/SubstrSearch.vue src/page/TopicSearch/MatchedImageGrid.vue src/page/randomImage/randomImage.vue
git commit -m "feat(mobile): viewer in search results and random image"
```

---

### Task 9: Long-press selection and the selection bar

**Files:**
- Create: `vue/src/components/mobile/MobileSelectionBar.vue`
- Modify: `vue/src/page/fileTransfer/hooks/index.tsx` (`useMobileOptimization`, ≈ lines 214-233)
- Modify: `vue/src/page/fileTransfer/hooks/useFileItemActions.tsx` (`onFileItemClick`)
- Modify: `vue/src/util/mobile/useMobileLayout.ts`
- Modify: `vue/src/page/mobile/mobile.scss`
- Modify: `vue/src/page/fileTransfer/stackView.vue`, `vue/src/page/TagSearch/MatchedImageGrid.vue`, `vue/src/page/TagSearch/SubstrSearch.vue`, `vue/src/page/TopicSearch/MatchedImageGrid.vue`

**Interfaces:**
- Consumes: `markLongPress` (Task 7), `BottomSheet`, `useBackLayer`.
- Produces: `<MobileSelectionBar :count :file? :idx? @select-all @clear @context-menu-click>`.

- [ ] **Step 1: `MobileSelectionBar.vue`**

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FileNodeInfo } from '@/api/files'
import type { MenuInfo } from 'ant-design-vue/lib/menu/src/interface'
import { CloseOutlined, EllipsisOutlined } from '@/icon'
import ContextMenu from '@/components/ContextMenu.vue'
import BottomSheet from './BottomSheet.vue'
import { useTagStore } from '@/store/useTagStore'
import { useBackLayer } from '@/util/mobile/useBackStack'
import { t } from '@/i18n'

const props = defineProps<{ count: number; file?: FileNodeInfo; idx?: number }>()
const emit = defineEmits<{
  selectAll: []
  clear: []
  contextMenuClick: [e: MenuInfo, file: FileNodeInfo, idx: number]
}>()
const tagStore = useTagStore()
const menuOpen = ref(false)
useBackLayer(computed(() => props.count > 0), () => emit('clear'))
const label = computed(() => t('mobileSelectedCount', { count: props.count }))
const selectedTag = computed(() => (props.file ? tagStore.tagMap.get(props.file.fullpath) ?? [] : []))
const onMenu = (e: MenuInfo, f: FileNodeInfo, i: number) => {
  menuOpen.value = false
  emit('contextMenuClick', e, f, i)
}
</script>

<template>
  <Teleport to="body">
    <div v-if="count > 0" class="msb">
      <button class="msb-btn" aria-label="clear" @click="emit('clear')"><CloseOutlined /></button>
      <span class="msb-count">{{ label }}</span>
      <button class="msb-text" @click="emit('selectAll')">{{ $t('selectAll') }}</button>
      <button class="msb-btn" aria-label="actions" :disabled="!file" @click="menuOpen = true"><EllipsisOutlined /></button>
    </div>
  </Teleport>
  <BottomSheet v-model:open="menuOpen">
    <ContextMenu v-if="file && idx !== undefined" mode="inline" :file="file" :idx="idx" :selected-tag="selectedTag"
      :is-selected-mutil-files="count > 1" @context-menu-click="onMenu" />
  </BottomSheet>
</template>

<style scoped lang="scss">
.msb {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 48px;
  z-index: 4000;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 8px;
  padding-top: env(safe-area-inset-top);
  background: var(--zp-luminous);
  color: #fff;
}
.msb-count { flex: 1; font-weight: 600; }
.msb-btn, .msb-text {
  border: none;
  background: transparent;
  color: inherit;
  font-size: 18px;
  min-width: 44px;
  height: 44px;
}
.msb-text { font-size: 14px; }
</style>
```

- [ ] **Step 2: Long-press toggles selection (`hooks/index.tsx`)**

Add imports at the top of `vue/src/page/fileTransfer/hooks/index.tsx`:
```ts
import { useMobileLayout } from '@/util/mobile/useMobileLayout'
import { markLongPress } from '@/util/mobile/longPress'
```
Replace `useMobileOptimization` with:
```ts
export const useMobileOptimization = () => {
  const { stackViewEl, multiSelectedIdxs } = useHookShareState().toRefs()
  const { isMobileLayout } = useMobileLayout()
  const showMenuIdx = ref(-1)
  onLongPress(stackViewEl, (e) => {
    let fileEl = e.target as HTMLDivElement
    while (fileEl.parentElement) {
      fileEl = fileEl.parentElement as any
      if (fileEl.tagName.toLowerCase() === 'li' && fileEl.classList.contains('file-item-trigger')) {
        const idx = fileEl.dataset?.idx
        if (idx && Number.isSafeInteger(+idx)) {
          if (isMobileLayout.value) {
            markLongPress()
            const pos = multiSelectedIdxs.value.indexOf(+idx)
            if (pos === -1) multiSelectedIdxs.value.push(+idx)
            else multiSelectedIdxs.value.splice(pos, 1)
          } else {
            showMenuIdx.value = +idx
          }
        }
        return
      }
    }
  })
  return {
    showMenuIdx
  }
}
```

- [ ] **Step 3: Tap toggles selection while one exists (`onFileItemClick`)**

In `useFileItemActions.tsx#onFileItemClick`, insert before the Task 7 mobile media branch (`} else if (isMobileLayout.value && file.type === 'file' ...`):
```ts
    } else if (isMobileLayout.value && multiSelectedIdxs.value.length) {
      if (idxInSelected !== -1) multiSelectedIdxs.value.splice(idxInSelected, 1)
      else multiSelectedIdxs.value.push(idx)
```

- [ ] **Step 4: Block the native long-press menu**

In `useMobileLayout.ts`, add `useEventListener` to the `@vueuse/core` import. Inside the `scope.run` callback, after the `watch(...)` line, add:
```ts
      useEventListener(document, 'contextmenu', (e: Event) => {
        if (isMobileLayout.value && (e.target as HTMLElement | null)?.closest?.('.file-item-trigger')) e.preventDefault()
      })
```
In `mobile.scss`, inside `body.iib-mobile { ... }` add:
```scss
  .file-item-trigger {
    -webkit-touch-callout: none;
    user-select: none;
  }
```

- [ ] **Step 5: Render the bar in the four grid pages**

`stackView.vue`: import `MobileSelectionBar from '@/components/mobile/MobileSelectionBar.vue'`. Change `<MultiSelectKeep :show="global.keepMultiSelect || !!multiSelectedIdxs.length"` to `<MultiSelectKeep :show="!isMobileLayout && (global.keepMultiSelect || !!multiSelectedIdxs.length)"`. Directly after the `MultiSelectKeep` element add:
```html
    <MobileSelectionBar v-if="isMobileLayout" :count="multiSelectedIdxs.length"
      :file="sortedFiles[multiSelectedIdxs[0]]" :idx="multiSelectedIdxs[0]" @select-all="onSelectAll"
      @clear="onClearAllSelected" @context-menu-click="onContextMenuClick" />
```
`TagSearch/MatchedImageGrid.vue`, `TagSearch/SubstrSearch.vue`, `TopicSearch/MatchedImageGrid.vue`: import `MobileSelectionBar` the same way, change `:show="!!multiSelectedIdxs.length || g.keepMultiSelect"` to `:show="!isMobileLayout && (!!multiSelectedIdxs.length || g.keepMultiSelect)"`, and after the `MultiSelectKeep` element add:
```html
    <MobileSelectionBar v-if="isMobileLayout" :count="multiSelectedIdxs.length"
      :file="images?.[multiSelectedIdxs[0]]" :idx="multiSelectedIdxs[0]" @select-all="onSelectAll"
      @clear="onClearAllSelected" @context-menu-click="onContextMenuClickU" />
```

- [ ] **Step 6: Type-check and tests**

Run: `yarn type-check`, `yarn test` → clean.

- [ ] **Step 7: Manual check (Always mobile, browser pane mobile preset)**

- Long-pressing a tile selects it (no context menu, no image-save menu); the bar shows "1 selected".
- Tapping other tiles adds or removes them; tapping a tile does not open the viewer while a selection exists.
- ⋮ → "Move to" a quick-move folder moves all selected files.
- Back (browser back) clears the selection.
- Always desktop: long-press and right-click behave as before.

- [ ] **Step 8: Commit**

```powershell
git add src/components/mobile/MobileSelectionBar.vue src/page/fileTransfer/hooks/index.tsx src/page/fileTransfer/hooks/useFileItemActions.tsx src/util/mobile/useMobileLayout.ts src/page/mobile/mobile.scss src/page/fileTransfer/stackView.vue src/page/TagSearch/MatchedImageGrid.vue src/page/TagSearch/SubstrSearch.vue src/page/TopicSearch/MatchedImageGrid.vue
git commit -m "feat(mobile): long-press selection with selection bar"
```

---

### Task 10: Mobile shell (single pane, bottom nav, tabs, back fallback)

**Files:**
- Create: `vue/src/util/mobile/panes.ts`
- Test: `vue/src/util/mobile/__tests__/panes.test.ts`
- Create: `vue/src/util/mobile/activePane.ts`, `vue/src/util/mobile/paneBack.ts`
- Create: `vue/src/page/SplitViewTab/paneComponents.ts`
- Modify: `vue/src/page/SplitViewTab/SplitViewTab.vue` (replace the `compMap` const, lines ≈ 17-34)
- Create: `vue/src/page/mobile/MobileShell.vue`, `MobileBottomNav.vue`, `MobileTabsSheet.vue`
- Modify: `vue/src/App.vue` (template)
- Modify: `vue/src/page/fileTransfer/stackView.vue` (props, go-up handler)

**Interfaces:**
- Produces:
```ts
interface PaneRef<P> { tabIdx: number; paneIdx: number; pane: P }
flattenPanes<P extends { key: string }>(tabs: { panes: P[] }[]): PaneRef<P>[]
pickActivePaneKey(keys: string[], prevKeys: string[], current: string, preferredKey?: string): string
removePane<P extends { key: string }>(tabList: { panes: P[]; key: string; id: string }[], tabIdx: number, key: string, createEmpty: () => P, newId: () => string): void
paneTitle(pane: { name: unknown; nameFallbackStr?: string }): string
mobileActivePaneKey: Ref<string>
registerPaneBackHandler(paneKey: string, fn: () => boolean): () => void
runPaneBackHandler(paneKey: string): boolean
paneComponents: Record<TabPane['type'], Component>
```

- [ ] **Step 1: Write the failing test**

`vue/src/util/mobile/__tests__/panes.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { flattenPanes, paneTitle, pickActivePaneKey, removePane } from '../panes'

describe('flattenPanes', () => {
  it('lists panes across tabs with their indices', () => {
    const res = flattenPanes([{ panes: [{ key: 'a' }, { key: 'b' }] }, { panes: [{ key: 'c' }] }])
    expect(res).toEqual([
      { tabIdx: 0, paneIdx: 0, pane: { key: 'a' } },
      { tabIdx: 0, paneIdx: 1, pane: { key: 'b' } },
      { tabIdx: 1, paneIdx: 0, pane: { key: 'c' } }
    ])
  })
})

describe('pickActivePaneKey', () => {
  it('initial load uses the preferred key, else the first', () => {
    expect(pickActivePaneKey(['a', 'b'], [], '', 'b')).toBe('b')
    expect(pickActivePaneKey(['a', 'b'], [], '')).toBe('a')
  })
  it('a newly added pane becomes active', () => {
    expect(pickActivePaneKey(['a', 'b', 'c'], ['a', 'b'], 'a')).toBe('c')
  })
  it('keeps the current pane when nothing was added', () => {
    expect(pickActivePaneKey(['a', 'b'], ['a', 'b'], 'b')).toBe('b')
  })
  it('when the current pane is removed, picks the one that took its place', () => {
    expect(pickActivePaneKey(['a', 'c'], ['a', 'b', 'c'], 'b')).toBe('c')
    expect(pickActivePaneKey(['a'], ['a', 'b'], 'b')).toBe('a')
  })
  it('a full replacement (workspace restore) uses the preferred key', () => {
    expect(pickActivePaneKey(['x', 'y'], ['a'], 'a', 'y')).toBe('y')
  })
  it('returns empty when there are no panes', () => {
    expect(pickActivePaneKey([], ['a'], 'a')).toBe('')
  })
})

describe('removePane', () => {
  it('removes a pane and moves the tab key to its left neighbour', () => {
    const tabs = [{ panes: [{ key: 'a' }, { key: 'b' }], key: 'b', id: 't1' }]
    removePane(tabs, 0, 'b', () => ({ key: 'e' }), () => 'n')
    expect(tabs).toEqual([{ panes: [{ key: 'a' }], key: 'a', id: 't1' }])
  })
  it('removing the last pane leaves a fresh empty tab', () => {
    const tabs = [{ panes: [{ key: 'a' }], key: 'a', id: 't1' }]
    removePane(tabs, 0, 'a', () => ({ key: 'e' }), () => 'n')
    expect(tabs).toEqual([{ panes: [{ key: 'e' }], key: 'e', id: 'n' }])
  })
})

describe('paneTitle', () => {
  it('uses a string name, else the fallback', () => {
    expect(paneTitle({ name: 'Local' })).toBe('Local')
    expect(paneTitle({ name: {}, nameFallbackStr: 'F' })).toBe('F')
    expect(paneTitle({ name: {} })).toBe('')
  })
})
```

- [ ] **Step 2: Run, expect failure**

Run: `yarn test src/util/mobile/__tests__/panes.test.ts` → FAIL (module missing).

- [ ] **Step 3: Implement `panes.ts`, `activePane.ts`, `paneBack.ts`**

`vue/src/util/mobile/panes.ts`:
```ts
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
```
`vue/src/util/mobile/activePane.ts`:
```ts
import { ref } from 'vue'
export const mobileActivePaneKey = ref('')
```
`vue/src/util/mobile/paneBack.ts`:
```ts
const handlers = new Map<string, () => boolean>()

export const registerPaneBackHandler = (paneKey: string, fn: () => boolean) => {
  handlers.set(paneKey, fn)
  return () => {
    if (handlers.get(paneKey) === fn) handlers.delete(paneKey)
  }
}

export const runPaneBackHandler = (paneKey: string): boolean => handlers.get(paneKey)?.() ?? false
```

- [ ] **Step 4: Run, expect pass**

Run: `yarn test src/util/mobile/__tests__/panes.test.ts` → PASS (11 tests).

- [ ] **Step 5: Extract `paneComponents.ts`**

Create `vue/src/page/SplitViewTab/paneComponents.ts` by moving the `compMap` object from `SplitViewTab.vue`:
```ts
import { defineAsyncComponent } from 'vue'
import type { TabPane } from '@/store/useGlobalStore'

export const paneComponents: Record<TabPane['type'], ReturnType<typeof defineAsyncComponent>> = {
  local: defineAsyncComponent(() => import('@/page/fileTransfer/stackView.vue')),
  empty: defineAsyncComponent(() => import('./emptyStartup.vue')),
  'global-setting': defineAsyncComponent(() => import('@/page/globalSetting/globalSetting.vue')),
  'tag-search-matched-image-grid': defineAsyncComponent(() => import('@/page/TagSearch/MatchedImageGrid.vue')),
  'topic-search-matched-image-grid': defineAsyncComponent(() => import('@/page/TopicSearch/MatchedImageGrid.vue')),
  'tag-search': defineAsyncComponent(() => import('@/page/TagSearch/TagSearch.vue')),
  'fuzzy-search': defineAsyncComponent(() => import('@/page/TagSearch/SubstrSearch.vue')),
  'topic-search': defineAsyncComponent(() => import('@/page/TopicSearch/TopicSearch.vue')),
  'img-sli': defineAsyncComponent(() => import('@/page/ImgSli/ImgSliPagePane.vue')),
  'batch-download': defineAsyncComponent(() => import('@/page/batchDownload/batchDownload.vue')),
  'grid-view': defineAsyncComponent(() => import('@/page/gridView/gridView.vue')),
  'workspace-snapshot': defineAsyncComponent(() => import('@/page/WorkspeaceSnapshot/index.vue')),
  'random-image': defineAsyncComponent(() => import('@/page/randomImage/randomImage.vue')),
  'trend': defineAsyncComponent(() => import('@/page/Trend/TrendPanel.vue')),
}
```
In `SplitViewTab.vue`, delete the `const compMap: Record<...> = { ... }` block and add:
```ts
import { paneComponents as compMap } from './paneComponents'
```
(If `defineAsyncComponent` is now unused in `SplitViewTab.vue`, remove it from its `vue` import.)

- [ ] **Step 6: `MobileBottomNav.vue`**

```vue
<script setup lang="ts">
import { HomeOutlined, AppstoreOutlined, SearchOutlined, SettingOutlined } from '@/icon'

defineProps<{ tabCount: number; activeType?: string }>()
const emit = defineEmits<{ home: []; tabs: []; search: []; settings: [] }>()
const searchTypes = ['tag-search', 'fuzzy-search', 'topic-search']
</script>

<template>
  <nav class="m-nav">
    <button :class="{ on: activeType === 'empty' }" @click="emit('home')">
      <HomeOutlined /><span>{{ $t('mobileHome') }}</span>
    </button>
    <button @click="emit('tabs')">
      <span class="m-nav-badge">{{ tabCount }}</span><AppstoreOutlined /><span>{{ $t('mobileTabs') }}</span>
    </button>
    <button :class="{ on: searchTypes.includes(activeType ?? '') }" @click="emit('search')">
      <SearchOutlined /><span>{{ $t('search') }}</span>
    </button>
    <button :class="{ on: activeType === 'global-setting' }" @click="emit('settings')">
      <SettingOutlined /><span>{{ $t('globalSettings') }}</span>
    </button>
  </nav>
</template>

<style scoped lang="scss">
.m-nav {
  height: var(--iib-m-nav-h);
  padding-bottom: env(safe-area-inset-bottom);
  flex-shrink: 0;
  display: flex;
  background: var(--zp-primary-background);
  border-top: 1px solid var(--zp-border);
  button {
    position: relative;
    flex: 1;
    border: none;
    background: transparent;
    color: var(--zp-primary);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-size: 20px;
    span:last-child { font-size: 11px; }
    &.on { color: var(--zp-luminous); }
  }
}
.m-nav-badge {
  position: absolute;
  top: 4px;
  left: calc(50% + 8px);
  font-size: 10px !important;
  min-width: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: var(--zp-luminous);
  color: #fff;
}
</style>
```

- [ ] **Step 7: `MobileTabsSheet.vue`**

```vue
<script setup lang="ts">
import type { TabPane } from '@/store/useGlobalStore'
import { CloseOutlined, PlusOutlined, FolderOutlined, AppstoreOutlined } from '@/icon'
import BottomSheet from '@/components/mobile/BottomSheet.vue'
import { paneTitle, type PaneRef } from '@/util/mobile/panes'
import { t } from '@/i18n'

defineProps<{ open: boolean; panes: PaneRef<TabPane>[]; activeKey?: string }>()
const emit = defineEmits<{
  'update:open': [v: boolean]
  activate: [key: string]
  close: [tabIdx: number, key: string]
  newTab: []
}>()
const pick = (key: string) => {
  emit('activate', key)
  emit('update:open', false)
}
const newTab = () => {
  emit('newTab')
  emit('update:open', false)
}
</script>

<template>
  <BottomSheet :open="open" :title="t('mobileTabs')" @update:open="(v: boolean) => emit('update:open', v)">
    <ul class="m-list">
      <li v-for="p in panes" :key="p.pane.key" :class="{ on: p.pane.key === activeKey }" @click="pick(p.pane.key)">
        <FolderOutlined v-if="p.pane.type === 'local'" />
        <AppstoreOutlined v-else />
        <div class="m-list-main m-tabs-text">
          <div>{{ paneTitle(p.pane) }}</div>
          <div v-if="p.pane.type === 'local' && p.pane.path" class="m-tabs-sub">{{ p.pane.path }}</div>
        </div>
        <button class="m-tabs-close" aria-label="close" @click.stop="emit('close', p.tabIdx, p.pane.key)">
          <CloseOutlined />
        </button>
      </li>
      <li @click="newTab"><PlusOutlined /><span class="m-list-main">{{ t('mobileNewTab') }}</span></li>
    </ul>
  </BottomSheet>
</template>

<style scoped lang="scss">
.m-tabs-text { min-width: 0; }
.m-tabs-sub {
  font-size: 12px;
  opacity: 0.6;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.m-tabs-close {
  border: none;
  background: transparent;
  color: inherit;
  width: 40px;
  height: 40px;
}
</style>
```

- [ ] **Step 8: `MobileShell.vue`**

```vue
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useEventListener } from '@vueuse/core'
import { uniqueId } from 'lodash-es'
import { useGlobalStore, type TabPane } from '@/store/useGlobalStore'
import { paneComponents } from '@/page/SplitViewTab/paneComponents'
import ImgSliDrawer from '@/page/ImgSli/ImgSliDrawer.vue'
import BottomSheet from '@/components/mobile/BottomSheet.vue'
import MobileBottomNav from './MobileBottomNav.vue'
import MobileTabsSheet from './MobileTabsSheet.vue'
import { flattenPanes, paneTitle, pickActivePaneKey, removePane } from '@/util/mobile/panes'
import { mobileActivePaneKey } from '@/util/mobile/activePane'
import { getBackStack } from '@/util/mobile/useBackStack'
import { runPaneBackHandler } from '@/util/mobile/paneBack'
import { useGlobalEventListen } from '@/util'
import { t } from '@/i18n'

type SimplePaneType = 'empty' | 'global-setting' | 'tag-search' | 'fuzzy-search' | 'topic-search'

const global = useGlobalStore()
const panes = computed(() => flattenPanes(global.tabList))
const keys = computed(() => panes.value.map((p) => p.pane.key))
watch(keys, (next, prev) => {
  mobileActivePaneKey.value = pickActivePaneKey(next, prev ?? [], mobileActivePaneKey.value, global.tabList[0]?.key)
}, { immediate: true })
const active = computed(() => panes.value.find((p) => p.pane.key === mobileActivePaneKey.value) ?? panes.value[0])

const activate = (key: string) => {
  const p = panes.value.find((v) => v.pane.key === key)
  if (!p) return
  mobileActivePaneKey.value = key
  global.tabList[p.tabIdx].key = key
}
const pushPane = (type: SimplePaneType, name: string) => {
  const pane = { type, name, key: Date.now() + uniqueId() } as TabPane
  if (!global.tabList.length) {
    global.tabList.push({ panes: [pane], key: pane.key, id: uniqueId() })
    return
  }
  const tab = global.tabList[0]
  tab.panes.push(pane)
  tab.key = pane.key
}
const openOrFocus = (type: SimplePaneType, name: string) => {
  const existing = panes.value.find((p) => p.pane.type === type)
  if (existing) activate(existing.pane.key)
  else pushPane(type, name)
}
const closePane = (tabIdx: number, key: string) =>
  removePane(global.tabList, tabIdx, key, () => global.createEmptyPane(), () => uniqueId())
useGlobalEventListen('closeTabPane', (tabIdx: number, key: string) => closePane(tabIdx, key))

const tabsOpen = ref(false)
const searchOpen = ref(false)
const searchNames = computed(() => ({
  'tag-search': t('imgSearch'),
  'fuzzy-search': t('fuzzy-search'),
  'topic-search': t('topicSearchExperimental')
}))
const openSearch = (type: 'tag-search' | 'fuzzy-search' | 'topic-search') => {
  searchOpen.value = false
  openOrFocus(type, searchNames.value[type])
}

const backStack = getBackStack()
onMounted(() => backStack.setFallback(() => runPaneBackHandler(mobileActivePaneKey.value)))
onBeforeUnmount(() => backStack.setFallback(null))
useEventListener(document, 'pointerdown', () => backStack.arm(), { capture: true })

const mainStyle = computed(() => ({
  '--pane-max-height': active.value?.pane.type === 'local'
    ? 'calc(100dvh - var(--iib-m-nav-h))'
    : 'calc(100dvh - var(--iib-m-nav-h) - 44px)'
}))
</script>

<template>
  <div class="m-shell">
    <header v-if="active && active.pane.type !== 'local'" class="m-title">{{ paneTitle(active.pane) }}</header>
    <main class="m-main" :style="mainStyle">
      <KeepAlive :max="8">
        <component v-if="active" :is="paneComponents[active.pane.type]" :key="active.pane.key"
          :tabIdx="active.tabIdx" :paneKey="active.pane.key" :paneIdx="active.paneIdx" v-bind="active.pane" />
      </KeepAlive>
    </main>
    <MobileBottomNav :tab-count="panes.length" :active-type="active?.pane.type"
      @home="openOrFocus('empty', t('emptyStartPage'))" @tabs="tabsOpen = true" @search="searchOpen = true"
      @settings="openOrFocus('global-setting', t('globalSettings'))" />
    <MobileTabsSheet v-model:open="tabsOpen" :panes="panes" :active-key="active?.pane.key" @activate="activate"
      @close="closePane" @new-tab="pushPane('empty', t('emptyStartPage'))" />
    <BottomSheet v-model:open="searchOpen" :title="t('search')">
      <ul class="m-list">
        <li @click="openSearch('tag-search')">{{ searchNames['tag-search'] }}</li>
        <li @click="openSearch('fuzzy-search')">{{ searchNames['fuzzy-search'] }}</li>
        <li @click="openSearch('topic-search')">{{ searchNames['topic-search'] }}</li>
      </ul>
    </BottomSheet>
    <ImgSliDrawer />
  </div>
</template>

<style scoped lang="scss">
.m-shell {
  height: 100dvh;
  display: flex;
  flex-direction: column;
  background: var(--zp-secondary-background);
}
.m-title {
  height: 44px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 16px;
  font-weight: 600;
  background: var(--zp-primary-background);
  border-bottom: 1px solid var(--zp-border);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.m-main {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  position: relative;
}
</style>
```

- [ ] **Step 9: Switch in `App.vue`**

Import `MobileShell from '@/page/mobile/MobileShell.vue'` and change the skeleton content:
```html
  <a-skeleton :loading="!queue.isIdle">
    <MobileShell v-if="isMobileLayout" />
    <SplitViewTab v-else />
  </a-skeleton>
```
(Remove the `void isMobileLayout` line from Task 1 if you added it.)

- [ ] **Step 10: `stackView.vue` go-up handler**

Add `paneKey?: string` to `defineProps`. Add imports:
```ts
import { computed, onBeforeUnmount } from 'vue'   // merge into the existing 'vue' import
import { registerPaneBackHandler } from '@/util/mobile/paneBack'
```
After the `useLocation()` destructure add:
```ts
const canGoUp = computed(() => {
  if (props.mode === 'walk') return false
  if (props.mode === 'scanned-fixed') return !!props.path && normalize(currLocation.value) !== normalize(props.path)
  return stack.value.length > 1
})
const goUp = () => {
  if (!canGoUp.value) return false
  if (props.mode === 'scanned-fixed') backToLastUseTo()
  else back(stack.value.length - 2)
  return true
}
onBeforeUnmount(registerPaneBackHandler(props.paneKey ?? '', goUp))
```
In the `<style>` block add (the mobile container gets its class in Task 11, so this rule is inert until then):
```scss
.container.mobile .view {
  height: calc(var(--pane-max-height) - 48px);
  padding: 4px;

  .file-list {
    padding: 4px;
  }
}
```

- [ ] **Step 11: Type-check and tests**

Run: `yarn type-check`, `yarn test` → clean.

- [ ] **Step 12: Manual check (Always mobile, mobile preset)**

- The app opens on the start page with the bottom nav; there are no split panes or tab strip.
- Opening a folder from the start page makes that folder pane fill the screen. The desktop location bar is still visible for now; Task 11 replaces it.
- Tabs shows every pane; you can switch, close (closing the last one leaves a fresh start page) and add a new tab.
- Search → fuzzy search opens its pane with a title bar; Home returns to the start page with the folder pane's scroll position intact (KeepAlive).
- Browser back in a subfolder goes up one level. At the top it shows "Press back again to exit", and a second back within 2 s leaves the page.
- Always desktop: the split panes and tabs are back as before.

- [ ] **Step 13: Commit**

```powershell
git add src/util/mobile src/page/SplitViewTab/paneComponents.ts src/page/SplitViewTab/SplitViewTab.vue src/page/mobile src/App.vue src/page/fileTransfer/stackView.vue
git commit -m "feat(mobile): single-pane shell with bottom nav and tabs sheet"
```

---

### Task 11: Folder top bar and phone grid

**Files:**
- Create: `vue/src/util/mobile/folderBar.ts`
- Create: `vue/src/page/mobile/MobileFolderBar.vue`
- Modify: `vue/src/page/fileTransfer/stackView.vue`

**Interfaces:**
- Consumes: `cellWidthForColumns` (Task 1), `canGoUp` / `goUp` (Task 10), `BottomSheet`.
- Produces: `type FolderBarAction = 'up' | 'refresh' | 'tiktok' | 'selectAll' | 'walk' | 'smartOrganize' | 'createFolder' | 'pollRefresh' | 'flatten' | 'copyPath' | 'tagSearch' | 'fuzzySearch'`; `<MobileFolderBar :stack :curr-location :can-go-up :stack-navigable v-model:sort-method v-model:columns :show-walk-button :polling :quick-move-paths @action @jump @quick-move @go-path>`.

- [ ] **Step 1: `folderBar.ts`**

```ts
export type FolderBarAction =
  | 'up' | 'refresh' | 'tiktok' | 'selectAll' | 'walk' | 'smartOrganize'
  | 'createFolder' | 'pollRefresh' | 'flatten' | 'copyPath' | 'tagSearch' | 'fuzzySearch'
```

- [ ] **Step 2: `MobileFolderBar.vue`**

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeftOutlined, SearchOutlined, EllipsisOutlined, CheckOutlined } from '@/icon'
import BottomSheet from '@/components/mobile/BottomSheet.vue'
import { sortMethods, sortMethodConv, type SortMethod } from '@/page/fileTransfer/fileSort'
import type { FolderBarAction } from '@/util/mobile/folderBar'
import { t } from '@/i18n'

const props = defineProps<{
  stack: { curr: string }[]
  currLocation: string
  canGoUp: boolean
  stackNavigable: boolean
  sortMethod: SortMethod
  columns: number
  showWalkButton: boolean
  polling: boolean
  quickMovePaths: { dir: string; zh: string }[]
}>()
const emit = defineEmits<{
  action: [a: FolderBarAction]
  jump: [idx: number]
  quickMove: [dir: string]
  goPath: [path: string]
  'update:sortMethod': [v: SortMethod]
  'update:columns': [v: number]
}>()

const crumbLabel = (curr: string) => (curr === '/' ? t('root') : curr.replace(/:\/$/, t('drive')))
const title = computed(() => {
  const lastCurr = props.stack[props.stack.length - 1]?.curr ?? props.currLocation
  const label = crumbLabel(lastCurr)
  const parts = label.split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] ?? label
})

const crumbsOpen = ref(false)
const searchOpen = ref(false)
const menuOpen = ref(false)
const pathInput = ref('')
const closeAll = () => {
  crumbsOpen.value = false
  searchOpen.value = false
  menuOpen.value = false
}
const openCrumbs = () => {
  pathInput.value = props.currLocation
  crumbsOpen.value = true
}
const run = (a: FolderBarAction) => {
  closeAll()
  emit('action', a)
}
const jump = (idx: number) => {
  closeAll()
  emit('jump', idx)
}
const go = () => {
  closeAll()
  emit('goPath', pathInput.value)
}
const quickMove = (dir: string) => {
  closeAll()
  emit('quickMove', dir)
}
</script>

<template>
  <div class="mfb">
    <button v-if="canGoUp" class="mfb-btn" aria-label="up" @click="emit('action', 'up')"><ArrowLeftOutlined /></button>
    <button class="mfb-title" @click="openCrumbs">{{ title }}</button>
    <button class="mfb-btn" aria-label="search" @click="searchOpen = true"><SearchOutlined /></button>
    <button class="mfb-btn" aria-label="folder actions" @click="menuOpen = true"><EllipsisOutlined /></button>
  </div>

  <BottomSheet v-model:open="crumbsOpen">
    <ul v-if="stackNavigable" class="m-list">
      <li v-for="(item, idx) in stack" :key="idx" :class="{ on: idx === stack.length - 1 }" @click="jump(idx)">
        {{ crumbLabel(item.curr) }}
      </li>
    </ul>
    <div class="mfb-path">
      <a-input v-model:value="pathInput" allow-clear @press-enter="go" @keydown.stop />
      <a-button type="primary" @click="go">{{ $t('go') }}</a-button>
    </div>
    <ul class="m-list">
      <li @click="run('copyPath')">{{ $t('mobileCopyPath') }}</li>
    </ul>
  </BottomSheet>

  <BottomSheet v-model:open="searchOpen" :title="t('search')">
    <ul class="m-list">
      <li @click="run('tagSearch')">{{ $t('imgSearch') }}</li>
      <li @click="run('fuzzySearch')">{{ $t('fuzzy-search') }}</li>
    </ul>
  </BottomSheet>

  <BottomSheet v-model:open="menuOpen" :title="t('mobileFolderActions')">
    <ul class="m-list">
      <li @click="run('refresh')">{{ $t('refresh') }}</li>
      <li @click="run('tiktok')">{{ $t('TikTok View') }}</li>
      <li @click="run('selectAll')">{{ $t('selectAll') }}</li>
    </ul>
    <div class="m-section-title">{{ $t('mobileColumns') }}</div>
    <div class="mfb-cols">
      <a-radio-group :value="columns" button-style="solid"
        @change="(e: any) => emit('update:columns', Number(e.target.value))">
        <a-radio-button :value="2">2</a-radio-button>
        <a-radio-button :value="3">3</a-radio-button>
        <a-radio-button :value="4">4</a-radio-button>
      </a-radio-group>
    </div>
    <div class="m-section-title">{{ $t('sortingMethod') }}</div>
    <ul class="m-list">
      <li v-for="m in sortMethods" :key="m" @click="emit('update:sortMethod', m)">
        <span class="m-list-main">{{ sortMethodConv.text(m) }}</span>
        <CheckOutlined v-if="m === sortMethod" />
      </li>
    </ul>
    <template v-if="quickMovePaths.length">
      <div class="m-section-title">{{ $t('quickMove') }}</div>
      <ul class="m-list">
        <li v-for="p in quickMovePaths" :key="p.dir" @click="quickMove(p.dir)">{{ p.zh }}</li>
      </ul>
    </template>
    <div class="m-section-title">{{ $t('more') }}</div>
    <ul class="m-list">
      <li v-if="showWalkButton" @click="run('walk')">Walk</li>
      <li @click="run('smartOrganize')">{{ $t('smartOrganize') }}</li>
      <li @click="run('createFolder')">{{ $t('createFolder') }}</li>
      <li @click="run('pollRefresh')">{{ polling ? $t('stopPollRefresh') : $t('pollRefresh') }}</li>
      <li class="danger" @click="run('flatten')">{{ $t('flattenFolder') }}</li>
    </ul>
  </BottomSheet>
</template>

<style scoped lang="scss">
.mfb {
  height: 48px;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 4px;
  background: var(--zp-primary-background);
  border-bottom: 1px solid var(--zp-border);
}
.mfb-btn {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border: none;
  background: transparent;
  color: var(--zp-primary);
  font-size: 18px;
}
.mfb-title {
  flex: 1;
  min-width: 0;
  text-align: left;
  border: none;
  background: transparent;
  color: var(--zp-primary);
  font-size: 16px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 0 8px;
}
.mfb-path {
  display: flex;
  gap: 8px;
  padding: 12px 16px;
}
.mfb-cols {
  padding: 4px 16px 8px;
}
</style>
```

- [ ] **Step 3: Wire it into `stackView.vue`**

Imports:
```ts
import MobileFolderBar from '@/page/mobile/MobileFolderBar.vue'
import type { FolderBarAction } from '@/util/mobile/folderBar'
import { cellWidthForColumns } from '@/util/mobile/layout'
import { useLocalStorage, useWindowSize } from '@vueuse/core'
import { prefix } from '@/util/const'
```
After the Task 10 `goUp` code add:
```ts
const mobileColumns = useLocalStorage(prefix + 'mobileGridColumns', 3)
const { width: windowWidth } = useWindowSize()
watch([isMobileLayout, mobileColumns, windowWidth], ([mobile, cols, w]) => {
  if (mobile) cellWidth.value = cellWidthForColumns(w, cols)
}, { immediate: true })

const onFolderBarAction = (a: FolderBarAction) => {
  switch (a) {
    case 'up': goUp(); break
    case 'refresh': refresh(); break
    case 'tiktok': onTiktokViewClick(); break
    case 'selectAll': selectAll(); break
    case 'walk': onWalkBtnClick(); break
    case 'smartOrganize': openSmartOrganizeConfig(currLocation.value); break
    case 'createFolder': onCreateFloderBtnClick(); break
    case 'pollRefresh': onPollRefreshClick(); break
    case 'flatten': onFlattenFolderClick(); break
    case 'copyPath': copyLocation(); break
    case 'tagSearch': searchInCurrentDir('tag-search'); break
    case 'fuzzySearch': searchInCurrentDir('fuzzy-search'); break
  }
}
const onFolderBarGoPath = (path: string) => {
  locInputValue.value = path
  onLocEditEnter()
}
```
Template:
- `<div ref="stackViewEl" @dragover.prevent @drop.prevent="onDrop($event)" class="container">` → add `:class="{ mobile: isMobileLayout }"`.
- Directly before `<div class="location-bar">` insert:
```html
      <MobileFolderBar v-if="isMobileLayout" :stack="stack" :curr-location="currLocation" :can-go-up="canGoUp"
        :stack-navigable="mode !== 'walk' && mode !== 'scanned-fixed'" v-model:sort-method="sortMethod"
        v-model:columns="mobileColumns" :show-walk-button="showWalkButton" :polling="polling"
        :quick-move-paths="global.quickMovePaths" @action="onFolderBarAction" @jump="back"
        @quick-move="quickMoveTo" @go-path="onFolderBarGoPath" />
```
and change `<div class="location-bar">` to `<div v-else class="location-bar">`.
- `<BaseFileListInfo ... />` → add `v-if="!isMobileLayout"`.

- [ ] **Step 4: Type-check and tests**

Run: `yarn type-check`, `yarn test` → clean. If `sortMethod`'s type is not `SortMethod` (check `useFilesDisplay`), cast in the prop binding: `v-model:sort-method="(sortMethod as SortMethod)"` is not valid for v-model. Instead change the prop type in `MobileFolderBar` to `string` and the emit to `string`, and keep `sortMethods`/`sortMethodConv` typed in the component.

- [ ] **Step 5: Manual check (mobile preset)**

- A folder shows a 48 px bar: ← (only in subfolders), folder name, 🔍, ⋮. The grid has 3 columns with no horizontal scroll.
- Tapping the folder name lists ancestors; tapping one jumps there. Editing the path and pressing Go navigates. Copy path works.
- ⋮: Columns 2/4 re-layouts immediately and is remembered after reload. Sort changes order. Quick move opens the target. Refresh, Select all and New folder work.
- 🔍 → fuzzy search opens a search pane scoped to the folder.
- Desktop (Always desktop): the location bar, cell width and footer are unchanged.

- [ ] **Step 6: Commit**

```powershell
git add src/util/mobile/folderBar.ts src/page/mobile/MobileFolderBar.vue src/page/fileTransfer/stackView.vue
git commit -m "feat(mobile): folder top bar and phone grid"
```

---

### Task 12: Build, device verification, desktop regression

**Files:**
- Modify (generated): `vue/dist/**`, `javascript/index.js`

- [ ] **Step 1: Full checks**

Run: `yarn test` → all pass. Run: `yarn type-check` → no new errors.

- [ ] **Step 2: Production build**

Run: `yarn build`
Expected: `vue-tsc && vite build` succeeds, and `vue/dist/` and `../javascript/index.js` are regenerated.

- [ ] **Step 3: Run the real launcher**

Stop the dev backend from Task 7. Run `D:\stable-diffusion\start-v1.10.1-infinite-image-browser.bat`. On the Android phone (same Wi-Fi) open `http://192.168.50.46:7888`.

- [ ] **Step 4: Device checklist (Mobile layout = Auto)**

- [ ] The phone layout appears automatically; desktop Chrome at full width shows the desktop layout.
- [ ] Start page → open a folder → open a subfolder → system back goes up a level → back again at the top shows the toast → a second back within 2 s leaves the page.
- [ ] Tap an image: it shows full screen with ← / `n / N` / ⋮ at the top and the filename at the bottom; tapping the image hides and shows the controls.
- [ ] Swipe up / down changes image smoothly; walk-mode folders keep loading as you go.
- [ ] Swipe left opens Info (prompt, params, source, EXIF); system back closes it; swipe right on it closes it.
- [ ] Swipe right opens Tags; toggling a tag updates the chip immediately; A–Z grouping toggle and "+ Add" work; AI suggest works if an AI endpoint is configured.
- [ ] Pinch zoom and double-tap zoom work; panning while zoomed doesn't change image; swiping works again after zooming out.
- [ ] ⋮ sheet: "Move to" / "Copy to" submenus expand in place; delete removes the image and shows the next.
- [ ] ⚡ shows only when shortcuts are assigned; each listed action runs on the current image; toggle-tag rows show a check.
- [ ] A video plays inline; scrubbing on its timeline doesn't swipe; moving to the next item pauses it.
- [ ] Long-press selects (no browser image menu); the selection bar's ⋮ moves the selection; back clears the selection.
- [ ] The Tabs sheet switches, closes and adds tabs; Search → fuzzy search → open a result → viewer works; Settings opens.
- [ ] Press back twice quickly in a folder three levels deep: it must go up two levels, not leave the page. If it leaves the page, record it: the guard re-pushed in `popstate` was skipped by Chrome. The fix is to re-arm only on `pointerdown` (already in place) and, in `backStack.onPopState`, not count on the re-push. Report it before changing anything.

- [ ] **Step 5: Desktop regression (desktop browser, Mobile layout = Auto, wide window)**

- [ ] Split panes, tab drag, the a-image full-screen preview with ←/→ keys, the right info pane (drag, resize, LR layout) and keyboard shortcuts in the preview all behave exactly as before.

- [ ] **Step 6: Commit the build**

```powershell
cd D:\stable-diffusion\v1.10.1\extensions\sd-webui-infinite-image-browsing
git add vue/dist javascript/index.js
git commit -m "build: rebuild frontend assets with mobile layout"
```
