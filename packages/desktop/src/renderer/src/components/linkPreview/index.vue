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
      />
      <link-preview-pane
        v-else
        :pane="pane"
        :index="index"
        :document-area="documentArea"
      />
    </template>
  </teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import LinkPreviewPane from './linkPreviewPane.vue'
import LinkCard from './linkCard.vue'
import { cancelPendingLinkPreview, closeLinkPreviews, linkPreviewState } from '@/services/linkPreview'

defineProps<{ documentArea: HTMLElement | null }>()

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

// Scrolling the document moves the link that anchors the pane.
const onScroll = (event: Event): void => {
  if (linkPreviewState.panes.length && !insidePreview(event.target)) closeLinkPreviews()
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown, true)
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('scroll', onScroll, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown, true)
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('scroll', onScroll, true)
  closeLinkPreviews()
})
</script>
