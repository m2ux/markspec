<template>
  <nav
    class="folder-rail"
    :class="{ 'is-right': onRight }"
    :aria-label="t('sideBar.folders.title')"
  >
    <ul class="folder-rail__list">
      <li
        v-for="(root, index) of roots"
        :key="root.key"
      >
        <icon-tooltip
          :content="folderLabel(root)"
          :placement="onRight ? 'left' : 'right'"
        >
          <button
            type="button"
            class="plain-button folder-rail__item"
            :class="{
              'is-active': root.key === activeRoot?.key,
              'is-pane-open': root.key === activeRoot?.key && showSideBar,
              'is-unavailable': root.status === 'unavailable',
              'is-pane-drop-target': !!draggedPane && paneDropTarget === root.key
            }"
            :style="{ '--folder-mix': gradientStop(index) }"
            :data-folder-key="root.key"
            :data-tab-drop-folder="root.status === 'ready' && root.key !== activeRoot?.key ? root.key : undefined"
            :aria-label="folderLabel(root)"
            :aria-current="root.key === activeRoot?.key ? 'true' : undefined"
            @click="selectFolder(root)"
            @contextmenu.prevent="openFolderMenu($event, root)"
            @keydown="handleKeydown($event, root)"
            @mouseenter="requestFlyout(root, true)"
            @mouseleave="requestFlyout(root, false)"
            @dragover="overPaneTarget($event, root)"
            @dragleave="leavePaneTarget($event, root)"
            @drop="dropPane($event, root)"
            @focus="requestFlyout(root, true)"
            @blur="requestFlyout(root, false)"
          >
            <span aria-hidden="true">{{ folderInitial(root) }}</span>
          </button>
        </icon-tooltip>
      </li>
    </ul>
    <div class="folder-rail__footer">
      <icon-tooltip
        :content="t('menu.file.addFolder')"
        :placement="onRight ? 'left' : 'right'"
      >
        <button
          type="button"
          class="plain-button folder-rail__action add-folder-button"
          :aria-label="t('menu.file.addFolder')"
          @click="projectStore.ASK_FOR_OPEN_PROJECT()"
        >
          <Plus aria-hidden="true" />
        </button>
      </icon-tooltip>
      <icon-tooltip
        :content="t('sideBar.icons.settings')"
        :placement="onRight ? 'left' : 'right'"
      >
        <button
          type="button"
          class="plain-button folder-rail__action settings-button"
          :aria-label="t('sideBar.icons.settings')"
          @click="projectStore.OPEN_SETTING_WINDOW()"
        >
          <Setting aria-hidden="true" />
        </button>
      </icon-tooltip>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { Plus, Setting } from '@element-plus/icons-vue'
import IconTooltip from '@/components/iconTooltip/index.vue'
import bus from '@/bus'
import { showRootContextMenu } from '@/contextMenu/sideBar'
import { useLayoutStore } from '@/store/layout'
import { usePreferencesStore } from '@/store/preferences'
import { usePaneStore } from '@/store/panes'
import { useProjectStore, type RootView } from '@/store/project'

const { t } = useI18n()
const projectStore = useProjectStore()
const layoutStore = useLayoutStore()
const paneStore = usePaneStore()
const { draggedPane } = storeToRefs(paneStore)
const paneDropTarget = ref<string | null>(null)
const { roots, activeRoot, clipboard } = storeToRefs(projectStore)
const { showSideBar, rightColumn } = storeToRefs(layoutStore)
const { sideBarPosition } = storeToRefs(usePreferencesStore())
const onRight = computed(() => sideBarPosition.value === 'right')

const canDropPane = (root: RootView): boolean => !!draggedPane.value &&
  draggedPane.value.root === activeRoot.value?.key && root.key !== draggedPane.value.root && root.status === 'ready'

const overPaneTarget = (event: DragEvent, root: RootView): void => {
  if (!canDropPane(root) || !event.dataTransfer?.types.includes('application/x-markspec-pane')) return
  event.preventDefault()
  event.stopPropagation()
  event.dataTransfer.dropEffect = 'move'
  paneDropTarget.value = root.key
}

const leavePaneTarget = (event: DragEvent, root: RootView): void => {
  if (paneDropTarget.value === root.key &&
    !(event.relatedTarget instanceof Node && (event.currentTarget as HTMLElement).contains(event.relatedTarget))) {
    paneDropTarget.value = null
  }
}

const dropPane = (event: DragEvent, root: RootView): void => {
  const source = draggedPane.value
  if (!source || !canDropPane(root) ||
    event.dataTransfer?.getData('application/x-markspec-pane') !== String(source.index)) return
  event.preventDefault()
  event.stopPropagation()
  paneDropTarget.value = null
  draggedPane.value = null
  paneStore.MOVE_PANE_TO_FOLDER(source.index, root.key)
}

const folderLabel = (root: RootView): string => {
  const label = projectStore.ROOT_LABEL(root)
  return root.status === 'unavailable' ? `${label} (${t('sideBar.tree.unavailableFolder')})` : label
}

// Skips leading punctuation, so ".config" shows "C".
const folderInitial = (root: RootView): string => {
  const name = root.tree.name
  const initial = name.match(/[\p{L}\p{N}]/u)?.[0] ?? [...name][0] ?? '?'
  return initial.toLocaleUpperCase()
}

/** Position along the theme's folder gradient, from the first icon (0%) to the last (100%). */
const gradientStop = (index: number): string => {
  const last = roots.value.length - 1
  return `${last > 0 ? (index / last) * 100 : 0}%`
}

