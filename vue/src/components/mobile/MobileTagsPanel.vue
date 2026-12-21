<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FileNodeInfo } from '@/api/files'
import type { MenuInfo } from 'ant-design-vue/lib/menu/src/interface'
import type { Tag } from '@/api/db'
import { useLocalStorage } from '@vueuse/core'
import { message } from 'ant-design-vue'
// @ts-ignore
import * as Pinyin from 'jian-pinyin'
import { useGlobalStore } from '@/store/useGlobalStore'
import { useTagStore } from '@/store/useTagStore'
import { prefix } from '@/util/const'
import { aiChat } from '@/api'
import { openAddNewTagModal } from '@/components/functionalCallableComp'
import { SortAscendingOutlined, AppstoreOutlined, CheckOutlined } from '@/icon'
import { groupTagsAlphabetically } from '@/util/mobile/tagAlphabet'
import { buildAiTagMessages, pickTagsFromAiReply } from '@/util/mobile/aiTagSuggest'
import { useImageGenInfo } from '@/util/mobile/useImageGenInfo'
import { t } from '@/i18n'

const props = defineProps<{ file: FileNodeInfo; idx: number }>()
const emit = defineEmits<{ contextMenuClick: [e: MenuInfo, file: FileNodeInfo, idx: number] }>()
const global = useGlobalStore()
const tagStore = useTagStore()

const allTags = computed<Tag[]>(() => global.conf?.all_custom_tags ?? [])
const selected = computed(() => tagStore.tagMap.get(props.file.fullpath) ?? [])
const isSelected = (tag: Tag) => selected.value.some((v) => v.id === tag.id)
const a2z = useLocalStorage(prefix + 'tagA2ZClassify', false) // same key as the desktop pane
const groups = computed(() => groupTagsAlphabetically(allTags.value, (c) => Pinyin.getSpell(c)))
const toggle = (tag: Tag) => emit('contextMenuClick', { key: `toggle-tag-${tag.id}` } as MenuInfo, props.file, props.idx)

const { geninfoStruct } = useImageGenInfo(computed(() => props.file.fullpath))
const analyzing = ref(false)
const suggest = async () => {
  const prompt = geninfoStruct.value.prompt
  if (!prompt) return message.warning(t('aiAnalyzeTagsNoPrompt'))
  if (!allTags.value.length) return message.warning(t('aiAnalyzeTagsNoCustomTags'))
  analyzing.value = true
  try {
    const res = await aiChat({
      messages: buildAiTagMessages(prompt, allTags.value.map((v) => v.name)),
      temperature: 0.3,
      max_tokens: 200
    })
    const reply = res.choices[0].message.content.trim()
    if (!reply) return message.info(t('aiAnalyzeTagsNoMatchedTags'))
    const { matched, toAdd } = pickTagsFromAiReply(reply, allTags.value, new Set(selected.value.map((v) => v.id)))
    if (!toAdd.length) {
      return message.info(matched.length ? t('aiAnalyzeTagsAllTagsAlreadyAdded') : t('aiAnalyzeTagsNoValidTags'))
    }
    toAdd.forEach(toggle)
    message.success(t('aiAnalyzeTagsSuccess', [toAdd.length.toString(), toAdd.map((v) => v.name).join(', ')]))
  } catch (error) {
    console.error('AI tag analysis failed:', error)
    message.error(t('aiAnalyzeTagsFailed'))
  } finally {
    analyzing.value = false
  }
}
</script>

<template>
  <div class="m-tags">
    <h2 class="m-panel-title">{{ $t('mobileTagsTitle') }}</h2>
    <div class="m-tags-toolbar">
      <span class="m-tags-sort" @click="a2z = !a2z">
        <SortAscendingOutlined v-if="!a2z" />
        <AppstoreOutlined v-else />
      </span>
      <span class="m-tag" :style="{ '--tag-color': 'var(--zp-luminous)' }" @click="openAddNewTagModal()">+ {{ $t('add') }}</span>
      <a-button v-if="allTags.length" size="small" :loading="analyzing" @click="suggest">{{ $t('aiAnalyzeTags') }}</a-button>
    </div>
    <template v-if="a2z">
      <div v-for="[char, items] in groups" :key="char" class="m-tags-group">
        <h4>{{ char }}</h4>
        <div class="m-tags-list">
          <div v-for="tag in items" :key="tag.id" class="m-tag m-tag-row" :class="{ selected: isSelected(tag) }"
            :style="{ '--tag-color': tagStore.getColor(tag) }" @click="toggle(tag)">
            <span class="m-tag-name">{{ tag.name }}</span>
            <CheckOutlined v-if="isSelected(tag)" />
          </div>
        </div>
      </div>
    </template>
    <div v-else class="m-tags-list">
      <div v-for="tag in allTags" :key="tag.id" class="m-tag m-tag-row" :class="{ selected: isSelected(tag) }"
        :style="{ '--tag-color': tagStore.getColor(tag) }" @click="toggle(tag)">
        <span class="m-tag-name">{{ tag.name }}</span>
        <CheckOutlined v-if="isSelected(tag)" />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.m-panel-title { font-size: 16px; margin: 0 0 8px; }
.m-tags-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}
.m-tags-sort { padding: 4px 8px; font-size: 18px; }
.m-tags-group {
  margin-top: 8px;
  h4 { margin: 0 0 4px; opacity: 0.7; }
}
.m-tags-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.m-tag {
  display: inline-block;
  margin: 0 6px 6px 0;
  padding: 6px 14px;
  border-radius: 4px;
  font-weight: bold;
  border: 2px solid var(--tag-color);
  color: var(--tag-color);
  background: var(--zp-primary-background);
  user-select: none;
  transition: 0.2s all ease;
  &.selected {
    background: var(--tag-color);
    color: white;
  }
}
.m-tag-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0;
  padding: 10px 14px;
  min-height: 44px;
}
.m-tag-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
