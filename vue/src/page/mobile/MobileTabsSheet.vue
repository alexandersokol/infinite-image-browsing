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
