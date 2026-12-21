import { computed, ref, watch, type Ref } from 'vue'
import { getImageExif, getImageGenerationInfo } from '@/api'
import { parse } from '@/util/stable-diffusion-image-metadata'
import { createReactiveQueue } from '@/util'
import { escapeHtml } from './promptFormat'

export const useImageGenInfo = (path: Ref<string | undefined>) => {
  const q = createReactiveQueue()
  const imageGenInfo = ref('')
  const failed = ref(false)
  const exifData = ref<Record<string, string>>({})
  const exifLoading = ref(false)
  let seq = 0
  let exifPath = ''

  const geninfoStruct = computed(() => parse(escapeHtml(imageGenInfo.value)))
  const geninfoStructNoPrompts = computed(() => {
    const p: Record<string, any> = { ...parse(escapeHtml(imageGenInfo.value)) }
    delete p.prompt
    delete p.negativePrompt
    delete p.extraJsonMetaInfo
    return p
  })
  // parsed from the raw text to avoid double escaping, like the desktop pane
  const extraJsonMetaInfo = computed(() => parse(imageGenInfo.value).extraJsonMetaInfo as Record<string, any> | undefined)

  const reload = () => {
    const p = path.value
    const token = ++seq
    imageGenInfo.value = ''
    failed.value = false
    q.tasks.forEach((v) => v.cancel())
    if (!p) return
    q.pushAction(() => getImageGenerationInfo(p)).res
      .then((v) => { if (token === seq) imageGenInfo.value = v })
      .catch(() => { if (token === seq) failed.value = true })
  }

  const loadExif = async () => {
    const p = path.value
    if (!p || exifPath === p) return
    exifPath = p
    exifLoading.value = true
    try {
      const data = await getImageExif(p)
      if (path.value === p) exifData.value = data
    } catch (error) {
      console.error('Failed to get EXIF data:', error)
      exifPath = ''
    } finally {
      exifLoading.value = false
    }
  }

  watch(path, () => {
    exifData.value = {}
    exifPath = ''
    reload()
  }, { immediate: true })

  return {
    imageGenInfo,
    loading: computed(() => !q.isIdle),
    failed,
    geninfoStruct,
    geninfoStructNoPrompts,
    extraJsonMetaInfo,
    exifData,
    exifLoading,
    reload,
    loadExif
  }
}
