<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useWindowSize } from '@vueuse/core'
import type { FileNodeInfo } from '@/api/files'
import type { MenuInfo } from 'ant-design-vue/lib/menu/src/interface'
import {
  ArrowLeftOutlined, EllipsisOutlined, ThunderboltOutlined, CheckOutlined, DeleteOutlined, StarOutlined,
  FolderAddOutlined, SmileOutlined, EyeOutlined, FireOutlined, ColumnWidthOutlined
} from '@/icon'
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
import { createGestureRecognizer, type GestureHandlers, type PointerSample, type SwipeDirection } from '@/util/mobile/gesture'
import { buildMediaIndex, middleEllipsis, neighborFileIdx, resolveCurrentFileIdx } from '@/util/mobile/mediaIndex'
import { IDENTITY, containedSize, panBy, pinchZoom, toggleDoubleTapZoom, type ZoomState, type Point } from '@/util/mobile/zoomMath'
import { listAssignedShortcutActions, type AssignedShortcutAction } from '@/util/mobile/shortcutActions'
import { listRailActions, type RailAction, type RailIcon } from '@/util/mobile/viewerRailActions'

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

// ---- one-tap buttons above the quick actions button ----
const railIcons: Record<RailIcon, unknown> = {
  delete: DeleteOutlined,
  fav: StarOutlined,
  extra: FolderAddOutlined,
  sfw: SmileOutlined,
  psfw: EyeOutlined,
  nsfw: FireOutlined,
  wide: ColumnWidthOutlined
}
const railActions = computed(() => listRailActions({
  quickMovePaths: global.quickMovePaths,
  filePath: file.value?.fullpath ?? '',
  t: (k) => t(k)
}))
// Delete and move bring the next image under the finger: hold further taps until it
// has been on screen for a moment, so a double tap can't hit two files.
const RAIL_SETTLE_MS = 500
const RAIL_MAX_LOCK_MS = 3000
const railLocked = ref(false)
let railTimer: ReturnType<typeof setTimeout> | null = null
const unlockRailIn = (ms: number) => {
  if (railTimer) clearTimeout(railTimer)
  railTimer = setTimeout(() => { railLocked.value = false }, ms)
}
onBeforeUnmount(() => { if (railTimer) clearTimeout(railTimer) })
watch(() => file.value?.fullpath, () => { if (railLocked.value) unlockRailIn(RAIL_SETTLE_MS) })
let railDragged = false
const runRail = (a: RailAction) => {
  if (railDragged || railLocked.value || a.disabled || !file.value) return
  railLocked.value = true
  unlockRailIn(a.menuKey.startsWith('copy-to-') ? RAIL_SETTLE_MS : RAIL_MAX_LOCK_MS)
  forward({ key: a.menuKey } as MenuInfo, file.value, props.index)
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
const swipeHandlers: GestureHandlers = {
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
  }
}
const isPanMode = () => zoom.value.scale > 1.01
const recognizer = createGestureRecognizer({
  ...swipeHandlers,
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
}, { isPanMode })

// swipes that start on the button column still page / open panels, without pressing a button
const railRecognizer = createGestureRecognizer({
  ...swipeHandlers,
  onDrag: (axis, dx, dy) => {
    railDragged = true
    swipeHandlers.onDrag?.(axis, dx, dy)
  }
}, { isPanMode })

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
const onRailDown = (e: PointerEvent) => {
  railDragged = false
  railRecognizer.down(sample(e))
}
const onRailMove = (e: PointerEvent) => railRecognizer.move(sample(e))
const onRailUp = (e: PointerEvent) => {
  railRecognizer.up(sample(e))
  // outlive the click that may follow this pointerup, but not keyboard / assistive clicks later on
  setTimeout(() => { railDragged = false }, 100)
}
const onRailCancel = (e: PointerEvent) => railRecognizer.cancel(sample(e))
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

      <div v-show="controlsVisible && !panel" class="miv-overlay">
        <div class="miv-top">
          <button class="miv-btn" aria-label="back" @click="emit('close')"><ArrowLeftOutlined /></button>
          <span class="miv-pos">{{ position + 1 }} / {{ media.length }}</span>
          <button class="miv-btn" aria-label="menu" @click="menuOpen = true"><EllipsisOutlined /></button>
        </div>
        <div class="miv-rail" @pointerdown="onRailDown" @pointermove="onRailMove" @pointerup="onRailUp"
          @pointercancel="onRailCancel">
          <button v-for="a in railActions" :key="a.icon" class="miv-btn miv-rail-btn" :class="a.icon"
            :aria-label="a.label" :title="a.label" :disabled="a.disabled" @click="runRail(a)">
            <component :is="railIcons[a.icon]" />
            <span v-if="a.caption" class="miv-rail-caption">{{ a.caption }}</span>
          </button>
          <button v-if="quickActions.length" class="miv-btn" aria-label="quick actions"
            @click="railDragged || (quickOpen = true)">
            <ThunderboltOutlined />
          </button>
        </div>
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
  overflow: clip;
}
.miv-stage {
  position: absolute;
  inset: 0;
  overflow: clip;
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
.miv-rail {
  position: absolute;
  right: 12px;
  top: calc(env(safe-area-inset-top) + 60px);
  bottom: calc(env(safe-area-inset-bottom) + 48px);
  z-index: 1;
  display: flex;
  flex-direction: column;
  // short screens (landscape): continue in a second column to the left
  flex-wrap: wrap-reverse;
  justify-content: flex-end;
  align-content: flex-start;
  gap: 8px;
  touch-action: none;
}
.miv-rail-btn {
  flex-direction: column;
  line-height: 1;
  &.delete { color: #ff7875; }
  &:disabled { opacity: 0.4; }
}
.miv-rail-caption {
  margin-top: 2px;
  font-size: 9px;
  font-weight: 600;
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
