<template>
  <teleport to="body">
    <template
      v-for="(pane, index) in linkPreviewState.panes"
      :key="index"
    >
      <link-card
        v-if="pane.status === 'external'"
        :pane="pane"
        :index="index"
        :style="pageTranslation(pane)"
      />
      <link-preview-pane
        v-else
        :pane="pane"
        :index="index"
        :document-area="documentArea"
        :style="pageTranslation(pane)"
      />
    </template>
  </teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import LinkPreviewPane from './linkPreviewPane.vue'
import LinkCard from './linkCard.vue'
import {
  cancelPendingLinkPreview,
  closeLinkPreviews,
  followLinkPreviewScroll,
  linkPreviewState,
  resumeLinkPreviewHover,
  type LinkPreviewPane as PreviewPane
} from '@/services/linkPreview'

defineProps<{ documentArea: HTMLElement | null }>()

const pageTranslation = ({ pageOffset: { x, y } }: PreviewPane) => ({ translate: `${x}px ${y}px` })

const insidePreview = (target: EventTarget | null): boolean =>
  target instanceof Node && !!(target instanceof Element ? target : target.parentElement)?.closest('.link-preview, .link-card')

const onKeydown = (event: KeyboardEvent): void => {
  if (event.key === 'Escape' && linkPreviewState.panes.length) {
    event.preventDefault()
    event.stopPropagation()
    closeLinkPreviews()
  }
}

const onPointerDown = (event: PointerEvent): void => {
  if (insidePreview(event.target)) cancelPendingLinkPreview()
  else closeLinkPreviews()
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown, true)
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('scroll', followLinkPreviewScroll, true)
  document.addEventListener('pointermove', resumeLinkPreviewHover, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown, true)
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('scroll', followLinkPreviewScroll, true)
  document.removeEventListener('pointermove', resumeLinkPreviewHover, true)
  closeLinkPreviews()
})
</script>
