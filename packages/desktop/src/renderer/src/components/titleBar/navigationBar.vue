<template>
  <div
    class="navigation-bar title-no-drag"
    role="toolbar"
    :aria-label="t('titleBar.navigation')"
  >
    <icon-tooltip :content="sidebarLabel">
      <button
        type="button"
        class="title-bar-button"
        :aria-label="sidebarLabel"
        :aria-pressed="showSideBar"
        @click.stop="toggleSidebar"
      >
        <el-icon :size="15">
          <Fold v-if="showSideBar" />
          <Expand v-else />
        </el-icon>
      </button>
    </icon-tooltip>
    <icon-tooltip :content="tabBarLabel">
      <button
        type="button"
        class="title-bar-button"
        :aria-label="tabBarLabel"
        :aria-pressed="showTabBar"
        @click.stop="toggleTabBar"
      >
        <svg
          class="title-bar-line-icon"
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <path d="M1.5 13.5v-10h5l1 2h7v8z M7.5 5.5h-6" />
        </svg>
      </button>
    </icon-tooltip>

    <span
      class="navigation-bar__separator"
      aria-hidden="true"
    />

    <icon-tooltip :content="backLabel">
      <button
        type="button"
        class="title-bar-button"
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
        class="title-bar-button"
        :aria-label="forwardLabel"
        :disabled="!canGoForward"
        @click.stop="goForward"
      >
        <el-icon :size="14">
          <Right />
        </el-icon>
      </button>
    </icon-tooltip>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { Back, Expand, Fold, Right } from '@element-plus/icons-vue'
import IconTooltip from '@/components/iconTooltip/index.vue'
import bus from '@/bus'
import { isMac } from '@/util'
import { useCommandCenterStore } from '@/store/commandCenter'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { canGoBack, canGoForward, goBack, goForward } from '@/services/navigationHistory'

const { t } = useI18n()
const editorStore = useEditorStore()
const { currentFile } = storeToRefs(editorStore)
const { showSideBar, showTabBar } = storeToRefs(useLayoutStore())
const commandCenter = useCommandCenterStore()

const reading = computed(() => !!currentFile.value?.readOnly)

const withShortcut = (label: string, commandId: string): string => {
  const accelerator = commandCenter.getAccelerator(commandId)
  return accelerator ? `${label} (${accelerator})` : label
}

const sidebarLabel = computed(() => withShortcut(t('menu.view.toggleSidebar'), 'view.toggle-sidebar'))
const tabBarLabel = computed(() => withShortcut(t('commands.view.toggleTabbar'), 'view.toggle-tabbar'))

const BACK_SHORTCUT = isMac ? '⌘[' : 'Alt+←'
const FORWARD_SHORTCUT = isMac ? '⌘]' : 'Alt+→'
const backLabel = computed(() => `${t('titleBar.navigateBack')} (${BACK_SHORTCUT})`)
const forwardLabel = computed(() => `${t('titleBar.navigateForward')} (${FORWARD_SHORTCUT})`)

const toggleSidebar = (): void => {
  bus.emit('view:toggle-layout-entry', 'showSideBar')
}

const toggleTabBar = (): void => {
  bus.emit('view:toggle-layout-entry', 'showTabBar')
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
</style>

<style scoped src="./titleBarButton.css"></style>
