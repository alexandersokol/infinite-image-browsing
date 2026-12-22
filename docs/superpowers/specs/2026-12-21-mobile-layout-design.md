# Mobile layout for Infinite Image Browsing — design

Date: 2026-12-21
Status: draft, awaiting review
Scope: local fork only (no upstream PR planned). New UI strings go into `zh-hans.ts` (the type source) and `en.ts`; `zh-hant`/`de` are partial maps and fall back to English.

## Goal

Make the standalone IIB (`app.py`, opened from a phone on the LAN via `start-v1.10.1-infinite-image-browser.bat`) comfortable on Android phones:

- a phone-friendly shell for navigating folders and tabs,
- a gesture-driven full-screen image viewer,
- Android system back closing things in a predictable order.

When the mobile layout is off, the desktop layout behaves exactly as it does today.

## Decisions (from Q&A)

| Topic | Decision |
|---|---|
| Activation | Auto (viewport ≤ 768 px or mobile UA) plus a setting: Auto / Always mobile / Always desktop |
| Tabs & split panes | One pane visible at a time; a "Tabs" bottom sheet lists every pane to switch, close, or open a new one |
| Navigation | Folder top bar + bottom nav (Home / Tabs / Search / Settings); long-press selects files and shows a selection bar |
| Viewer overlay | Top-left back, top-center position (`12 / 240`), top-right ⋮ (existing context menu), bottom-center filename, bottom-right quick-actions button (above the filename). Tapping the image toggles all controls |
| Zoom | Pinch and double-tap zoom. While zoomed, one-finger drag pans; swipes don't navigate or open panels |
| Gestures | Swipe left → info panel slides in from the right. Swipe right → tags panel slides in from the left. Opposite swipe or back closes a panel. Swipe up → next, swipe down → previous |
| Info panel | Everything in the desktop right pane except desktop-only parts (drag handle, expand toggle, draggable image, left/right layout controls, block-visibility settings) and the custom-tags block (which lives in the tags panel) |
| Tags panel | IIB custom tags (not prompt tags). Tap to toggle on the current image. Same order as the desktop right pane, including its A–Z grouping toggle; "+ Add" button; AI-suggest button. No search |
| Quick actions | Bottom sheet listing only the keyboard shortcuts that have a key assigned in Global Settings; tapping one runs that action on the current image |
| Viewer scope | Folder browser, tag/fuzzy/topic search result grids, random image page. Videos are part of the swipe sequence and play inline |
| Back at the root | "Press back again to exit" toast (default; the question was skipped) |

Out of scope for v1: phone-specific layouts for the search forms, Settings page, Trend, ImgSli and batch download. These pages render full-width inside the mobile shell as they are.

## Guiding constraint: keep upstream merges cheap

The fork keeps pulling from `zanllp/main`. All new behaviour lives in new files:

- `vue/src/util/mobile/`
- `vue/src/components/mobile/`
- `vue/src/page/mobile/`

Upstream files only get small hooks guarded by `isMobileLayout`. The desktop right pane (`fullScreenContextMenu.vue`) and the desktop shortcut handler are **not** refactored. The mobile panels have their own small copies of the prompt formatting and tag grouping logic, which are pure functions with unit tests.

## Current code (relevant facts)

- `SplitViewTab.vue` renders `global.tabList` as splitpanes → `a-tabs` → pane components (`compMap`).
- Grid pages (`stackView.vue`, `TagSearch/MatchedImageGrid.vue`, `TagSearch/SubstrSearch.vue`, `TopicSearch/MatchedImageGrid.vue`, `randomImage/randomImage.vue`) own per-pane state via `useHookShareState()`: `sortedFiles`/`images`, `previewIdx`, `previewing`, `multiSelectedIdxs`.
- Full-screen today is the ant-design `<a-image>` preview inside `FileItem.vue`, plus `fullScreenContextMenu.vue`. `FileItem.handleFileClick` (a capture listener) already intercepts clicks for `magicSwitchTiktokView`, and the mobile viewer uses the same interception point.
- All file actions go through `onContextMenuClick(menuInfo, file, idx)` (`deleteFiles`, `download`, `toggle-tag-<id>`, `copy-to-<dir>`, `move-to-<dir>`, …).
- Shortcuts: `global.shortcut: Record<action, keyString>`. Actions are `delete`, `download`, `toggle_tag_<name>`, `copy_to_<dir>` and `move_to_<dir>`, with labels as in `globalSetting.vue#shortcutsList`.
- `TiktokViewer.vue` is the reference for the 3-slot vertical pager.
- Nothing handles `popstate` today.

## Architecture

```
App.vue
 └─ isMobileLayout ? <MobileShell/> : <SplitViewTab/>

MobileShell.vue
 ├─ pane title bar (non-folder panes only)
 ├─ <KeepAlive><component :is="paneComponents[active.type]"/></KeepAlive>   (one pane)
 ├─ MobileBottomNav (Home / Tabs / Search / Settings)
 ├─ MobileTabsSheet, search sheet (BottomSheet)
 └─ back-stack fallback → active pane's "go up" handler

stackView.vue (mobile)            other grid pages (mobile)
 ├─ MobileFolderBar (+ its sheets) ├─ existing header
 ├─ grid (3 columns default)       ├─ grid
 ├─ MobileSelectionBar             ├─ MobileSelectionBar
 └─ MobileImageViewer              └─ MobileImageViewer
```

