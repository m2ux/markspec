<template>
  <div
    class="editor-tabs"
    :class="{ 'is-pane-bar': pane !== undefined }"
  >
    <button
      v-if="canDragPane"
      class="plain-button pane-drag-handle"
      type="button"
      draggable="true"
      :aria-label="t('editor.tabs.dragPane')"
      :title="t('editor.tabs.dragPane')"
      @click="paneStore.FOCUS_PANE(props.pane ?? 0)"
      @dragstart="dragPane"
      @dragend="paneStore.draggedPane = null"
    >
      <Rank aria-hidden="true" />
    </button>
    <div
      ref="tabContainer"
      class="scrollable-tabs"
    >
      <ul
        ref="tabDropContainer"
        class="tabs-container"
        :data-pane="pane"
      >
        <li
          v-for="file of barTabs"
          :key="file.id"
          :title="file.pathname"
          :aria-label="
            file.isPreview ? t('editor.tabs.preview', { name: file.filename }) : file.filename
          "
          :class="{
            active: activeId === file.id,
            preview: file.isPreview,
            unsaved: !file.isSaved
          }"
          :data-id="file.id"
          @click.stop="selectFile(file)"
          @click.middle.stop.prevent="removeFileInTab(file)"
          @contextmenu.prevent="handleContextMenu($event, file)"
        >
          <el-icon
            v-if="file.readOnly"
            class="reading-lock"
            :title="t('readingMode.title')"
            :aria-label="t('readingMode.title')"
          >
            <Lock />
          </el-icon>
          <span>{{ file.filename }}</span>
          <span class="unsaved-dot" />
          <button
            type="button"
            class="plain-button close-icon"
            :aria-label="t('editor.tabs.close', { name: file.filename })"
            @click.stop="removeFileInTab(file)"
          >
            <el-icon :size="12">
              <Close />
            </el-icon>
          </button>
        </li>
      </ul>
    </div>
    <icon-tooltip :content="t('menu.file.newTab')">
      <button
        type="button"
        class="plain-button new-file"
        :aria-label="t('menu.file.newTab')"
        @click.stop="newFile()"
      >
        <el-icon :size="16">
          <Plus />
        </el-icon>
      </button>
    </icon-tooltip>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { usePaneStore } from '@/store/panes'
import { storeToRefs } from 'pinia'
import { useTabReorder } from '../useTabReorder'
import { Plus, Close, Lock, Rank } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import IconTooltip from '@/components/iconTooltip/index.vue'
import { showContextMenu } from '../../contextMenu/tabs'
import type { IFileState } from '@shared/types/files'
import { useProjectStore } from '@/store/project'

// In a split window each pane has its own bar, listing the tabs that belong to that pane.
const props = defineProps<{ pane?: number }>()

const { t } = useI18n()
const editorStore = useEditorStore()
const paneStore = usePaneStore()
const projectStore = useProjectStore()

const { currentFile, folderTabs } = storeToRefs(editorStore)
const { paneDocumentIds, splitPreview } = storeToRefs(useLayoutStore())

const barTabs = computed(() =>
  props.pane === undefined ? folderTabs.value : editorStore.tabsInPane(props.pane)
)
const activeId = computed(() =>
  props.pane === undefined ? currentFile.value?.id : paneDocumentIds.value[props.pane]
)

const canDragPane = computed(() => !!projectStore.activeRoot && !splitPreview.value && barTabs.value.length > 0 &&
  projectStore.availableRoots.some((root) => root.key !== projectStore.activeRoot?.key))

const dragPane = (event: DragEvent): void => {
  const root = projectStore.activeRoot?.key
  if (!root || !event.dataTransfer || !canDragPane.value) {
    event.preventDefault()
    return
  }
  paneStore.draggedPane = { index: props.pane ?? 0, root }
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('application/x-markspec-pane', String(props.pane ?? 0))
}

const tabContainer = ref<HTMLElement | null>(null)
const tabDropContainer = ref<HTMLElement | null>(null)
useTabReorder(tabDropContainer, tabContainer, 'horizontal', props.pane === undefined ? undefined : 'panes')

const selectFile = (file: IFileState) => {
  if (props.pane !== undefined) paneStore.SELECT_TAB(props.pane, file.id)
  else if (file.id !== currentFile.value?.id) editorStore.UPDATE_CURRENT_FILE(file)
}

const removeFileInTab = (file: IFileState) => {
  editorStore.CLOSE_TAB(file)
}

const newFile = () => {
  if (props.pane !== undefined) paneStore.TARGET_NEXT_DOCUMENT(props.pane)
  editorStore.NEW_UNTITLED_TAB({})
}

// Keep the active tab visible when the selection changes by something other
// than a direct click on a visible tab (keyboard cycle, switch-by-index, open
// from the sidebar): the strip has `overflow: hidden` and only scrolls on the
// wheel, so an off-screen tab would otherwise stay hidden (#3958).
const scrollActiveTabIntoView = () => {
  const container = tabContainer.value
  if (!container) return
  const activeTab = container.querySelector<HTMLElement>('li.active')
  if (!activeTab) return

  const containerRect = container.getBoundingClientRect()
  const tabRect = activeTab.getBoundingClientRect()
  if (tabRect.left < containerRect.left) {
    container.scrollLeft -= containerRect.left - tabRect.left
  } else if (tabRect.right > containerRect.right) {
    container.scrollLeft += tabRect.right - containerRect.right
  }
}

