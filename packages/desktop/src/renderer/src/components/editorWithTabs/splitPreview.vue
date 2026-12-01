<template>
  <div
    ref="scroller"
    class="split-preview"
    :dir="textDirection"
  >
    <div ref="host" />
  </div>
</template>

<script setup lang="ts">
import { computed, markRaw, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { Muya, type IMuyaOptions } from '@muyajs/core'
import { DEFAULT_CODE_FONT_FAMILY, DEFAULT_EDITOR_FONT_FAMILY } from '@/config'
import { useEditorStore } from '@/store/editor'
import { usePreferencesStore } from '@/store/preferences'
import { getMuyaLocale } from '@/util/muyaLocale'
import { isDarkThemeId, resolveMermaidTheme } from 'common/theme'

defineProps<{ textDirection: string }>()

// Re-rendering on every keystroke is wasteful for long documents; this keeps typing responsive.
const RENDER_DELAY_MS = 150

const editorStore = useEditorStore()
const preferencesStore = usePreferencesStore()
const { currentFile } = storeToRefs(editorStore)

const scroller = ref<HTMLDivElement | null>(null)
const host = ref<HTMLDivElement | null>(null)
const preview = shallowRef<Muya | null>(null)
let renderTimer: ReturnType<typeof setTimeout> | undefined
let sourceScroller: HTMLElement | null = null

const withDefault = (family: string, fallback: string): string =>
  family ? `${family}, ${fallback}` : fallback

/** Rendering options mirrored from the editor; a change rebuilds the preview. */
const renderOptions = computed<Partial<IMuyaOptions>>(() => {
  const p = preferencesStore
  return {
    readOnly: true,
    locale: getMuyaLocale(p.language),
    fontSize: p.fontSize,
    lineHeight: p.lineHeight,
    editorFontFamily: withDefault(p.editorFontFamily, DEFAULT_EDITOR_FONT_FAMILY),
    codeFontSize: p.codeFontSize,
    codeFontFamily: withDefault(p.codeFontFamily, DEFAULT_CODE_FONT_FAMILY),
    wrapCodeBlocks: p.wrapCodeBlocks,
    codeBlockLineNumbers: p.codeBlockLineNumbers,
    frontmatterType: p.frontmatterType,
    frontmatterCollapsed: p.frontmatterCollapsed,
    cjkEmphasis: p.cjkEmphasis,
    superSubScript: p.superSubScript,
    footnote: p.footnote,
    texMathDollars: p.texMathDollars,
    texMathGfm: p.texMathGfm,
    texMathSingleBackslash: p.texMathSingleBackslash,
    texMathDoubleBackslash: p.texMathDoubleBackslash,
    fancyLists: p.fancyLists,
    highlightSyntax: p.highlightSyntax,
    inlineDiff: p.inlineDiff,
    multilineBlockquote: p.multilineBlockquote,
    githubAlerts: p.githubAlerts,
    disableHtml: !p.isHtmlEnabled,
    softNewlineAsSpace: p.softNewlineAsSpace,
    sequenceTheme: p.sequenceTheme as IMuyaOptions['sequenceTheme'],
    plantumlServer: p.plantumlServer,
    spellcheckEnabled: false,
    hideQuickInsertHint: true,
    mermaidTheme: resolveMermaidTheme(p.theme, p.mermaidLightTheme, p.mermaidDarkTheme),
    vegaTheme: isDarkThemeId(p.theme) ? 'dark' : 'latimes'
  }
})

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