const filesShown = (): boolean => showSideBar.value && rightColumn.value === 'files'

// Like Opera's sidebar, the active icon opens and closes the pane; another icon switches folders
// and always shows them.
const selectFolder = (root: RootView): void => {
  if (root.key === activeRoot.value?.key && filesShown()) {
    bus.emit('view:toggle-layout-entry', 'showSideBar')
    return
  }
  projectStore.SELECT_ROOT(root.key)
  if (!filesShown()) projectStore.SHOW_FILES()
}

// The collapsed pane previews the selected folder as a flyout; the pane ignores this while docked.
const requestFlyout = (root: RootView, open: boolean): void => {
  if (root.key === activeRoot.value?.key) bus.emit('SIDEBAR::flyout', open)
}

const openFolderMenu = (event: { clientX: number; clientY: number }, root: RootView): void => {
  projectStore.CHANGE_ACTIVE_ITEM(root.tree)
  showRootContextMenu(
    event,
    !!clipboard.value,
    root.status === 'ready',
    () => {
      void window.electron.ipcRenderer.invoke('mt::project-remove-root', root.key)
    },
    () => {
      void window.electron.ipcRenderer.invoke('mt::project-retry-root', root.key)
    }
  )
}

const handleKeydown = (event: KeyboardEvent, root: RootView): void => {
  if (event.key === 'Escape' && !showSideBar.value) {
    bus.emit('SIDEBAR::flyout', 'dismiss')
  } else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
    event.preventDefault()
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    openFolderMenu({ clientX: rect.right, clientY: rect.top }, root)
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const items = [...document.querySelectorAll<HTMLButtonElement>('.folder-rail__item')]
    const index = items.indexOf(event.currentTarget as HTMLButtonElement)
    const next = items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]
    next?.focus()
  }
}

// Folder changes move focus to the affected icon, or to Add Folder when none remain.
const focusFolder = (key: unknown): void => {
  const item =
    typeof key === 'string'
      ? document.querySelector<HTMLButtonElement>(`.folder-rail__item[data-folder-key="${CSS.escape(key)}"]`)
      : null
  if (item) item.focus()
  else document.querySelector<HTMLButtonElement>('.folder-rail .add-folder-button')?.focus()
}

onMounted(() => bus.on('SIDEBAR::focus-root', focusFolder))
onUnmounted(() => bus.off('SIDEBAR::focus-root', focusFolder))
</script>

<style scoped>
/* Like the file pane, the rail starts below the title bar. */
.folder-rail {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: var(--folder-rail-width);
  height: calc(100vh - var(--titleBarHeight));
  margin-top: var(--titleBarHeight);
  box-sizing: border-box;
  padding: 6px 0 8px;
  background: var(--sideBarBgColor);
  /* An inset shadow rather than a border, so the icons centre on the expand button above them. */
  box-shadow: inset -1px 0 var(--itemBgColor);
  user-select: none;
}

.folder-rail.is-right {
  box-shadow: inset 1px 0 var(--itemBgColor);
}

.folder-rail__list {
  flex: 1;
  min-height: 0;
  width: 100%;
  margin: 0;
  padding: 2px 0;
  list-style: none;
  overflow-y: auto;
  scrollbar-width: none;
}

.folder-rail__list > li {
  display: flex;
  justify-content: center;
  padding: 4px 0;
}

/* Text switches from dark to light where the icon colour's OKLCH lightness drops below 0.6. */
.folder-rail__item {
  --folder-color: color-mix(
    in oklch,
    var(--folderRailEndColor) var(--folder-mix),
    var(--folderRailStartColor)
  );
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border-radius: 8px;
  background: var(--folder-color);
  color: oklch(from var(--folder-color) calc(0.22 + 0.76 * clamp(0, (0.6 - l) * 1000, 1)) 0.02 h);
  font-size: 15px;
  font-weight: 600;
  line-height: 1;
  opacity: 0.72;
  cursor: pointer;
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}

.folder-rail__item:hover,
.folder-rail__item:focus-visible,
.folder-rail__item.is-active {
  opacity: 1;
}

.folder-rail__item:focus-visible,
.folder-rail__item.is-tab-drop-target,
.folder-rail__item.is-pane-drop-target {
  outline: 2px solid var(--focusColor);
  outline-offset: 2px;
}

.folder-rail__item > :deep(.gu-transit) {
  display: none;
}

/* The ring shows the file pane is open on this folder; the edge marker alone shows the
   selected folder while the pane is collapsed. */
.folder-rail__item.is-pane-open {
  box-shadow: 0 0 0 2px var(--sideBarBgColor), 0 0 0 4px var(--folder-color);
}

/* The edge marker sits on the window edge, like the selected tab in Opera's sidebar. */
.folder-rail__item.is-active::before {
  content: '';
  position: absolute;
  top: 6px;
  bottom: 6px;
  left: -8px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--folder-color);
}

.is-right .folder-rail__item.is-active::before {
  left: auto;
  right: -8px;
  border-radius: 3px 0 0 3px;
}

.folder-rail__item.is-unavailable {
  filter: grayscale(1);
}

.folder-rail__footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding-top: 8px;
}

.folder-rail__action {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 6px;
  color: var(--sideBarIconColor);
}

.folder-rail__action:hover {
  background: var(--sideBarItemHoverBgColor);
}

.folder-rail__action svg {
  width: 18px;
  height: 18px;
}

@media (prefers-reduced-motion: reduce) {
  .folder-rail__item {
    transition: none;
  }
}
</style>
