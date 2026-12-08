<template>
  <div class="tree-view">
    <div
      ref="treeWrapper"
      class="project-trees tree-wrapper"
      :aria-busy="movingTreeItem"
      :class="{ 'no-project': !roots.length }"
      tabindex="0"
      @mousedown="handleTreeMouseDown"
      @click="handleTreeClick"
      @focusout="handleTreeFocusOut"
      @keydown="handleTreeKeydown"
    >
      <!-- The rail names the folder, so the tree starts at its contents. The contents
           element stands in for the folder row as a drop target and reveal anchor. -->
      <div
        v-for="root in shownRoots"
        :key="root.key"
        class="project-tree"
        :data-tree-root="root.key"
      >
        <div
          :ref="el => registerRootRow(root, el as HTMLElement | null)"
          class="tree-contents"
          :data-tree-path="root.tree.pathname"
          data-tree-directory="true"
          :title="root.error || undefined"
        >
          <div
            v-if="root.status !== 'ready'"
            class="root-status"
            role="status"
          >
            {{
              t(
                root.status === 'loading'
                  ? 'sideBar.tree.loadingFolder'
                  : 'sideBar.tree.unavailableFolder'
              )
            }}
          </div>
          <folder
            v-for="folder of root.tree.folders.filter(projectStore.IS_TREE_ENTRY_VISIBLE)"
            :key="folder.id"
            :folder="folder"
            :depth="depth"
          />
          <input
            v-if="createCacheDirname === root.pathname"
            :ref="
              (el) => {
                if (el) input = el as HTMLInputElement
              }
            "
            v-model="nameInputValue"
            type="text"
            class="new-input"
            :style="{ 'margin-left': `${depth * 5 + 15}px` }"
            @keypress.enter="handleInputEnter"
          >
          <file
            v-for="file of root.tree.files.filter(projectStore.IS_TREE_ENTRY_VISIBLE)"
            :key="file.id"
            :file="file"
            :depth="depth"
          />
          <div
            v-if="
              root.status === 'ready' &&
                !root.tree.files.some(projectStore.IS_TREE_ENTRY_VISIBLE) &&
                !root.tree.folders.some(projectStore.IS_TREE_ENTRY_VISIBLE) &&
                createCacheDirname !== root.pathname
            "
            class="empty-project"
          >
            <span>{{ t('sideBar.tree.emptyProject') }}</span>
            <div class="centered-group">
              <button
                class="button-primary"
                @click.stop="createFile(root)"
              >
                {{ t('sideBar.tree.createFile') }}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div
        v-if="!roots.length"
        class="open-project"
      >
        <div class="centered-group">
          <el-button
            text
            bg
            type="primary"
            @click="projectStore.ASK_FOR_OPEN_PROJECT()"
          >
            {{ t('sideBar.tree.openFolder') }}
          </el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, provide, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { storeToRefs } from 'pinia'
import { useProjectStore } from '@/store/project'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { usePreferencesStore } from '@/store/preferences'
import Folder from './treeFolder.vue'
import File from './treeFile.vue'
import { useTreeDragDrop } from './useTreeDragDrop'
import bus from '../../bus'
import type { RootView } from '@/store/project'
import { useI18n } from 'vue-i18n'
import { PATH_SEPARATOR } from '@/config'
import { isMac } from '@/util'
import { computeRevealScrollTop } from '@/util/revealTreeRow'
import {
  isEditableTarget,
  isInsideTreeScope,
  isNameInput,
  keepsSidebarSelection,
  shouldTrashSelection
} from './trashKey'
import { shouldRenameSelection } from './renameKey'
import { TREE_ROW_REGISTRY_KEY, toRowKey, type TreeRowRegistry } from './rowRegistry'

const { t } = useI18n()

const depth = 0

const input = ref<HTMLInputElement | null>(null)
const treeWrapper = ref<HTMLDivElement | null>(null)

const rowRegistry: TreeRowRegistry = new Map()
provide(TREE_ROW_REGISTRY_KEY, rowRegistry)

const projectStore = useProjectStore()
const editorStore = useEditorStore()
const layoutStore = useLayoutStore()
const preferencesStore = usePreferencesStore()