const handleTabScroll = (event: WheelEvent) => {
  // Use mouse wheel value first but prioritize X value more (e.g. touchpad input).
  let delta = event.deltaY
  if (event.deltaX !== 0) {
    delta = event.deltaX
  }

  const tabsEl = tabContainer.value
  if (!tabsEl) return
  const newLeft = Math.max(0, Math.min(tabsEl.scrollLeft + delta, tabsEl.scrollWidth))
  tabsEl.scrollLeft = newLeft
}

const handleContextMenu = (event: MouseEvent, tab: IFileState) => {
  if (tab.id) {
    showContextMenu(event, tab)
  }
}

watch(
  activeId,
  () => {
    nextTick(scrollActiveTabIntoView)
  }
)

onMounted(() => {
  tabContainer.value?.addEventListener('wheel', handleTabScroll)
})

onBeforeUnmount(() => {
  tabContainer.value?.removeEventListener('wheel', handleTabScroll)
})
</script>

<style scoped>
.pane-drag-handle {
  display: grid;
  flex: 0 0 26px;
  place-items: center;
  color: var(--editorColor);
  cursor: grab;
}

.pane-drag-handle > svg {
  width: 14px;
  height: 14px;
}

.reading-lock {
  margin-inline-end: 6px;
  flex-shrink: 0;
}

/* Padding widens the hit area and keeps the inset focus ring off the glyph. */
.close-icon {
  padding: 2px;
  border-radius: 4px;
  transition:
    opacity 0.15s ease-in-out,
    background-color 0.15s ease-in-out;
}

.close-icon:hover {
  color: var(--focusColor);
  background-color: var(--floatHoverColor);
}

.editor-tabs {
  position: relative;
  display: flex;
  flex-direction: row;
  height: 28px;
  user-select: none;
  box-shadow: 0px 0px 9px 2px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  &:hover > .new-file {
    opacity: 1 !important;
  }
}
.scrollable-tabs {
  flex: 0 1 auto;
  height: 28px;
  overflow: hidden;
}
/* A pane's tab list fills its bar, so a tab can be dropped onto a bar with no tabs. */
.is-pane-bar > .scrollable-tabs {
  display: flex;
  flex: 1 1 auto;
}
.is-pane-bar .tabs-container {
  flex: 1 0 auto;
}
.tabs-container {
  min-width: min-content;
  list-style: none;
  margin: 0;
  padding: 0;
  height: 28px;
  position: relative;
  display: flex;
  flex-direction: row;
  overflow-y: hidden;
  z-index: 2;
  &::-webkit-scrollbar:horizontal {
    display: none;
  }
  & > li {
    transition: all 0.15s ease-in-out;
    position: relative;
    padding: 0 28px 0 8px;
    cursor: pointer;
    color: var(--editorColor50);
    font-size: 12px;
    line-height: 28px;
    height: 28px;
    max-width: 280px;
    display: flex;
    align-items: center;
    &[aria-grabbed='true'] {
      color: var(--editorColor30) !important;
    }
    & > .close-icon {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 20px;
      height: 20px;
      margin: 0;
      box-sizing: border-box;
      opacity: 0;
    }
    &:focus {
      outline: none;
    }
    &:hover {
      background: var(--floatBgColor) !important;
    }
    &:hover > .close-icon,
    & > .close-icon:focus-visible {
      opacity: 1;
    }
    & > span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    & > .unsaved-dot {
      display: none;
      position: absolute;
      top: 11px;
      right: 11px;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--themeColor);
      flex-shrink: 0;
    }
  }
  & > li.unsaved {
    & > .close-icon {
      opacity: 0;
    }
    & > .unsaved-dot {
      display: block;
    }
    &:has(> .close-icon:hover) > .close-icon,
    & > .close-icon:focus-visible {
      opacity: 1;
    }
    &:has(> .close-icon:hover) > .unsaved-dot,
    &:focus-within > .unsaved-dot {
      visibility: hidden;
    }
  }
  & > li.active {
    background: var(--itemBgColor);
    z-index: 3;
    &:after {
      content: '';
      position: absolute;
      left: 0;
      bottom: 0;
      right: 0;
      height: 2px;
      background: var(--themeColor);
    }
  }
  & > li.preview > span {
    font-style: italic;
  }
}
.editor-tabs > .new-file {
  flex: 0 0 28px;
  width: 28px;
  height: 28px;
  border-right: none;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: space-around;
  cursor: pointer;
  color: var(--editorColor50);
  opacity: 0;
  &.always-visible,
  &:focus-visible {
    opacity: 1;
  }
}

.editor-tabs > .new-file:hover {
  transition: all 0.15s ease-in-out;
  & > svg {
    fill: var(--focusColor);
  }
}

</style>
