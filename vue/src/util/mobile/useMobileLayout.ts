import { computed, effectScope, watch, type ComputedRef } from 'vue'
import { useEventListener, useWindowSize } from '@vueuse/core'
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
      useEventListener(document, 'contextmenu', (e: Event) => {
        if (isMobileLayout.value && (e.target as HTMLElement | null)?.closest?.('.file-item-trigger')) e.preventDefault()
      })
      return { isMobileLayout }
    })!
  }
  return shared
}
