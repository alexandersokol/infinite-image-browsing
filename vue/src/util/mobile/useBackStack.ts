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
