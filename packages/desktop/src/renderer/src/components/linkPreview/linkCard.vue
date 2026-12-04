<template>
  <div
    class="link-card"
    role="dialog"
    :aria-label="t('linkPreview.label', { target: pane.href })"
    :style="position"
    @mouseenter="enterPane(index)"
    @mouseleave="leavePane(index)"
  >
    <img
      v-if="!iconFailed"
      class="link-card-icon"
      :src="iconUrl"
      alt=""
      @error="iconFailed = true"
    >
    <svg
      v-else
      class="link-card-icon"
      viewBox="0 0 16 16"
      aria-hidden="true"
    >
      <circle
        cx="8"
        cy="8"
        r="6.25"
      />
      <path d="M1.75 8h12.5M8 1.75c1.8 1.7 2.7 3.8 2.7 6.25S9.8 12.55 8 14.25M8 1.75C6.2 3.45 5.3 5.55 5.3 8s.9 4.55 2.7 6.25" />
    </svg>
    <span
      class="link-card-host"
      :title="pane.href"
    >{{ host }}</span>
    <button
      v-if="pane.githubCli === 'connect'"
      type="button"
      class="link-card-open"
      :disabled="connecting"
      @click="connectGitHub"
    >
      {{ t('linkPreview.useGitHubCli') }}
    </button>
    <button
      v-if="pane.siteSignIn"
      type="button"
      class="link-card-open"
      @click="signIn"
    >
      {{ t('linkPreview.signInForPreview') }}
    </button>
    <button
      type="button"
      class="link-card-open"
      @click="openLink"
    >
      {{ t('linkPreview.open') }}
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
      >
        <path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M12 9.5v3.25c0 .41-.34.75-.75.75h-8a.75.75 0 0 1-.75-.75v-8c0-.41.34-.75.75-.75H6.5" />
      </svg>
    </button>
    <span
      v-if="pane.githubCli === 'unavailable'"
      class="link-card-note"
      role="status"
    >{{ t('linkPreview.githubCliUnavailable') }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { closeLinkPreviews, connectGitHubPreview, enterPane, leavePane, type LinkPreviewPane } from '@/services/linkPreview'

const props = defineProps<{ pane: LinkPreviewPane; index: number }>()

// Pixels kept clear between the card and the window edges or its link.
const MARGIN = 16
const GAP = 6
const WIDTH = 420

const { t } = useI18n()
const iconFailed = ref(false)
const connecting = ref(false)

const url = computed(() => new URL(props.pane.href))
const host = computed(() => url.value.host.replace(/^www\./, ''))
// The site's own icon; a site without one shows a globe instead.
const iconUrl = computed(() => `${url.value.origin}/favicon.ico`)
watch(() => props.pane.id, () => {
  iconFailed.value = false
})

// Below the link, starting at it, or above it when there is no room below.
const position = computed(() => {
  const { anchorRect } = props.pane
  const width = Math.min(WIDTH, window.innerWidth - 2 * MARGIN)
  const left = Math.min(Math.max(anchorRect.left, MARGIN), window.innerWidth - width - MARGIN)
  const roomBelow = window.innerHeight - anchorRect.bottom - GAP - MARGIN
  return {
    left: `${left}px`,
    width: `${width}px`,
    ...(roomBelow >= (props.pane.githubCli === 'unavailable' ? 84 : 48)
      ? { top: `${anchorRect.bottom + GAP}px` }
      : { bottom: `${window.innerHeight - anchorRect.top + GAP}px` })
  }
})

const openLink = (): void => {
  const { href } = props.pane
  closeLinkPreviews()
  void window.electron.shell.openExternal(href)
}

const signIn = (): void => {
  void window.electron.ipcRenderer.invoke('mt::link-preview::sign-in', props.pane.href)
    .then(opened => { if (opened) closeLinkPreviews() })
    .catch(() => {})
}

const connectGitHub = async(): Promise<void> => {
  connecting.value = true
  try {
    await connectGitHubPreview(props.pane)
  } finally {
    connecting.value = false
  }
}
</script>

<style scoped>
.link-card {
  position: fixed;
  z-index: 10003;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  box-sizing: border-box;
  padding: 10px 14px;
  color: var(--editorColor);
  font-size: 13px;
  background: var(--editorBgColor);
  border: 1px solid var(--editorColor10);
  border-radius: 8px;
  box-shadow: 0 8px 24px -12px rgba(0, 0, 0, 0.35);
}
.link-card-icon {
  flex: none;
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.2;
  opacity: 0.8;
}
.link-card-host {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--editorColor80);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.link-card-note {
  flex-basis: 100%;
  color: var(--editorColor80);
}
.link-card-open {
  display: flex;
  flex: none;
  gap: 6px;
  align-items: center;
  padding: 0;
  color: var(--themeColor);
  font: inherit;
  background: none;
  border: none;
  cursor: pointer;
}
.link-card-open:hover {
  text-decoration: underline;
}
.link-card-open:focus-visible {
  outline: 2px solid var(--themeColor);
  outline-offset: 2px;
  border-radius: 3px;
}
.link-card-open svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.3;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
