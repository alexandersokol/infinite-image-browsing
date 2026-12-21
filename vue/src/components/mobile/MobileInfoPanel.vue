<script setup lang="ts">
import { computed, watch } from 'vue'
import type { FileNodeInfo } from '@/api/files'
import type { MenuInfo } from 'ant-design-vue/lib/menu/src/interface'
import { useLocalStorage } from '@vueuse/core'
import { useGlobalStore } from '@/store/useGlobalStore'
import { copy2clipboardI18n, unescapeHtml } from '@/util'
import { prefix } from '@/util/const'
import { openEditPromptModal } from '@/components/functionalCallableComp'
import ExifBrowser from '@/components/ExifBrowser.vue'
import { EditOutlined } from '@/icon'
import { useImageGenInfo } from '@/util/mobile/useImageGenInfo'
import { spanWrap } from '@/util/mobile/promptFormat'

const props = defineProps<{ file: FileNodeInfo; idx: number; resolution?: string }>()
const emit = defineEmits<{ contextMenuClick: [e: MenuInfo, file: FileNodeInfo, idx: number] }>()
const global = useGlobalStore()

const path = computed(() => props.file?.fullpath)
const gi = useImageGenInfo(path)
const { imageGenInfo, failed, geninfoStruct, geninfoStructNoPrompts, extraJsonMetaInfo, exifData, exifLoading } = gi

// same storage keys as the desktop pane, so the chosen tab and full-path toggle carry over
const tab = useLocalStorage('iib@fullScreenContextMenu.prompt-tab', 'structedData' as 'structedData' | 'sourceText' | 'exif')
const showFullPath = useLocalStorage(prefix + 'contextShowFullPath', false)
watch(tab, (v) => { if (v === 'exif') gi.loadExif() }, { immediate: true })
watch(path, () => { if (tab.value === 'exif') gi.loadExif() })

const act = (key: string) => emit('contextMenuClick', { key } as MenuInfo, props.file, props.idx)
const copyPositivePrompt = () => {
  const neg = 'Negative prompt:'
  const raw = imageGenInfo.value
  const text = raw.includes(neg) ? raw.split(neg)[0] : raw.split('\n')[0] ?? ''
  copy2clipboardI18n(unescapeHtml(text.trim()))
}
const editPrompt = async () => {
  await openEditPromptModal(props.file)
  gi.reload()
}
const copyVal = (val: unknown) => copy2clipboardI18n(typeof val === 'object' ? JSON.stringify(val, null, 4) : String(val))
</script>

<template>
  <div class="m-info">
    <h2 class="m-panel-title">{{ $t('mobileInfoTitle') }}</h2>
    <div class="m-info-actions">
      <a-button size="small" @click="act('download')">{{ $t('download') }}</a-button>
      <a-button v-if="imageGenInfo" size="small" @click="copy2clipboardI18n(imageGenInfo)">{{ $t('copyPrompt') }}</a-button>
      <a-button v-if="imageGenInfo" size="small" @click="copyPositivePrompt">{{ $t('copyPositivePrompt') }}</a-button>
      <a-button size="small" @click="editPrompt"><template #icon><EditOutlined /></template>{{ $t('editPrompt') }}</a-button>
      <a-button size="small" @click="act('tiktokView')">{{ $t('tiktokView') }}</a-button>
    </div>
    <dl class="m-info-meta">
      <dt>{{ $t('fileName') }}</dt>
      <dd @click="showFullPath = !showFullPath">{{ showFullPath ? file.fullpath : file.name }}</dd>
      <dt>{{ $t('fileSize') }}</dt>
      <dd>{{ file.size }}</dd>
      <template v-if="resolution">
        <dt>{{ $t('resolution') }}</dt>
        <dd>{{ resolution }}</dd>
      </template>
    </dl>
    <div v-if="failed" class="m-info-error">
      {{ $t('mobileGenInfoLoadFailed') }} <a @click="gi.reload()">{{ $t('mobileRetry') }}</a>
    </div>
    <a-tabs v-model:activeKey="tab" size="small">
      <a-tab-pane key="structedData" :tab="$t('structuredData')">
        <template v-if="geninfoStruct.prompt">
          <h3>Prompt</h3>
          <code class="m-prompt" v-html="spanWrap(geninfoStruct.prompt ?? '', global.showCommaInInfoPanel)" />
        </template>
        <template v-if="geninfoStruct.negativePrompt">
          <h3>Negative Prompt</h3>
          <code class="m-prompt" v-html="spanWrap(geninfoStruct.negativePrompt ?? '', global.showCommaInInfoPanel)" />
        </template>
        <template v-if="Object.keys(geninfoStructNoPrompts).length">
          <h3>Params</h3>
          <table class="m-params">
            <tr v-for="(val, key) in geninfoStructNoPrompts" :key="key">
              <td class="k">{{ key }}</td>
              <td v-if="typeof val === 'object'" @click="copyVal(val)"><code>{{ val }}</code></td>
              <td v-else @click="copyVal(unescapeHtml(String(val)))">{{ unescapeHtml(String(val)) }}</td>
            </tr>
          </table>
        </template>
        <template v-if="extraJsonMetaInfo && Object.keys(extraJsonMetaInfo).length">
          <h3>Extra Meta Info</h3>
          <table class="m-params">
            <tr v-for="(val, key) in extraJsonMetaInfo" :key="key">
              <td class="k">{{ key }}</td>
              <td @click="copyVal(val)"><code class="m-extra">{{ typeof val === 'string' ? val : JSON.stringify(val, null, 2) }}</code></td>
            </tr>
          </table>
        </template>
      </a-tab-pane>
      <a-tab-pane key="sourceText" :tab="$t('sourceText')">
        <code class="m-source">{{ imageGenInfo }}</code>
      </a-tab-pane>
      <a-tab-pane key="exif" tab="EXIF">
        <a-spin :spinning="exifLoading">
          <ExifBrowser v-if="Object.keys(exifData).length" :data="exifData" />
          <a-empty v-else-if="!exifLoading" description="No EXIF data available" />
        </a-spin>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<style scoped lang="scss">
.m-panel-title { font-size: 16px; margin: 0 0 8px; }
.m-info-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.m-info-meta {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 12px;
  margin: 0 0 12px;
  dt { font-weight: 600; }
  dd { margin: 0; word-break: break-all; }
}
.m-info-error { color: #ff4d4f; margin-bottom: 8px; }
h3 { font-size: 14px; margin: 12px 0 4px; }
code.m-prompt, code.m-source {
  display: block;
  padding: 4px;
  background: var(--zp-primary-background);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.78em;
  font-size: 0.9em;
  :deep() {
    .natural-text { margin: 0.5em 0; line-height: 1.6em; }
    .short-tag { white-space: nowrap; }
    span.tag {
      background: var(--zp-secondary-variant-background);
      color: var(--zp-primary);
      padding: 2px 4px;
      border-radius: 6px;
      margin-right: 6px;
      margin-top: 4px;
      line-height: 1.3em;
      display: inline-block;
    }
    .has-parentheses.tag { background: rgba(255, 100, 100, 0.14); }
  }
}
.m-params {
  width: 100%;
  border-collapse: collapse;
  td {
    padding: 4px;
    border-bottom: 1px solid var(--zp-secondary);
    vertical-align: top;
    word-break: break-word;
  }
  td.k { font-weight: 600; text-transform: capitalize; white-space: nowrap; }
  .m-extra {
    display: block;
    max-height: 200px;
    overflow: auto;
    white-space: pre-wrap;
    font-size: 0.85em;
  }
}
</style>