const { roots, activeRoot, createCache } = storeToRefs(projectStore)
const shownRoots = computed(() => (activeRoot.value ? [activeRoot.value] : []))
const { activeItem } = storeToRefs(projectStore)
const { renameCache } = storeToRefs(projectStore)
const { nameInputValue } = storeToRefs(projectStore)

// The create cache is empty when no input is shown.
const createCacheDirname = computed<string | undefined>(() => {
  const cache = createCache.value as { dirname?: string }
  return cache.dirname
})

const createFile = (root: RootView): void => {
  projectStore.CHANGE_ACTIVE_ITEM(root.tree)
  bus.emit('SIDEBAR::new', 'file')
}

const registerRootRow = (root: RootView, row: HTMLElement | null): void => {
  const pathname = toRowKey(root.tree.pathname)
  if (row) rowRegistry.set(pathname, row)
  else rowRegistry.delete(pathname)
}

const findRow = (pathname: string): HTMLElement | undefined => {
  const key = toRowKey(pathname)
  const row = rowRegistry.get(key)
  if (row) return row
  // Windows paths can differ in case.
  for (const [registered, element] of rowRegistry) {
    if (window.fileUtils.isSamePathSync(registered, key)) return element
  }
  return undefined
}

const scrollRowIntoView = (container: HTMLElement, row: HTMLElement): void => {
  const containerRect = container.getBoundingClientRect()
  const rowRect = row.getBoundingClientRect()
  const scrollTop = computeRevealScrollTop({
    rowTopInContent: rowRect.top - containerRect.top + container.scrollTop,
    rowHeight: rowRect.height,
    viewportHeight: container.clientHeight,
    scrollHeight: container.scrollHeight,
    scrollTop: container.scrollTop
  })
  if (scrollTop !== null) container.scrollTop = scrollTop
}

// An explicit reveal owns tree-update retries until the user navigates to another document or clicks the tree.
let explicitReveal: { pathname: string; select: boolean; documentId: string | undefined } | null = null
let revealVersion = 0

const revealPath = async (
  pathname: string | null | undefined,
  { force = false, select = false }: { force?: boolean; select?: boolean } = {}
): Promise<void> => {
  if (force) {
    if (!pathname) return
    explicitReveal = { pathname, select, documentId: editorStore.currentFile?.id }
  } else {
    if (projectStore.movingSource) return
    if (explicitReveal && explicitReveal.documentId === editorStore.currentFile?.id) {
      pathname = explicitReveal.pathname
      select = explicitReveal.select
      force = true
    } else explicitReveal = null
  }
  if (!pathname) return
  const version = ++revealVersion
  // Initial restoration keeps deliberate folds until the user navigates to another tab.
  if (!force && projectStore.restoringSession) return
  if (!force && !preferencesStore.autoRevealInSidebar) return
  const root = projectStore.FIND_ROOT(pathname)
  if (!root || root.status !== 'ready') return
  if (root.tree.isCollapsed) {
    if (!force) return
    projectStore.SET_FOLDER_COLLAPSED(root.tree, false)
  }
  // Hidden views have no visible row to scroll into view.
  if (!layoutStore.showSideBar || layoutStore.rightColumn !== 'files') return
  if (!projectStore.REVEAL_PATH(pathname)) return
  const node = projectStore.FIND_TREE_NODE(pathname)
  if (!node) return
  if (select) projectStore.CHANGE_ACTIVE_ITEM(node)

  await nextTick()
  if (version !== revealVersion || (!force && projectStore.movingSource)) return
  const container = treeWrapper.value
  // Hidden views report a zero-size viewport.
  if (!container || container.offsetParent === null) return

  const row = findRow(projectStore.TREE_PATH(pathname))
  if (row) scrollRowIntoView(container, row)
}

const handleRevealPath = (pathname: unknown): void => {
  revealPath(typeof pathname === 'string' ? pathname : null, { force: true })
}

const { busy: movingTreeItem } = useTreeDragDrop(treeWrapper, pathname => {
  void revealPath(pathname, { force: true, select: true })
}, findRow)

const handleInputFocus = (): void => {
  const dirname = createCacheDirname.value
  const root = roots.value.find(root => root.pathname === dirname)
  const owner = root ?? (dirname ? projectStore.FIND_ROOT(dirname) : undefined)
  // The input only renders in the shown folder, e.g. after New File from another folder's rail menu.
  if (owner && owner.key !== activeRoot.value?.key) {
    projectStore.SELECT_ROOT(owner.key)
    projectStore.SHOW_FILES()
  }
  if (root) projectStore.SET_FOLDER_COLLAPSED(root.tree, false)
  nextTick(() => {
    if (input.value) {
      input.value.focus()
    }
  })
}

