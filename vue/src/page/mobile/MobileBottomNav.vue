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
