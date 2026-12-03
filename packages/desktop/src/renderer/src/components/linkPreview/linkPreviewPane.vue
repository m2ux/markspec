<template>
  <section
    class="link-preview"
    role="dialog"
    :aria-label="t('linkPreview.label', { target: pane.href })"
    :style="position"
    @mouseenter="enterPane(index)"
    @mouseleave="leavePane(index)"
  >
    <header class="link-preview-header">
      <span
        v-if="pane.title"
        class="link-preview-title"
      >{{ pane.title }}</span>
      <span class="link-preview-target">{{ pane.href }}</span>
      <span
        v-if="note"
        class="link-preview-note"
      >{{ note }}</span>
    </header>
    <div
      ref="scroller"
      class="link-preview-body"
    >
      <div
        v-show="pane.status === 'markdown'"
        ref="host"
      />
      <link-preview-code
        v-if="pane.status === 'text'"
        class="link-preview-text"
        :pathname="pane.pathname ?? ''"
        :content="pane.content"
        @path-hover="hoverConfigPath"
        @path-leave="leaveLink"
      />
      <div
        v-if="pane.truncated"
        class="link-preview-overflow"
      >
        …
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, markRaw, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Muya, type ILinkHover, type ITocItem } from '@muyajs/core'
import { useEditorStore } from '@/store/editor'
import {
  closeLinkPreviews,
  enterPane,
  hoverLink,
  leaveLink,
  leavePane,
  replacesLinkTooltip,
  type LinkPreviewPane
} from '@/services/linkPreview'
import { getTocHeadingScrollTop, resolveTocHeadingElement } from '@/util/tocNavigation'
import { usePreviewRenderOptions } from '../editorWithTabs/previewOptions'
import LinkPreviewCode from './linkPreviewCode'

const props = defineProps<{ pane: LinkPreviewPane; index: number }>()

// Pixels kept clear between the pane and the window edges or its link.
const MARGIN = 16
const GAP = 6

const { t } = useI18n()
const editorStore = useEditorStore()
const renderOptions = usePreviewRenderOptions()
const scroller = ref<HTMLDivElement | null>(null)
const host = ref<HTMLDivElement | null>(null)
const preview = shallowRef<Muya | null>(null)
const sectionMissing = ref(false)

const note = computed(() => {
  if (props.pane.status === 'missing') return t('linkPreview.fileNotFound')
  return props.pane.status === 'markdown' && sectionMissing.value ? t('linkPreview.sectionNotFound') : ''
})

// The pane is as wide as the page holding the link and as tall as its section, up to the room
// on whichever side of the link has more; a taller section scrolls.
const position = computed(() => {
  const { anchorRect, pageRect } = props.pane
  const width = Math.min(pageRect.width, window.innerWidth - 2 * MARGIN)
  const left = Math.min(Math.max(pageRect.left, MARGIN), window.innerWidth - width - MARGIN)
  const above = anchorRect.top - GAP - MARGIN
  const below = window.innerHeight - anchorRect.bottom - GAP - MARGIN
  return {
    left: `${left}px`,
    width: `${width}px`,
    ...(below >= above
      ? { top: `${anchorRect.bottom + GAP}px`, maxHeight: `${below}px` }
      : { bottom: `${window.innerHeight - anchorRect.top + GAP}px`, maxHeight: `${above}px` })
  }
})

const decode = (anchor: string): string => {
  try {
    return decodeURIComponent(anchor)
  } catch {
    // Not valid percent-encoding (e.g. `#100%`): match it as written.
    return anchor
  }
}

// A heading's section runs to the next heading at the same or a higher level; the pane's header
// already names it, so the heading itself is left out. A fragment that names no heading shows the
// whole file, at the element it names when there is one.
const showSection = (): void => {
  const muya = preview.value
  const container = host.value?.querySelector('.mu-container')
  if (!muya || !container || !scroller.value) return
  const blocks = [...container.children]
  for (const block of blocks) block.classList.remove('link-preview-outside')
  sectionMissing.value = false
  scroller.value.scrollTop = 0
  const slug = decode(props.pane.anchor)
  if (!slug) return
  const toc = muya.getTOC() as ITocItem[]
  const item = toc.find((entry) => entry.githubSlug === slug)
  const heading = item ? resolveTocHeadingElement(container, toc, item.slug) : null
  if (heading) {
    const level = Number(heading.tagName[1])
    const start = blocks.indexOf(heading)
    const end = blocks.findIndex(
      (block, i) => i > start && /^H[1-6]$/.test(block.tagName) && Number(block.tagName[1]) <= level
    )
    blocks.forEach((block, i) => {
      if (i <= start || (end >= 0 && i >= end)) block.classList.add('link-preview-outside')
    })
    return
  }
  sectionMissing.value = true
  const target = container.querySelector(`[id="${CSS.escape(slug)}"]`)
  if (target) scroller.value.scrollTop = getTocHeadingScrollTop(scroller.value, target)
}