### New pure modules (unit tested)

| Module | Exports |
|---|---|
| `util/mobile/layout.ts` | `MobileLayoutMode`, `resolveMobileLayout(mode, width, ua)`, `cellWidthForColumns(viewportWidth, cols)` |
| `util/mobile/shortcutActions.ts` | `shortcutActionToMenuKey(action, tags)`, `listAssignedShortcutActions(ctx)` |
| `util/mobile/backStack.ts` | `createBackStack(deps)` (layer stack + single history guard + root exit window) |
| `util/mobile/gesture.ts` | `createGestureRecognizer(handlers, options)` (tap, double-tap, axis-locked drag/swipe, pinch, pan) |
| `util/mobile/zoomMath.ts` | `containedSize`, `clampZoom`, `pinchZoom`, `toggleDoubleTapZoom`, `panBy` |
| `util/mobile/mediaIndex.ts` | `buildMediaIndex`, `neighborFileIdx`, `resolveCurrentFileIdx`, `middleEllipsis` |
| `util/mobile/promptFormat.ts` | `escapeHtml`, `spanWrap(text, showComma)` (copy of the desktop formatter) |
| `util/mobile/tagAlphabet.ts` | `groupTagsAlphabetically(tags, getSpell)` (copy of the desktop A–Z grouping) |
| `util/mobile/aiTagSuggest.ts` | `buildAiTagMessages(prompt, tagNames)`, `pickTagsFromAiReply(reply, allTags, existingIds)` |
| `util/mobile/panes.ts` | `flattenPanes`, `pickActivePaneKey`, `removePane`, `paneTitle` |

### New Vue-bound modules

| Module | Responsibility |
|---|---|
| `util/mobile/useMobileLayout.ts` | Shared singleton `isMobileLayout`; toggles `body.iib-mobile`; blocks the native long-press menu on file tiles in mobile mode |
| `util/mobile/useBackStack.ts` | `getBackStack()` (wires `history`/`popstate`/toast), `useBackLayer(openRef, close)` |
| `util/mobile/useImageGenInfo.ts` | Loads generation info and EXIF for a path; parsed views |
| `util/mobile/longPress.ts` | `markLongPress()`, `wasLongPressedRecently()` (suppresses the click that follows a long-press) |
| `util/mobile/paneBack.ts` | `registerPaneBackHandler(paneKey, fn)`, `runPaneBackHandler(paneKey)` |
| `util/mobile/activePane.ts` | `mobileActivePaneKey` ref |

### New components

| Component | Responsibility |
|---|---|
| `components/mobile/BottomSheet.vue` | Generic sheet (backdrop, handle, swipe-down closes, back layer) |
| `components/mobile/ZoomableMedia.vue` | Image with transform or inline video; reports natural size; pauses when inactive |
| `components/mobile/MobileInfoPanel.vue` | Actions, file info, generation-info tabs (structured / source / EXIF) |
| `components/mobile/MobileTagsPanel.vue` | Custom tag chips (toggle), A–Z toggle, + Add, AI suggest |
| `components/mobile/MobileImageViewer.vue` | Full-screen viewer: pager, gestures, overlay, panels, ⋮ sheet, quick-actions sheet |
| `components/mobile/MobileSelectionBar.vue` | Count, select all, clear, ⋮ actions for the selection |
| `page/mobile/MobileShell.vue` | Single-pane shell |
| `page/mobile/MobileBottomNav.vue` | Bottom navigation |
| `page/mobile/MobileTabsSheet.vue` | Tabs list |
| `page/mobile/MobileFolderBar.vue` | Folder top bar plus breadcrumb, search and folder-actions sheets |
| `page/mobile/mobile.scss` | Cross-component overrides under `body.iib-mobile` |

### Small edits to upstream files

- `App.vue`: pick the shell and import `mobile.scss`.
- `useGlobalStore.ts`: `mobileLayoutMode` (persisted).
- `globalSetting.vue`: "Mobile layout" select.
- `i18n/zh-hans.ts`, `i18n/en.ts`: new keys.
- `SplitViewTab.vue`: import `paneComponents` from the new `paneComponents.ts`, which the mobile shell reuses.
- `FileItem.vue`: in mobile mode, media taps emit `fileItemClick` (no ant preview), the context-menu trigger is off, and a click right after a long-press is swallowed.
- `useFileItemActions.tsx#onFileItemClick`: in mobile mode, a tap toggles selection while a selection exists; otherwise a media tap sets `previewing = true`.
- `hooks/index.tsx#useMobileOptimization`: in mobile mode, a long-press toggles selection.
- `usePreview.ts`: in mobile mode, scroll the grid to the current item when the viewer closes.
- `stackView.vue` and the four other grid pages: render `MobileImageViewer` and `MobileSelectionBar` in mobile mode and hide the desktop preview widgets. `stackView` also renders `MobileFolderBar`, uses 2/3/4-column cell widths, and registers its "go up" back handler.

