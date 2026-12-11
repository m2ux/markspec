<template>
  <nav
    class="folder-rail"
    :class="{ 'is-right': onRight }"
    :aria-label="t('sideBar.folders.title')"
  >
    <ul
      v-for="section in railSections"
      :key="section.id"
      class="folder-rail__list"
      :class="{ 'folder-rail__list--bundles': section.id === 'bundles' }"
    >
      <li
        v-for="({ root, isHome, key }, index) of section.folders"
        :key="isHome ? 'home' : key"
        :class="{ 'folder-rail__home': isHome }"
      >
        <icon-tooltip
          :content="folderLabel(root, isHome)"
          :placement="onRight ? 'left' : 'right'"
        >
          <button
            type="button"
            class="plain-button folder-rail__button"
            :class="{
              'folder-rail__item': root,
              'is-active': root && root.key === activeRoot?.key,
              'is-pane-open': root && root.key === activeRoot?.key && showSideBar,
              'is-unavailable': root?.status === 'unavailable',
              'is-pane-drop-target': !!draggedPane && paneDropTarget === root?.key
            }"
            :style="{ '--folder-mix': gradientStop(section.offset + index) }"
            :data-folder-key="root?.key"
            :data-tab-drop-folder="root?.status === 'ready' && root.key !== activeRoot?.key ? root.key : undefined"
            :aria-label="folderLabel(root, isHome)"
            :aria-current="root && root.key === activeRoot?.key ? 'true' : undefined"
            @click="selectFolder(root)"
            @contextmenu.prevent="openFolderMenu($event, root, isHome)"
            @keydown="handleKeydown($event, root, isHome)"
            @mouseenter="requestFlyout(root, true)"
            @mouseleave="requestFlyout(root, false)"
            @dragover="root && overPaneTarget($event, root)"
            @dragleave="root && leavePaneTarget($event, root)"
            @drop="root && dropPane($event, root)"
            @focus="requestFlyout(root, true)"
            @blur="requestFlyout(root, false)"
          >
            <el-icon
              v-if="isHome"
              :size="18"
              aria-hidden="true"
            >
              <House />
            </el-icon>
            <span
              v-else-if="root"
              aria-hidden="true"
            >{{ folderInitial(root) }}</span>
            <span
              v-if="root && bundleReadyFolder?.folder === root.key"
              :key="bundleReadyFolder.startedAt"
              class="folder-rail__bundle-ready"
              aria-hidden="true"
              @animationend="clearBundleReady"
            />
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
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { House, Plus, Setting } from '@element-plus/icons-vue'
import IconTooltip from '@/components/iconTooltip/index.vue'
import bus from '@/bus'
import { showHomeContextMenu, showRootContextMenu, type SidebarMenuTrigger } from '@/contextMenu/sideBar'
import { useLayoutStore } from '@/store/layout'
import { usePreferencesStore } from '@/store/preferences'
import { PANE_DRAG_TYPE, usePaneStore } from '@/store/panes'
import { useProjectStore, type RootView } from '@/store/project'
import notice from '@/services/notification'
import { bundleReadyFolder } from '@/services/bundlePreview'
import { BUNDLE_FOLDER_SUFFIX } from '@shared/types/bundles'

const { t } = useI18n()
const projectStore = useProjectStore()
const layoutStore = useLayoutStore()
const paneStore = usePaneStore()
const { draggedPane } = storeToRefs(paneStore)
const paneDropTarget = ref<string | null>(null)
const { roots, activeRoot, clipboard } = storeToRefs(projectStore)
const { showSideBar, rightColumn } = storeToRefs(layoutStore)
const {
  sideBarPosition, folderRailHomeDirectory, previousFolderRailHomeDirectory, showHiddenSidebarFiles
} = storeToRefs(usePreferencesStore())
const onRight = computed(() => sideBarPosition.value === 'right')
const clearBundleReady = (): void => { bundleReadyFolder.value = undefined }

const canDropPane = (root: RootView): boolean => !!draggedPane.value &&
  draggedPane.value.root === activeRoot.value?.key && root.key !== draggedPane.value.root && root.status === 'ready'