const handleInputEnter = (): void => {
  projectStore.CREATE_FILE_DIRECTORY(nameInputValue.value)
}

const focusTree = (): void => {
  treeWrapper.value?.focus()
}

const handleTreeClick = (event: MouseEvent): void => {
  if (isEditableTarget(event.target)) return
  focusTree()
}

const handleTreeMouseDown = (event: MouseEvent): void => {
  if (isEditableTarget(event.target)) return
  explicitReveal = null
  revealVersion++
  // Draggable rows need the native mousedown action; the click handler restores tree focus afterward.
  const draggableRow = event.target instanceof Element && event.target.closest('[draggable="true"]')
  if (event.button === 0 && !draggableRow) event.preventDefault()
  focusTree()
}

// An inline input closing (rename commit / Escape) drops focus to <body>.
const handleTreeFocusOut = (event: FocusEvent): void => {
  if (!isNameInput(event.target)) return
  nextTick(() => {
    if (document.activeElement === document.body) focusTree()
  })
}

const handleDocumentClick = (event: MouseEvent): void => {
  const { target } = event
  if (!target) return
  if (isNameInput(target)) return

  if (isInsideTreeScope(target) && !keepsSidebarSelection(target)) {
    projectStore.CHANGE_ACTIVE_ITEM({})
  }
  projectStore.COMMIT_NAME_INPUT()
}

const handleDocumentContextMenu = (event: MouseEvent): void => {
  const { target } = event
  if (isNameInput(target)) return

  // Right-clicking opens a native menu whose actions read the selection when
  // clicked, so a rename committed here could leave the menu targeting the old
  // path. Cancel the pending input instead (the pre-#3207 behavior); the
  // click-away path above still commits.
  projectStore.CLEAR_NAME_INPUT_STATE()
}

const handleTreeKeydown = (event: KeyboardEvent): void => {
  const { target, key, metaKey } = event
  const editableTarget = isEditableTarget(target)

  if (key === 'Escape') {
    projectStore.CLEAR_NAME_INPUT_STATE()
    projectStore.CHANGE_ACTIVE_ITEM({})
  }

  const isEditingName = !!renameCache.value || !!createCacheDirname.value
  const shouldRename = shouldRenameSelection({
    key,
    selection: activeItem.value,
    projectRootPath: projectStore.FIND_ROOT(activeItem.value?.pathname || '')?.pathname,
    pathSeparator: PATH_SEPARATOR,
    isEditingName,
    editableTarget
  })
  if (shouldRename) {
    event.preventDefault()
    event.stopPropagation()
    return bus.emit('SIDEBAR::rename')
  }

  const shouldTrash = shouldTrashSelection({
    key,
    metaKey,
    isMac,
    selection: activeItem.value,
    projectRootPath: projectStore.FIND_ROOT(activeItem.value?.pathname || '')?.pathname,
    pathSeparator: PATH_SEPARATOR,
    isEditingName,
    editableTarget
  })
  if (shouldTrash) {
    event.preventDefault()
    event.stopPropagation()
    if (!event.repeat) bus.emit('SIDEBAR::remove')
    return
  }
}

watch(
  () => preferencesStore.showHiddenSidebarFiles,
  (showHidden) => {
    const pathname = activeItem.value?.pathname
    if (!showHidden && typeof pathname === 'string' && !findRow(pathname)) {
      projectStore.CLEAR_NAME_INPUT_STATE()
      projectStore.CHANGE_ACTIVE_ITEM({})
    }
  },
  { flush: 'post' }
)

// The row can arrive after the tab does: opening a project delivers its
// contents incrementally, so every tree change is a new chance to reveal.
watch(
  () => [projectStore.treeVersion, editorStore.currentFile?.pathname, projectStore.movingSource] as const,
  ([, pathname]) => {
    revealPath(pathname)
  },
  { flush: 'post' }
)

