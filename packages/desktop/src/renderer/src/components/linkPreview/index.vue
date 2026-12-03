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
import { closeLinkPreviews, linkPreviewState } from '@/services/linkPreview'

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

// A pane points at its link, so scrolling the document or pressing elsewhere ends the previews.
const onDismiss = (event: Event): void => {
  if (linkPreviewState.panes.length && !insidePreview(event.target)) closeLinkPreviews()
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown, true)
  document.addEventListener('mousedown', onDismiss, true)
  document.addEventListener('scroll', onDismiss, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown, true)
  document.removeEventListener('mousedown', onDismiss, true)
  document.removeEventListener('scroll', onDismiss, true)
  closeLinkPreviews()
})
</script>
