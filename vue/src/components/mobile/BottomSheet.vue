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
