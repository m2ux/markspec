<template>
  <div
    ref="scroller"
    class="split-preview"
    :dir="textDirection"
    @contextmenu.capture="showBundleMenu($event, currentFile?.pathname)"
  >
    <div ref="host" />
  </div>
</template>

<script setup lang="ts">
import { markRaw, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { Muya } from '@muyajs/core'
import { useEditorStore } from '@/store/editor'
import { showBundleMenu } from '@/services/bundlePreview'
import { usePreviewRenderOptions } from './previewOptions'

defineProps<{ textDirection: string }>()

// Re-rendering on every keystroke is wasteful for long documents; this keeps typing responsive.
const RENDER_DELAY_MS = 150

const editorStore = useEditorStore()
const { currentFile } = storeToRefs(editorStore)

const scroller = ref<HTMLDivElement | null>(null)
const host = ref<HTMLDivElement | null>(null)
const preview = shallowRef<Muya | null>(null)
let renderTimer: ReturnType<typeof setTimeout> | undefined
let sourceScroller: HTMLElement | null = null

const renderOptions = usePreviewRenderOptions()

const destroyPreview = (): void => {
  preview.value?.destroy()
  preview.value = null
  if (host.value) host.value.replaceChildren()
}

const createPreview = (): void => {
  destroyPreview()
  if (!host.value) return
  const element = document.createElement('div')
  host.value.appendChild(element)
  // Keep the engine outside Vue proxies, as the editor does.
  const muya = markRaw(new Muya(element, { ...renderOptions.value, markdown: currentFile.value?.markdown ?? '' }))
  muya.init({ focus: false })
  preview.value = muya
}

// Scrolling stays where it was while the content under it is replaced.
const render = (): void => {
  const muya = preview.value
  const container = scroller.value
  if (!muya || !container) return
  const top = container.scrollTop
  muya.setContent(currentFile.value?.markdown ?? '')
  container.scrollTop = top
}

const scheduleRender = (): void => {
  clearTimeout(renderTimer)
  renderTimer = setTimeout(render, RENDER_DELAY_MS)
}

// The preview follows the source proportionally: the same fraction of each document is in view.
const followSource = (): void => {
  const source = sourceScroller
  const container = scroller.value
  if (!source || !container) return
  const sourceRange = source.scrollHeight - source.clientHeight
  const previewRange = container.scrollHeight - container.clientHeight
  container.scrollTop = sourceRange > 0 ? (source.scrollTop / sourceRange) * previewRange : 0
}

watch(() => currentFile.value?.markdown, scheduleRender)
watch(() => currentFile.value?.id, () => {
  clearTimeout(renderTimer)
  render()
  if (scroller.value) scroller.value.scrollTop = 0
})
watch(renderOptions, createPreview, { deep: true })

onMounted(() => {
  createPreview()
  // The source pane mounts alongside the preview in the same document body.
  void nextTick(() => {
    sourceScroller = scroller.value?.parentElement?.querySelector<HTMLElement>('.source-code') ?? null
    sourceScroller?.addEventListener('scroll', followSource, { passive: true })
  })
})

onBeforeUnmount(() => {
  clearTimeout(renderTimer)
  sourceScroller?.removeEventListener('scroll', followSource)
  destroyPreview()
})
</script>

<style scoped>
.split-preview {
  height: 100%;
  min-width: 0;
  box-sizing: border-box;
  overflow: auto;
  border-left: 1px solid var(--editorColor10);
}
</style>