## Mobile image viewer

Props: `files`, `index` (v-model, index into `files`), `loadMore?`. Emits `close` and `contextMenuClick(menuInfo, file, idx)`.

```
┌──────────────────────────────┐
│ ←            12 / 240       ⋮│  top bar (gradient)
│                              │
│            media             │
│                              │
│                          [⚡] │  quick actions (only if any shortcut is assigned)
│     image_00…_0042.png       │  filename (middle ellipsis)
└──────────────────────────────┘
```

- **Media sequence:** only images and videos, mapped back to `files` indices. The position counter counts that filtered list.
- **Pager:** three slots (prev/current/next) keyed by `fullpath`.
  - The stack follows the finger vertically, and a committed swipe animates over 250 ms.
  - A short drag snaps back. Dragging past either end meets rubber-band resistance.
  - Within 3 items of the end it calls `loadMore`, which loads the next folder in walk mode or the next search page.
- **Tap:** toggles the overlay.
- **Double-tap:** zooms to 2.5× around the tap point, or resets.
- **Pinch:** zooms between 1× and 5×.
- **While zoomed:** dragging pans, clamped to the image bounds. Changing image resets the zoom. Videos don't zoom.
- **Horizontal swipe:** left opens the info panel and right opens the tags panel.
  - Panels are 88 vw wide over a dim backdrop.
  - A panel scrolls vertically, and a horizontal swipe toward its edge (or tapping the backdrop) closes it.
- **⋮:** `ContextMenu.vue` in a bottom sheet, rendered `mode="inline"` so submenus expand in place.
- **Quick actions:** a bottom sheet listing the assigned shortcuts, with labels as in Settings and the key as a hint. A toggle-tag row shows a check when the tag is applied.
- **Video:** `<video playsinline controls>` gets its `src` only in the active slot; other slots show the poster. Gestures starting in the bottom 56 px of the video are ignored so the native scrubber works.
- **After delete:** when the file list changes, the viewer keeps the current index if it's still a media item. Otherwise it moves to the next media item, then the previous one, and closes if none are left.

## Back-button model

`history` always holds one guard entry above the page's own entry. It's pushed on the first touch and again on every layer push (both are user gestures). `popstate` means the guard was consumed. The handler:

1. closes the top open layer (bottom sheets, viewer side panel, viewer, selection), in reverse open order;
2. otherwise asks the active pane's back handler: `stackView` goes up one folder (or to the parent in fixed mode);
3. otherwise, at the root, the first back shows "Press back again to exit"; a second back within 2 s calls `history.back()` and leaves the page.

After 1 and 2, and after showing the toast, the guard is pushed again. UI-initiated closes (buttons, swipes) only remove the layer from the in-memory stack; history is untouched. No URLs change.

Risk to check on a real device: Chrome may skip history entries created without a user gesture, and the guard re-pushed inside `popstate` is such an entry. The guard is also re-armed on every `pointerdown`, so normal use always has a valid guard. The device checklist includes pressing back twice quickly in a deep folder.

## Navigation shell details

- **Folder bar (48 px):**
  - ← up (hidden when the pane can't go up).
  - The folder name; tapping it opens a breadcrumb sheet with ancestors, Copy path, and a path input with Go.
  - 🔍 opens a sheet with tag search and fuzzy search in this folder.
  - ⋮ opens a sheet with refresh, TikTok view, select all, sort (radio list), columns 2/3/4, quick move, walk, smart organize, new folder, poll refresh and flatten folder.
- **Grid:** 3 columns by default (`cellWidthForColumns`). The column count is stored in localStorage; the desktop cell width is untouched.
- **Bottom nav (56 px + safe area):**
  - Home focuses or creates the start page.
  - Tabs opens the tabs sheet; its badge is the pane count.
  - Search opens a sheet with tag / fuzzy / topic search.
  - Settings focuses or creates Global Settings.
- **New panes:** a pane created anywhere (for example "open in new tab", or a search launched from a folder) becomes the active pane. Loading or restoring a workspace activates the first tab's active pane.
- **Non-folder panes:** a 44 px title bar shows the pane name.

## Error handling

- Generation info fails to load: an inline message with Retry; the viewer keeps working.
- Media fails to load: the fallback image is shown and paging still works.
- Action errors are already shown by `onContextMenuClick` (ant `message`); the viewer doesn't swallow them.

## Testing

- Vitest (dev dependency, configured in `vite.config.ts`) for all pure modules listed above.
- `yarn type-check` must pass after every task.
- Browser check at 390×844 in the dev server (`yarn dev` against a backend on port 7866) after each UI task.
- A final device checklist on an Android phone against a `yarn build` served by `start-v1.10.1-infinite-image-browser.bat`, including a desktop regression pass at a wide viewport.