const followLink = (href: string): void => {
  const { pathname } = props.pane
  // A fragment link inside a preview points into the previewed file, not the edited one.
  const sameDocument = !pathname || pathname === editorStore.currentFile?.pathname
  const target = href.startsWith('#') && !sameDocument ? `${encodeURI(window.path.basename(pathname!))}${href}` : href
  closeLinkPreviews()
  editorStore.FORMAT_LINK_CLICK({
    data: { href: target },
    dirname: pathname ? window.path.dirname(pathname) : ''
  })
}

const hoverConfigPath = (href: string, element: Element): void => {
  hoverLink({ level: props.index, pathname: props.pane.pathname }, { href, title: '', element }, 'path')
}

const createPreview = (): void => {
  preview.value?.destroy()
  preview.value = null
  if (!host.value || props.pane.status !== 'markdown') return
  host.value.replaceChildren()
  const element = document.createElement('div')
  host.value.appendChild(element)
  // Keep the engine outside Vue proxies, as the editor does.
  const muya = markRaw(new Muya(element, {
    ...renderOptions.value,
    previewableLink: replacesLinkTooltip,
    markdown: props.pane.content
  }))
  muya.init({ focus: false })
  muya.on('format-click', ({ formatType, data }: { formatType: string; data: { href?: string | null } }) => {
    if (formatType === 'link' && data?.href) followLink(data.href)
  })
  muya.on('link-hover', (link: ILinkHover) => {
    hoverLink({ level: props.index, pathname: props.pane.pathname, markdown: () => props.pane.content }, link)
  })
  muya.on('link-hover-end', (link: ILinkHover) => leaveLink(link.element))
  preview.value = muya
  void nextTick(showSection)
}

// One rendered preview serves every pane shown at this depth.
watch(() => props.pane.id, () => {
  if (scroller.value) scroller.value.scrollTop = 0
  if (props.pane.status !== 'markdown') return
  if (!preview.value) {
    createPreview()
    return
  }
  preview.value.setContent(props.pane.content)
  void nextTick(showSection)
})
watch(renderOptions, createPreview, { deep: true })

onMounted(createPreview)
onBeforeUnmount(() => preview.value?.destroy())
</script>

<style scoped>
.link-preview {
  position: fixed;
  z-index: 10003;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
  color: var(--editorColor);
  background: var(--editorBgColor);
  /* The shadow alone sets the pane apart from a page of the same colour. */
  border-radius: 8px;
  box-shadow: 0 8px 24px -12px rgba(0, 0, 0, 0.35);
}
.link-preview-header {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
  align-items: baseline;
  padding: 6px 12px;
  font-size: 12px;
  background: color-mix(in srgb, var(--themeColor) 4%, var(--editorBgColor));
  border-bottom: 1px solid color-mix(in srgb, var(--themeColor) 14%, var(--editorColor10));
}
.link-preview-title {
  font-weight: 600;
}
.link-preview-target {
  color: var(--editorColor50);
  overflow-wrap: anywhere;
}
.link-preview-note {
  color: var(--themeColor);
}
.link-preview-body {
  flex: 0 1 auto;
  min-height: 0;
  overflow: auto;
}
.link-preview-text {
  margin: 0;
  padding: 8px 12px;
  font-family: v-bind('renderOptions.codeFontFamily');
  font-size: v-bind('renderOptions.codeFontSize + "px"');
}
.link-preview-overflow {
  padding: 0 12px 8px;
  color: var(--editorColor50);
}
.link-preview-body :deep(.mu-container) {
  padding-top: 8px;
  padding-bottom: 8px;
}
.link-preview-body :deep(.link-preview-outside) {
  display: none !important;
}
</style>
