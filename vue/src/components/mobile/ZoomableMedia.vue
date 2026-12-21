<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FileNodeInfo } from '@/api/files'
import { isVideoFile } from '@/util'
import { toImageUrl, toRawFileUrl, toVideoCoverUrl } from '@/util/file'
import { fallbackImage } from 'vue3-ts-util'
import type { ZoomState } from '@/util/mobile/zoomMath'

const props = defineProps<{ file: FileNodeInfo; active: boolean; zoom?: ZoomState }>()
const emit = defineEmits<{ naturalSize: [w: number, h: number] }>()

const isVideo = computed(() => isVideoFile(props.file.name))
const video = ref<HTMLVideoElement>()
const failed = ref(false)
watch(() => props.file.fullpath, () => { failed.value = false })
watch(() => props.active, (v) => { if (!v) video.value?.pause() })

const imgStyle = computed(() => props.zoom
  ? { transform: `translate(${props.zoom.x}px, ${props.zoom.y}px) scale(${props.zoom.scale})` }
  : undefined)
const onImgLoad = (e: Event) => {
  const el = e.target as HTMLImageElement
  if (!failed.value) emit('naturalSize', el.naturalWidth, el.naturalHeight)
}
const onVideoMeta = () => {
  const v = video.value
  if (v) emit('naturalSize', v.videoWidth, v.videoHeight)
}
</script>

<template>
  <div class="zm">
    <video v-if="isVideo" ref="video" :src="active ? toRawFileUrl(file) : undefined" :poster="toVideoCoverUrl(file)"
      playsinline controls preload="metadata" @loadedmetadata="onVideoMeta" />
    <img v-else :src="failed ? fallbackImage : toImageUrl(file)" :alt="file.name" :style="imgStyle" draggable="false"
      @load="onImgLoad" @error="failed = true" />
  </div>
</template>

<style scoped lang="scss">
.zm {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}
img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  transform-origin: center center;
  user-select: none;
  -webkit-user-drag: none;
  -webkit-touch-callout: none;
}
video {
  max-width: 100%;
  max-height: 100%;
}
</style>
