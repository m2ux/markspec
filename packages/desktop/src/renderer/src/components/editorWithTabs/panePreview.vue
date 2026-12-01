<template>
  <div
    ref="scroller"
    class="pane-preview"
    :dir="textDirection"
    @click="focusPane"
  >
    <div
      v-show="file"
      ref="host"
    />
    <p
      v-if="!file"
      class="pane-empty"
    >
      {{ t('panes.empty') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, markRaw, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { Muya, type ITocItem } from '@muyajs/core'
import { useEditorStore } from '@/store/editor'
import { usePaneStore } from '@/store/panes'
import { getTocHeadingScrollTop, resolveTocHeadingElement } from '@/util/tocNavigation'
import { usePreviewRenderOptions } from './previewOptions'

const props = defineProps<{ pane: number; documentId: string | null; textDirection: string }>()

// Edits made to the same document in the focused pane reach this one without rendering per keystroke.
const RENDER_DELAY_MS = 150

const { t } = useI18n()
const editorStore = useEditorStore()
const paneStore = usePaneStore()
const { anchorRequest } = storeToRefs(paneStore)
const renderOptions = usePreviewRenderOptions()

const file = computed(() =>
  props.documentId ? editorStore.tabs.find((tab) => tab.id === props.documentId) : undefined
)

const scroller = ref<HTMLDivElement | null>(null)
const host = ref<HTMLDivElement | null>(null)
const preview = shallowRef<Muya | null>(null)
let renderTimer: ReturnType<typeof setTimeout> | undefined

const openLink = (href: string): void => {
  if (href.startsWith('#')) {
    revealAnchor(href.slice(1))
    return
  }
  const pathname = file.value?.pathname
  editorStore.FORMAT_LINK_CLICK({
    data: { href },
    dirname: pathname ? window.path.dirname(pathname) : '',
    sourcePane: props.pane,
    readOnly: !!file.value?.readOnly
  })
}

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
  const muya = markRaw(new Muya(element, { ...renderOptions.value, markdown: file.value?.markdown ?? '' }))
  muya.init({ focus: false })
  muya.on('format-click', ({ formatType, data }: { formatType: string; data: { href?: string | null } }) => {
    if (formatType === 'link' && data?.href) openLink(data.href)
  })
  preview.value = muya
}

// Scrolling stays where it was while the content under it is replaced.
const render = (): void => {
  const muya = preview.value
  const container = scroller.value
  if (!muya || !container) return
  const top = container.scrollTop
  muya.setContent(file.value?.markdown ?? '')
  container.scrollTop = top
}

const scheduleRender = (): void => {
  clearTimeout(renderTimer)
  renderTimer = setTimeout(render, RENDER_DELAY_MS)
}

const revealAnchor = (anchor: string): void => {
  const container = scroller.value
  const muya = preview.value
  if (!container || !host.value || !muya) return
  let slug = anchor
  try {
    slug = decodeURIComponent(anchor)
  } catch {
    // Not valid percent-encoding (e.g. `#100%`): match it as written.
  }
  const toc = muya.getTOC() as ITocItem[]
  const heading = toc.find((item) => item.githubSlug === slug)
  const target = heading
    ? resolveTocHeadingElement(host.value, toc, heading.slug)
    : host.value.querySelector(`[id="${CSS.escape(slug)}"]`)
  if (target) container.scrollTop = getTocHeadingScrollTop(container, target)
}

// Clicking the text makes this document the editable one; links open in the next pane instead.
const focusPane = (event: MouseEvent): void => {
  if (event.target instanceof Element && event.target.closest('[href]')) return
  paneStore.FOCUS_PANE(props.pane)
}

watch(() => file.value?.markdown, scheduleRender)
watch(() => props.documentId, () => {
  clearTimeout(renderTimer)
  render()
  if (scroller.value) scroller.value.scrollTop = 0
})
watch(renderOptions, createPreview, { deep: true })
watch(
  anchorRequest,
  (request) => {
    if (request?.pane !== props.pane) return
    clearTimeout(renderTimer)
    render()
    void nextTick(() => revealAnchor(request.anchor))
  },
  { flush: 'post' }
)

onMounted(createPreview)

onBeforeUnmount(() => {
  clearTimeout(renderTimer)
  destroyPreview()
})
</script>

<style scoped>
.pane-preview {
  height: 100%;
  min-width: 0;
  box-sizing: border-box;
  overflow: auto;
}
.pane-empty {
  margin: 0;
  padding: 48px 24px;
  text-align: center;
  color: var(--editorColor50);
  font-size: 13px;
}
</style>
