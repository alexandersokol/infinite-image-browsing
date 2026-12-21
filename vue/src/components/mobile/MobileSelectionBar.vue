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