const overPaneTarget = (event: DragEvent, root: RootView): void => {
  if (!canDropPane(root) || !event.dataTransfer?.types.includes(PANE_DRAG_TYPE)) return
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
    event.dataTransfer?.getData(PANE_DRAG_TYPE) !== String(source.index)) return
  event.preventDefault()
  event.stopPropagation()
  paneDropTarget.value = null
  draggedPane.value = null
  paneStore.MOVE_PANE_TO_FOLDER(source.index, root.key)
}

const homeDirectory = computed(() =>
  window.path.isAbsolute(folderRailHomeDirectory.value) ? folderRailHomeDirectory.value : window.electron.paths.home
)
const railSections = computed(() => {
  const pathname = homeDirectory.value
  const home = pathname ? roots.value.find(root => window.fileUtils.isSamePathSync(root.key, pathname)) : undefined
  const previous = previousFolderRailHomeDirectory.value
  const previousPath = previous === '' ? window.electron.paths.home : previous
  const folders: Array<{ key: string; root: RootView | undefined; isHome: boolean }> =
    pathname ? [{ key: pathname, root: home, isHome: true }] : []
  const bundles: typeof folders = []
  for (const root of roots.value) {
    if (root === home || root.homeShortcut ||
      (root.homeShortcut !== false && previousPath && window.fileUtils.isSamePathSync(root.key, previousPath))) continue
    const section = window.path.basename(root.key).endsWith(BUNDLE_FOLDER_SUFFIX) ? bundles : folders
    section.push({ key: root.key, root, isHome: false })
  }
  const sections = [{ id: 'folders', folders, offset: 0 }]
  if (bundles.length) sections.push({ id: 'bundles', folders: bundles, offset: folders.length })
  return sections
})

const folderLabel = (root: RootView | undefined, isHome: boolean): string => {
  const label = isHome || !root ? t('sideBar.folders.home') : projectStore.ROOT_LABEL(root)
  return root?.status === 'unavailable' ? `${label} (${t('sideBar.tree.unavailableFolder')})` : label
}

// Skips leading punctuation, so ".config" shows "C".
const folderInitial = (root: RootView): string => {
  const name = root.tree.name
  const initial = name.match(/[\p{L}\p{N}]/u)?.[0] ?? [...name][0] ?? '?'
  return initial.toLocaleUpperCase()
}

/** Position along the theme's folder gradient, from the first icon (0%) to the last (100%). */
const gradientStop = (index: number): string => {
  const last = railSections.value.reduce((count, section) => count + section.folders.length, 0) - 1
  return `${last > 0 ? (index / last) * 100 : 0}%`
}

const filesShown = (): boolean => showSideBar.value && rightColumn.value === 'files'

// Like Opera's sidebar, the active icon opens and closes the pane; another icon switches folders
// and always shows them.
const selectFolder = (root: RootView | undefined): void => {
  if (!root) {
    window.electron.ipcRenderer.send('mt::project-open-home')
    return
  }
  if (root.key === activeRoot.value?.key && filesShown()) {
    bus.emit('view:toggle-layout-entry', 'showSideBar')
    return
  }
  projectStore.SELECT_ROOT(root.key)
  if (!filesShown()) projectStore.SHOW_FILES()
}

// The collapsed pane previews the selected folder as a flyout; the pane ignores this while docked.
const requestFlyout = (root: RootView | undefined, open: boolean): void => {
  if (root && root.key === activeRoot.value?.key) bus.emit('SIDEBAR::flyout', open)
}

const toggleHiddenFiles = async(): Promise<void> => {
  const result = await window.electron.ipcRenderer.invoke('mt::preferences::update', {
    showHiddenSidebarFiles: !showHiddenSidebarFiles.value
  }).catch(() => null)
  if (result?.status !== 'persisted') {
    await notice.notify({
      title: t('contextMenu.sideBar.showHiddenFiles'),
      message: t('preferences.general.recovery.failure'),
      type: 'error'
    })
  }
}