// The tree stays mounted while the side bar is hidden, so a switch made then
// never scrolled; reveal again as soon as the file list is visible.
watch(
  () => layoutStore.showSideBar && layoutStore.rightColumn === 'files',
  (visible) => {
    if (visible) revealPath(editorStore.currentFile?.pathname)
  },
  { flush: 'post' }
)

onMounted(() => {
  bus.on('SIDEBAR::show-new-input', handleInputFocus)
  bus.on('SIDEBAR::focus-tree', focusTree)
  bus.on('SIDEBAR::reveal-path', handleRevealPath)
  // Capture phase: several click targets (project/collapse headings, editor
  // tabs) call `@click.stop`, which would otherwise keep the click-away commit
  // from running.
  document.addEventListener('click', handleDocumentClick, true)
  document.addEventListener('contextmenu', handleDocumentContextMenu)
  revealPath(editorStore.currentFile?.pathname)
})

onUnmounted(() => {
  bus.off('SIDEBAR::show-new-input', handleInputFocus)
  bus.off('SIDEBAR::focus-tree', focusTree)
  bus.off('SIDEBAR::reveal-path', handleRevealPath)
  document.removeEventListener('click', handleDocumentClick, true)
  document.removeEventListener('contextmenu', handleDocumentContextMenu)
})
</script>

<style scoped>
.tree-wrapper :deep(.tree-drop-target) {
  background: var(--sideBarItemHoverBgColor);
  outline: 1px solid var(--themeColor);
  outline-offset: -1px;
}

.tree-wrapper :deep(.tree-drag-source) {
  opacity: 0.5;
}

.tree-wrapper[aria-busy='true'] {
  cursor: progress;
}

.tree-view {
  font-size: 14px;
  color: var(--sideBarColor);
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* The shown folder's contents fill the pane, so the space below its rows is a drop target for
   moving items back to the folder's top level. */
.project-trees {
  flex: 1;
  min-height: 0;
  overflow: auto;
  display: flex;
  flex-direction: column;
}
.project-tree {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
}
.project-tree > .tree-contents {
  flex: 1 0 auto;
  padding-bottom: 16px;
}
.root-status {
  padding: 8px 15px;
  color: var(--sideBarTextColor);
}

.project-tree > .tree-wrapper {
  overflow: auto;
  flex: 1;
}

.project-tree > .tree-wrapper::-webkit-scrollbar:vertical {
  width: 8px;
}
.open-project {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  align-items: center;
  padding-bottom: 100px;
}

.open-project .centered-group {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.open-project .el-button {
  margin-top: 20px;
}
.open-project .el-button.is-text.is-has-bg,
.empty-project .el-button.is-text.is-has-bg {
  background-color: var(--buttonPrimaryBgColor);
  color: var(--buttonPrimaryFontColor);
  border-color: transparent;
}
.open-project .el-button.is-text.is-has-bg:hover,
.open-project .el-button.is-text.is-has-bg:focus,
.empty-project .el-button.is-text.is-has-bg:hover,
.empty-project .el-button.is-text.is-has-bg:focus {
  background-color: var(--buttonPrimaryBgColorHover);
  color: var(--buttonPrimaryFontColorHover);
}
.new-input {
  outline: none;
  height: 22px;
  margin: 5px 0;
  padding: 0 6px;
  color: var(--sideBarColor);
  border: 1px solid var(--focusColor);
  background: var(--inputBgColor);
  width: calc(100% - 45px);
  border-radius: 3px;
}
.tree-wrapper {
  position: relative;
}
.tree-wrapper:focus-visible {
  outline: none;
}
.tree-wrapper:focus-within :deep(.side-bar-file.active),
.tree-wrapper:focus-within :deep(.folder-name.active) {
  outline: 1px solid var(--focusColor);
  outline-offset: -1px;
}
.tree-wrapper:not(:focus-within) :deep(.side-bar-file.active),
.tree-wrapper:not(:focus-within) :deep(.folder-name.active) {
  background: color-mix(in srgb, var(--themeColor20) 55%, transparent);
}
.empty-project {
  font-size: 14px;
  display: flex;
  flex-direction: column;
  padding-top: 40px;
  align-items: center;
  color: var(--sideBarTextColor);
  & button {
    margin-top: 10px;
  }
}

.empty-project > a {
  color: var(--highlightThemeColor);
  text-align: center;
  margin-top: 15px;
  text-decoration: none;
}
.bold {
  font-weight: 600;
}
</style>
