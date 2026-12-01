<template>
  <div
    class="navigation-bar title-no-drag"
    role="toolbar"
    :aria-label="t('titleBar.navigation')"
  >
    <icon-tooltip :content="withShortcut(t('menu.view.toggleSidebar'), 'view.toggle-sidebar')">
      <button
        type="button"
        class="navigation-bar__button"
        :aria-label="t('menu.view.toggleSidebar')"
        :aria-pressed="showSideBar"
        @click.stop="toggleSidebar"
      >
        <el-icon :size="15">
          <Fold v-if="showSideBar" />
          <Expand v-else />
        </el-icon>
      </button>
    </icon-tooltip>

    <span
      class="navigation-bar__separator"
      aria-hidden="true"
    />

    <icon-tooltip :content="backLabel">
      <button
        type="button"
        class="navigation-bar__button"
        :aria-label="backLabel"
        :disabled="!canGoBack"
        @click.stop="goBack"
      >
        <el-icon :size="14">
          <Back />
        </el-icon>
      </button>
    </icon-tooltip>
    <icon-tooltip :content="forwardLabel">
      <button
        type="button"
        class="navigation-bar__button"
        :aria-label="forwardLabel"
        :disabled="!canGoForward"
        @click.stop="goForward"
      >
        <el-icon :size="14">
          <Right />
        </el-icon>
      </button>
    </icon-tooltip>

    <span
      class="navigation-bar__separator"
      aria-hidden="true"
    />

    <icon-tooltip :content="withShortcut(t('readingMode.title'), 'view.read-only-mode')">
      <button
        type="button"
        class="navigation-bar__button"
        :aria-label="t('readingMode.title')"
        :aria-pressed="reading"
        :disabled="!currentFile || currentFile.modeChanging"
        @click.stop="toggleReading"
      >
        <el-icon :size="15">
          <Reading />
        </el-icon>
      </button>
    </icon-tooltip>
    <icon-tooltip :content="withShortcut(t('menu.view.sourceCodeMode'), 'view.source-code-mode')">
      <button
        type="button"
        class="navigation-bar__button"
        :aria-label="t('menu.view.sourceCodeMode')"
        :aria-pressed="sourceMode"
        :disabled="!currentFile || currentFile.modeChanging"
        @click.stop="toggleSource"
      >
        <svg
          class="navigation-bar__code-icon"
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <path d="M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4" />
        </svg>
      </button>
    </icon-tooltip>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { Back, Expand, Fold, Reading, Right } from '@element-plus/icons-vue'
import IconTooltip from '@/components/iconTooltip/index.vue'
import bus from '@/bus'
import { isMac } from '@/util'
import { useCommandCenterStore } from '@/store/commandCenter'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { usePreferencesStore } from '@/store/preferences'
import { canGoBack, canGoForward, goBack, goForward } from '@/services/navigationHistory'

const { t } = useI18n()
const editorStore = useEditorStore()
const { currentFile } = storeToRefs(editorStore)
const { showSideBar } = storeToRefs(useLayoutStore())
const { sourceCode } = storeToRefs(usePreferencesStore())
const commandCenter = useCommandCenterStore()

const reading = computed(() => !!currentFile.value?.readOnly)
// Source mode stays switched on while reading, but the document is not shown as source.
const sourceMode = computed(() => sourceCode.value && !reading.value)

const withShortcut = (label: string, commandId: string): string => {
  const accelerator = commandCenter.getAccelerator(commandId)
  return accelerator ? `${label} (${accelerator})` : label
}

const BACK_SHORTCUT = isMac ? '⌘[' : 'Alt+←'
const FORWARD_SHORTCUT = isMac ? '⌘]' : 'Alt+→'
const backLabel = computed(() => `${t('titleBar.navigateBack')} (${BACK_SHORTCUT})`)
const forwardLabel = computed(() => `${t('titleBar.navigateForward')} (${FORWARD_SHORTCUT})`)

const toggleSidebar = (): void => {
  bus.emit('view:toggle-layout-entry', 'showSideBar')
}

const toggleSourceEntry = (): void => {
  bus.emit('view:toggle-view-entry', 'sourceCode')
}

const toggleReading = (): void => {
  const file = currentFile.value
  if (file) void editorStore.SET_READ_ONLY(file.id, !file.readOnly)
}

// Leaving reading mode already returns to source mode when it is switched on.
const toggleSource = async(): Promise<void> => {
  const file = currentFile.value
  if (!file) return
  if (!file.readOnly) {
    toggleSourceEntry()
    return
  }
  await editorStore.SET_READ_ONLY(file.id, false)
  if (!sourceCode.value) toggleSourceEntry()
}

// History shortcuts are reading-mode only so they never take keys from editing.
const directionForKey = (event: KeyboardEvent): 'back' | 'forward' | null => {
  const back = isMac ? event.metaKey && event.key === '[' : event.altKey && event.key === 'ArrowLeft'
  const forward = isMac ? event.metaKey && event.key === ']' : event.altKey && event.key === 'ArrowRight'
  return back ? 'back' : forward ? 'forward' : null
}

// MouseEvent.button 3 and 4 are the side "back" and "forward" buttons.
const MOUSE_BACK = 3
const MOUSE_FORWARD = 4

const onKeydown = (event: KeyboardEvent): void => {
  const direction = reading.value ? directionForKey(event) : null
  if (!direction) return
  event.preventDefault()
  if (direction === 'back') goBack()
  else goForward()
}

const onMouseUp = (event: MouseEvent): void => {
  if (!reading.value) return
  if (event.button === MOUSE_BACK) {
    event.preventDefault()
    goBack()
  } else if (event.button === MOUSE_FORWARD) {
    event.preventDefault()
    goForward()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('mouseup', onMouseUp)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('mouseup', onMouseUp)
})
</script>

<style scoped>
.navigation-bar {
  -webkit-app-region: no-drag;
  display: flex;
  align-items: center;
  gap: 2px;
  height: 100%;
}

.navigation-bar__separator {
  width: 1px;
  height: 14px;
  margin: 0 4px;
  background: var(--editorColor10);
}

.navigation-bar__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--editorColor50);
  cursor: pointer;
}

.navigation-bar__button:hover:not(:disabled),
.navigation-bar__button:focus-visible {
  background: var(--floatHoverColor);
  color: var(--editorColor);
}

.navigation-bar__button[aria-pressed='true'] {
  background: var(--editorColor10);
  color: var(--themeColor);
}

.navigation-bar__button:disabled {
  opacity: 0.35;
  cursor: default;
}

.navigation-bar__code-icon {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