const openFolderMenu = (event: SidebarMenuTrigger, root: RootView | undefined, isHome: boolean): void => {
  const hiddenFiles = { checked: showHiddenSidebarFiles.value, toggle: () => { void toggleHiddenFiles() } }
  const home = isHome ? {
    resetEnabled: !!folderRailHomeDirectory.value,
    previousEnabled: previousFolderRailHomeDirectory.value !== null
  } : undefined
  if (!root) {
    if (home) showHomeContextMenu(event, home, hiddenFiles)
    return
  }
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
    },
    { hiddenFiles, home }
  )
}

const handleKeydown = (event: KeyboardEvent, root: RootView | undefined, isHome: boolean): void => {
  if (event.key === 'Escape' && !showSideBar.value) {
    bus.emit('SIDEBAR::flyout', 'dismiss')
  } else if ((root || isHome) && (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) {
    event.preventDefault()
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    openFolderMenu({ clientX: rect.right, clientY: rect.top }, root, isHome)
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const items = [...document.querySelectorAll<HTMLButtonElement>('.folder-rail__button')]
    const index = items.indexOf(event.currentTarget as HTMLButtonElement)
    const next = items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]
    next?.focus()
  }
}

const folderButton = (key: string) =>
  document.querySelector<HTMLButtonElement>(`.folder-rail__item[data-folder-key="${CSS.escape(key)}"]`)

watch(bundleReadyFolder, ready => {
  if (ready) folderButton(ready.folder)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}, { flush: 'post' })

// Folder changes move focus to the affected icon, or to Add Folder when none remain.
const focusFolder = (key: unknown): void => {
  const item = typeof key === 'string' ? folderButton(key) : null
  if (item) item.focus()
  else document.querySelector<HTMLButtonElement>('.folder-rail .add-folder-button')?.focus()
}

onMounted(() => bus.on('SIDEBAR::focus-root', focusFolder))
onUnmounted(() => bus.off('SIDEBAR::focus-root', focusFolder))
</script>

<style scoped>
/* Like the file pane, the rail starts below the title bar. */
.folder-rail {
  position: relative;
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
  user-select: none;
}

/* The divider overlays the sticky Home row and keeps the rail's content centered. */
.folder-rail::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  box-shadow: inset -1px 0 var(--itemBgColor);
  pointer-events: none;
}

.folder-rail.is-right::after {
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

.folder-rail__list--bundles {
  flex: 0 1 auto;
  max-height: 50%;
}

.folder-rail__list > li {
  display: flex;
  justify-content: center;
  padding: 4px 0;
}

.folder-rail__home {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--sideBarBgColor);
}

/* Text switches from dark to light where the icon colour's OKLCH lightness drops below 0.6. */
.folder-rail__button {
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

.folder-rail__button:hover,
.folder-rail__button:focus-visible,
.folder-rail__button.is-active {
  opacity: 1;
}

.folder-rail__button:focus-visible,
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
.folder-rail__button.is-pane-open {
  box-shadow: 0 0 0 2px var(--sideBarBgColor), 0 0 0 4px var(--folder-color);
}

/* The edge marker sits on the window edge, like the selected tab in Opera's sidebar. */
.folder-rail__button.is-active::before {
  content: '';
  position: absolute;
  top: 6px;
  bottom: 6px;
  left: -8px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--folder-color);
}

.is-right .folder-rail__button.is-active::before {
  left: auto;
  right: -8px;
  border-radius: 3px 0 0 3px;
}

.folder-rail__button.is-unavailable {
  filter: grayscale(1);
}

.folder-rail__bundle-ready {
  position: absolute;
  inset: -3px;
  border: 2px solid var(--focusColor);
  border-radius: 10px;
  pointer-events: none;
  animation: bundle-ready-blink 0.65s ease-in-out 3;
}

@keyframes bundle-ready-blink {
  50% { opacity: 0; }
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
  .folder-rail__button {
    transition: none;
  }
  .folder-rail__bundle-ready {
    animation-name: bundle-ready-highlight;
  }
}

@keyframes bundle-ready-highlight {
  to { opacity: 1; }
}
</style>
