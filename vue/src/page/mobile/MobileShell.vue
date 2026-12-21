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
import { flattenPanes, paneTitle, pickActivePaneKey, removePane, replacePane } from '@/util/mobile/panes'
import { mobileActivePaneKey } from '@/util/mobile/activePane'
import { getBackStack } from '@/util/mobile/useBackStack'
import { exitPaneRoot, runPaneBackHandler, setPaneRootExit } from '@/util/mobile/paneBack'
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
// at a pane's top (fixed / walk folder root, search page...) back and up return to the start page
const exitToStartPage = (key: string) => replacePane(global.tabList, key, global.createEmptyPane())
onMounted(() => {
  setPaneRootExit(exitToStartPage)
  backStack.setFallback(() => {
    const key = mobileActivePaneKey.value
    return runPaneBackHandler(key) || exitPaneRoot(key)
  })
})
onBeforeUnmount(() => {
  setPaneRootExit(null)
  backStack.setFallback(null)
})
// refill history guards only inside a user gesture: pointerup (not pointerdown) activates for touch
useEventListener(document, 'pointerup', () => backStack.refill(), { capture: true })
useEventListener(document, 'keydown', () => backStack.refill(), { capture: true })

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
        <component v-if="active" :is="paneComponents[active.pane.type]"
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
