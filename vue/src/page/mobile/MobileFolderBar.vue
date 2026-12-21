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
    <!-- always shown: at the folder's top it returns to the start page -->
    <button class="mfb-btn" aria-label="up" @click="emit('action', 'up')"><ArrowLeftOutlined /></button>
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
