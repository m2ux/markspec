import { computed, nextTick, onScopeDispose, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import {
  addFile,
  unlinkFile,
  addDirectory,
  unlinkDirectory,
  resortTree,
  updateFileMtime,
  expandAncestors,
  findTreeNode,
  replaceDirectoryEntries
} from './treeCtrl'
import { usePreferencesStore } from './preferences'
import bus from '../bus'
import { create, paste, rename, type FileCreateType, type PasteOptions } from '../util/fileSystem'
import { PATH_SEPARATOR } from '../config'
import notice from '../services/notification'
import { useLayoutStore } from './layout'
import { useEditorStore } from './editor'
import { scheduleWindowCheckpoint } from './checkpoint'
import type { TreeNode, TreeFolderNode } from '../components/sideBar/types'
import type { FileChangeDetail, IFileState } from '@shared/types/files'
import {
  STATE_LIMITS,
  type ProjectViewState,
  type WorkspaceDescriptor
} from '@shared/types/applicationState'
import {
  type ProjectRoot,
  type ProjectDirectorySnapshot,
  type ProjectRootsSnapshot
} from '@shared/types/project'
import { t } from '../i18n'

type ProjectTree = TreeNode
type TreeChange = FileChangeDetail

const normalizeProjectRoot = (pathname: string | null | undefined): string => {
  return pathname ? window.path.normalize(pathname) : ''
}

const createProjectRoot = (pathname: string): ProjectTree | null => {
  const normalizedPathname = normalizeProjectRoot(pathname)
  if (!normalizedPathname) return null

  let name = window.path.basename(normalizedPathname)
  if (!name) {
    name = normalizedPathname
  }

  return {
    pathname: normalizedPathname,
    name,
    isDirectory: true,
    isFile: false,
    isMarkdown: false,
    folders: [],
    files: []
  }
}

export interface RootView extends ProjectRoot {
  tree: ProjectTree
  expandedPaths: Set<string>
}

const isWithinRoot = (root: string, pathname: string): boolean => {
  const relative = window.path.relative(root, pathname)
  return (
    relative === '' ||
    (relative !== '..' &&
      !relative.startsWith(`..${PATH_SEPARATOR}`) &&
      !window.path.isAbsolute(relative))
  )
}

interface DocumentRootAssignment {
  key: string | null
  explicit?: true
}

const visitFolders = (tree: TreeFolderNode, visit: (folder: TreeFolderNode) => void): void => {
  visit(tree)
  for (const folder of tree.folders) visitFolders(folder, visit)
}

interface CreateCacheEntry {
  dirname: string
  type: 'file' | 'directory' | string
}

interface ClipboardEntry {
  type: 'copy' | 'cut' | string
  src: string
  dest?: string
}

export const useProjectStore = defineStore('project', () => {
  const preferencesStore = usePreferencesStore()
  // Heterogeneous UI state: assigned file nodes, folder nodes, and the empty
  // "no selection" object/null across sidebar components; a single non-`any`
  // union breaks both the assignments and the field reads, so it stays a hatch.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const activeItem = ref<any>({})
  const createCache = ref<CreateCacheEntry | Record<string, never>>({})
  const newFileNameCache = ref<string>('')
  const renameCache = ref<string | null>(null)
  // Text of whichever inline rename/create input is open. It lives here (not in
  // the row components) so the click-away handler can commit the edit.
  const nameInputValue = ref<string>('')
  const clipboard = ref<ClipboardEntry | null>(null)
  const restoringSession = ref(false)
  const rootSelection = ref<{ roots: RootView[]; key: string | null | undefined }>({ roots: [], key: undefined })
  let followingHome = false
  const roots = computed(() => rootSelection.value.roots)
  const availableRoots = computed(() => roots.value.filter((root) => root.status === 'ready'))
  const projectTree = computed<ProjectTree | null>(() => {
    const currentFile = useEditorStore().currentFile
    if (currentFile)
      return currentFile.pathname ? (FIND_ROOT(currentFile.pathname)?.tree ?? null) : null
    return activeRoot.value?.tree ?? null
  })
  let revision = 0
  const treeVersion = ref(0)
  const movingSource = ref<string | null>(null)

  // A null key keeps the unfiled view selected while folders are pinned.
  const activeRoot = computed<RootView | null>(
    () => rootSelection.value.key === null ? null :
      roots.value.find((root) => root.key === rootSelection.value.key) ?? roots.value[0] ?? null
  )
  const treeWatching = ref(false)
  let watchedRootToken: string | undefined
  let directoryTokens = new Map<string, string>()

  watch(() => {
    const root = activeRoot.value
    if (!treeWatching.value || !root || root.status === 'unavailable') return null
    const directories: string[] = []
    const visit = (folder: TreeFolderNode): void => {
      directories.push(folder.pathname)
      if (!folder.isCollapsed) {
        for (const child of folder.folders) {
          if (!child.isCollapsed && IS_TREE_ENTRY_VISIBLE(child)) visit(child)
        }
      }
    }
    visit(root.tree)
    return { rootKey: root.key, watchToken: root.watchToken, directories }
  }, (request) => {
    const sameRoot = watchedRootToken === request?.watchToken
    if (sameRoot && (!request || (directoryTokens.size === request.directories.length &&
      request.directories.every(pathname => directoryTokens.has(pathname))))) return
    const previous = sameRoot ? directoryTokens : new Map<string, string>()
    watchedRootToken = request?.watchToken
    directoryTokens = new Map(request?.directories.map(pathname => [
      pathname, previous.get(pathname) ?? globalThis.crypto.randomUUID()
    ]))
    window.electron.ipcRenderer.send('mt::project-watch-directories', request && {
      ...request,
      directories: [...directoryTokens].map(([pathname, token]) => ({ pathname, token }))
    })
  }, { flush: 'post' })

  function START_WATCHING_TREE(): void {
    treeWatching.value = true
  }
  const documentRoots = ref<Record<string, DocumentRootAssignment>>({})
  const lastTabByRoot = new Map<string, string>()

  function IS_TREE_ENTRY_VISIBLE(entry: Pick<TreeNode, 'name'>): boolean {
    return preferencesStore.showHiddenSidebarFiles || !entry.name.startsWith('.')
  }

  watch(
    [() => preferencesStore.fileSortBy, () => preferencesStore.fileSortOrder],
    ([sortBy, sortOrder]) => {
      for (const root of roots.value) {
        resortTree(root.tree, String(sortBy), String(sortOrder))
      }
    }
  )

  function FIND_ROOT(pathname: string): RootView | undefined {
    const root = activeRoot.value
    if (root && (isWithinRoot(root.pathname, pathname) || isWithinRoot(root.key, pathname))) return root
    return OWNING_ROOT(pathname)
  }

  // Nested roots claim their own files, so the deepest root wins.
  function OWNING_ROOT(pathname: string): RootView | undefined {
    let owner: RootView | undefined
    for (const root of roots.value) {
      if (!isWithinRoot(root.pathname, pathname) && !isWithinRoot(root.key, pathname)) continue
      if (!owner || root.key.length > owner.key.length) owner = root
    }
    return owner
  }

  function tabRootKey(pathname: IFileState['pathname'], assigned?: DocumentRootAssignment): string | null {
    if (assigned?.explicit && assigned.key === null) return null
    const key = assigned && roots.value.some((root) => root.key === assigned.key) ? assigned.key : null
    if (key && assigned?.explicit) return key
    return (pathname && OWNING_ROOT(pathname)?.key) || key
  }

  /** The folder whose tab set holds `tab`, or null while it has none. */
  function TAB_ROOT_KEY(tab: Pick<IFileState, 'id' | 'pathname'>): string | null {
    return tabRootKey(tab.pathname, documentRoots.value[tab.id])
  }

  function switchRoot(key: string): void {
    rootSelection.value.key = key
    CLEAR_NAME_INPUT_STATE()
    activeItem.value = {}
    scheduleWindowCheckpoint()
  }

  function SELECT_ROOT(key: string): void {
    if (!roots.value.some((root) => root.key === key) || activeRoot.value?.key === key) return
    switchRoot(key)
    selectFolderTab(key)
  }

  function selectFolderTab(key: string): void {
    const editorStore = useEditorStore()
    const folderTabs = editorStore.folderTabs
    const layout = useLayoutStore()
    const next = folderTabs.find((tab) => tab.id === lastTabByRoot.get(key)) ??
      folderTabs.find((tab) => tab.id === layout.paneDocumentIds[layout.focusedPane]) ?? folderTabs[0]
    if (next) editorStore.UPDATE_CURRENT_FILE(next)
    else editorStore.CLEAR_CURRENT_FILE()
    CLEAR_NAME_INPUT_STATE()
    activeItem.value = {}
  }

  function TRANSFER_TABS_TO_ROOT(ids: string[], key: string, selected: string): void {
    // Save the source panes while the moved document still belongs to their folder.
    switchRoot(key)
    ASSIGN_TABS_TO_ROOT(ids, key)
    lastTabByRoot.set(key, selected)
  }

  function ASSIGN_TABS_TO_ROOT(ids: string[], key: string | null): void {
    const assignments = { ...documentRoots.value }
    for (const id of ids) assignments[id] = { key, explicit: true }
    documentRoots.value = assignments
  }

  // New tabs outside every root join the active folder, and tabs of a removed folder move there.
  watch(
    () => [useEditorStore().tabs.map((tab) => tab.id), roots.value.map((root) => root.key), activeRoot.value?.key],
    () => {
      const tabs = useEditorStore().tabs
      const key = activeRoot.value?.key
      const assignments: Record<string, DocumentRootAssignment> = {}
      for (const tab of tabs) {
        const existing = documentRoots.value[tab.id]
        if (existing?.explicit && (existing.key === null || roots.value.some((root) => root.key === existing.key))) {
          assignments[tab.id] = existing
          continue
        }
        if (tab.pathname && OWNING_ROOT(tab.pathname)) continue
        const owner = TAB_ROOT_KEY(tab) ?? key
        if (owner) assignments[tab.id] = existing?.key === owner ? existing : { key: owner }
      }
      const entries = Object.entries(assignments)
      if (entries.length !== Object.keys(documentRoots.value).length ||
        entries.some(([id, assignment]) => documentRoots.value[id] !== assignment)) {
        documentRoots.value = assignments
      }
    },
    { flush: 'sync' }
  )

  // Selecting a tab from another folder, such as through Quick Open, switches to that folder.
  watch(
    [
      () => useEditorStore().currentFile?.id,
      () => {
        const file = useEditorStore().currentFile
        return file ? TAB_ROOT_KEY(file) : null
      }
    ],
    ([id, key]) => {
      if (!id) return
      if (key === null) {
        if (!followingHome && documentRoots.value[id]?.explicit) rootSelection.value.key = null
        return
      }
      lastTabByRoot.set(key, id)
      if (!followingHome && key !== activeRoot.value?.key) rootSelection.value.key = key
    },
    { flush: 'sync' }
  )

  function ROOT_BASE(pathname: string): string | undefined {
    const root = FIND_ROOT(pathname)
    return root ? (isWithinRoot(root.pathname, pathname) ? root.pathname : root.key) : undefined
  }

  function TREE_PATH(pathname: string): string {
    const root = FIND_ROOT(pathname)
    const base = ROOT_BASE(pathname)
    return root && base && base !== root.pathname
      ? window.path.join(root.pathname, window.path.relative(base, pathname))
      : pathname
  }

  function FIND_TREE_NODE(pathname: string) {
    const root = FIND_ROOT(pathname)
    return root ? findTreeNode(root.tree, TREE_PATH(pathname)) : undefined
  }

  function GET_DEFAULT_DIRECTORY(): string {
    const selected =
      typeof activeItem.value?.pathname === 'string'
        ? FIND_ROOT(activeItem.value.pathname)
        : undefined
    if (selected?.status === 'ready') return selected.pathname
    if (activeRoot.value?.status === 'ready') return activeRoot.value.pathname
    return availableRoots.value.length === 1 ? availableRoots.value[0].pathname : ''
  }

  function ROOT_LABEL(root: RootView): string {
    const name = root.tree.name
    return roots.value.filter((item) => item.tree.name === name).length > 1
      ? `${name} — ${window.path.dirname(root.pathname)}`
      : name
  }

  // The rail names the active folder, so its files are labelled by relative path alone.
  function FILE_LABEL(pathname: string): string {
    const root = FIND_ROOT(pathname)
    const base = ROOT_BASE(pathname)
    if (!root || !base) return pathname
    const relative = window.path.relative(base, pathname)
    return root === activeRoot.value ? relative : `${ROOT_LABEL(root)} / ${relative}`
  }

  function SHOW_FILES(scheduleBufferUpdate = true): void {
    const layoutStore = useLayoutStore()
    layoutStore.SET_LAYOUT({ rightColumn: 'files', showSideBar: true })
    layoutStore.DISPATCH_LAYOUT_MENU_ITEMS()
    if (scheduleBufferUpdate) scheduleWindowCheckpoint()
  }

  function APPLY_ROOTS(snapshot: ProjectRootsSnapshot): void {
    if (snapshot.revision <= revision) return
    revision = snapshot.revision
    if (snapshot.reason === 'restore') restoringSession.value = true
    if (snapshot.reason === 'pin') {
      const pinned = snapshot.roots.find(root => root.key === snapshot.targetKey)
      if (pinned) {
        const assignments = { ...documentRoots.value }
        for (const tab of useEditorStore().tabs) {
          if (tab.pathname && (isWithinRoot(pinned.pathname, tab.pathname) || isWithinRoot(pinned.key, tab.pathname))) {
            assignments[tab.id] = { key: TAB_ROOT_KEY(tab), explicit: true }
          }
        }
        documentRoots.value = assignments
      }
    }
    const removedIndex = roots.value.findIndex((root) => root.key === snapshot.targetKey)
    const homeChanged = snapshot.reason === 'home'
    const selected = snapshot.targetKey === activeRoot.value?.key
    const nextHome = homeChanged && selected ? snapshot.nextHomeKey : undefined
    let activeKey = snapshot.reason === 'pin' && !activeRoot.value ? null : rootSelection.value.key
    // The removed folder's tabs, including the current one, join the neighbour that takes its place.
    if (nextHome) activeKey = nextHome
    else if (selected && (snapshot.reason === 'remove' || homeChanged) &&
             !snapshot.roots.some(root => root.key === snapshot.targetKey)) {
      const neighbour = snapshot.roots[Math.min(Math.max(removedIndex, 0), snapshot.roots.length - 1)]
      activeKey = neighbour?.key ?? null
    }
    const nextRoots = snapshot.roots.map((root) => {
      const existing = roots.value.find(
        (item) => item.key === root.key && item.watchToken === root.watchToken
      )
      if (existing) {
        Object.assign(existing, root)
        return existing
      }
      const previous = roots.value.find((item) => item.key === root.key)
      return {
        ...root,
        tree: previous?.pathname === root.pathname ? previous.tree : createProjectRoot(root.pathname)!,
        expandedPaths: previous?.expandedPaths ?? new Set<string>()
      }
    })
    // The old tab can acquire a new owner while the selected Home changes.
    followingHome = !!nextHome
    rootSelection.value = { roots: nextRoots, key: activeKey }
    followingHome = false
    treeVersion.value++
    if (activeItem.value?.pathname && !FIND_ROOT(activeItem.value.pathname)) activeItem.value = {}
    if (snapshot.reason === 'replace' || snapshot.reason === 'remove') CLEAR_NAME_INPUT_STATE()
    if (nextHome) selectFolderTab(nextHome)
    if (['add', 'replace', 'reveal'].includes(snapshot.reason) && snapshot.targetKey)
      SELECT_ROOT(snapshot.targetKey)
    if (['add', 'replace', 'reveal'].includes(snapshot.reason)) {
      SHOW_FILES()
      nextTick(() => bus.emit('SIDEBAR::focus-root', snapshot.targetKey))
      if (snapshot.reason === 'reveal')
        notice.notify({
          title: t('menu.file.addFolder'),
          type: 'info',
          message: t('sideBar.tree.folderAlreadyAdded')
        })
    }
    if (snapshot.reason === 'remove') {
      nextTick(() =>
        bus.emit(
          'SIDEBAR::focus-root',
          roots.value[Math.min(Math.max(removedIndex, 0), roots.value.length - 1)]?.key
        )
      )
    }
    if (snapshot.reason !== 'restore') scheduleWindowCheckpoint()
  }

  const safeExpandedPaths = (paths: string[]): string[] =>
    [
      ...new Set(
        paths.filter(
          (relative) =>
            typeof relative === 'string' &&
            relative !== '' &&
            !/^(?:[A-Za-z]:|[\\/])/.test(relative) &&
            !relative.split(/[\\/]/).includes('..')
        )
      )
    ].slice(0, STATE_LIMITS.expandedPathsPerRoot)

  const matchesWorkspaceRoot = (root: RootView, descriptor: WorkspaceDescriptor['roots'][number]): boolean =>
    window.path.normalize(root.key) === window.path.normalize(descriptor.location.canonicalPath) ||
    window.path.normalize(root.pathname) === window.path.normalize(descriptor.location.path)

  function CAPTURE_PROJECT_VIEW(workspace: WorkspaceDescriptor | null): ProjectViewState {
    const descriptors = workspace?.roots ?? []
    const selected = activeRoot.value
    return {
      activeRootId: selected ? descriptors.find((root) => matchesWorkspaceRoot(selected, root))?.id : undefined,
      roots: descriptors.map((descriptor) => {
        const root = roots.value.find(root => matchesWorkspaceRoot(root, descriptor))
        return {
          rootId: descriptor.id,
          expandedPaths: root ? safeExpandedPaths([...root.expandedPaths]) : []
        }
      }),
      documentRoots: Object.entries(documentRoots.value).flatMap(([documentId, assignment]) => {
        const root = roots.value.find((item) => item.key === assignment.key)
        const descriptor = root && descriptors.find((item) => matchesWorkspaceRoot(root, item))
        return descriptor
          ? [{ documentId, rootId: descriptor.id, ...(assignment.explicit && { explicit: assignment.explicit }) }]
          : []
      })
    }
  }

  function RESTORE_PROJECT_VIEW(
    workspace: WorkspaceDescriptor | null,
    state: ProjectViewState,
    activeTab?: Pick<IFileState, 'id' | 'pathname'>
  ): void {
    restoringSession.value = false
    const assignments: Record<string, DocumentRootAssignment> = {}
    for (const entry of state.documentRoots ?? []) {
      const descriptor = workspace?.roots.find((item) => item.id === entry.rootId)
      const root = descriptor && roots.value.find((item) => matchesWorkspaceRoot(item, descriptor))
      if (root) assignments[entry.documentId] = { key: root.key, explicit: entry.explicit }
    }
    // Select the saved folder before installing assignments for the incoming tabs.
    const selected = workspace?.roots.find((root) => root.id === state.activeRootId)
    const savedKey = selected && roots.value.find((root) => matchesWorkspaceRoot(root, selected))?.key
    if (activeTab) {
      const key = tabRootKey(activeTab.pathname, assignments[activeTab.id])
      rootSelection.value.key = key ?? savedKey ?? (activeTab.pathname ? null : undefined)
    } else {
      rootSelection.value.key = savedKey
    }
    documentRoots.value = assignments
    for (const root of roots.value) {
      const descriptor = workspace?.roots.find(item => matchesWorkspaceRoot(root, item))
      const entry = descriptor
        ? state.roots.find((entry) => entry.rootId === descriptor.id)
        : undefined
      if (entry) restoringSession.value = true
      root.expandedPaths = new Set(safeExpandedPaths(entry?.expandedPaths ?? []))
      visitFolders(root.tree, (folder) => {
        folder.isCollapsed = folder !== root.tree && !root.expandedPaths.has(
          window.path.relative(root.pathname, folder.pathname)
        )
      })
    }
    treeVersion.value++
  }

  function LISTEN_FOR_LOAD_PROJECT(): void {
    window.electron.ipcRenderer.on('mt::project-roots-changed', (_e, snapshot) =>
      APPLY_ROOTS(snapshot)
    )
  }

  function LISTEN_FOR_UPDATE_PROJECT(): void {
    window.electron.ipcRenderer.on('mt::project-directory-snapshot', (_e, snapshot) => {
      const root = currentDirectoryRoot(snapshot)
      if (!root) return
      const folder = findTreeNode(root.tree, snapshot.directory)
      if (!folder?.isDirectory) return
      replaceDirectoryEntries(
        folder, snapshot.entries, pathname => isExpanded(root, pathname),
        String(preferencesStore.fileSortBy), String(preferencesStore.fileSortOrder)
      )
      if (newFileNameCache.value && folder.files.some(file => file.pathname === newFileNameCache.value)) {
        window.electron.ipcRenderer.send('mt::open-file', newFileNameCache.value, {})
        newFileNameCache.value = ''
      }
      treeVersion.value++
    })
    window.electron.ipcRenderer.on('mt::update-object-tree', (_e, payload) => {
      const { type, change } = payload
      const root = currentDirectoryRoot(payload)
      if (!root || !isWithinRoot(root.pathname, change.pathname)) return
      _processTreeEvent(root, type, change)
    })
  }

  function currentDirectoryRoot(scope: Omit<ProjectDirectorySnapshot, 'entries'>): RootView | undefined {
    const root = activeRoot.value
    if (root?.key === scope.rootKey && root.watchToken === scope.watchToken &&
      directoryTokens.get(scope.directory) === scope.directoryToken) return root
  }

  const isExpanded = (root: RootView, pathname: string): boolean =>
    root.expandedPaths.has(window.path.relative(root.pathname, pathname))

  function _processTreeEvent(root: RootView, type: string, change: TreeChange): void {
    const editorStore = useEditorStore()
    switch (type) {
      case 'add': {
        const { pathname, isMarkdown } = change
        addFile(
          root.tree,
          change as Parameters<typeof addFile>[1],
          String(preferencesStore.fileSortBy),
          String(preferencesStore.fileSortOrder)
        )
        if (isMarkdown && newFileNameCache.value && pathname === newFileNameCache.value) {
          window.electron.ipcRenderer.send('mt::open-file', pathname, {})
          newFileNameCache.value = ''
        }
        break
      }
      case 'unlink':
        unlinkFile(root.tree, change)
        // Relocation preserves the save state; its old-path unlink is not an external deletion.
        if (!movingSource.value || !isWithinRoot(movingSource.value, change.pathname)) {
          editorStore.SET_SAVE_STATUS_WHEN_REMOVE(change)
        }
        break
      case 'addDir': {
        addDirectory(root.tree, change)
        if (isExpanded(root, change.pathname)) {
          const folder = findTreeNode(root.tree, change.pathname)
          if (folder?.isDirectory) folder.isCollapsed = false
        }
        break
      }
      case 'unlinkDir':
        unlinkDirectory(root.tree, change)
        break
      case 'change':
        if (change?.mtimeMs !== undefined) {
          updateFileMtime(
            root.tree,
            change as Parameters<typeof updateFileMtime>[1],
            String(preferencesStore.fileSortBy),
            String(preferencesStore.fileSortOrder)
          )
        }
        break
      default:
        if (window.electron?.process?.env?.NODE_ENV === 'development') {
          console.log(`Unknown directory watch type: "${type}"`)
        }
        break
    }

    // The mutations above are in place, so watchers need a counter to react to.
    treeVersion.value++
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function CHANGE_ACTIVE_ITEM(item: any): void {
    activeItem.value = item
  }

  /** Expands the folders leading to `pathname`; false when it is not in the tree. */
  function REVEAL_PATH(pathname: string | null | undefined): boolean {
    if (!pathname) return false
    const root = FIND_ROOT(pathname)
    if (!root) return false
    const target = TREE_PATH(pathname)
    const folders = expandAncestors(root.tree, target) ?? []
    const newlyExpanded = folders.filter(folder => !isExpanded(root, folder.pathname))
    for (const folder of newlyExpanded) root.expandedPaths.add(window.path.relative(root.pathname, folder.pathname))
    if (newlyExpanded.length) scheduleWindowCheckpoint()
    return !!findTreeNode(root.tree, target)
  }

  function REVEAL_FILE_IN_SIDE_BAR(pathname?: string | null): void {
    const editorStore = useEditorStore()
    const target = pathname ?? editorStore.currentFile?.pathname
    if (!target) return
    const owner = OWNING_ROOT(target)
    if (!owner) {
      notice.notify({
        title: t('sideBar.icons.files'),
        type: 'info',
        message: t('sideBar.tree.fileOutsideFolders')
      })
      return
    }

    SELECT_ROOT(owner.key)
    const layoutStore = useLayoutStore()
    layoutStore.SET_LAYOUT({ showSideBar: true, rightColumn: 'files' })
    // The tree mounts on the next flush, so the row cannot be found before it.
    nextTick(() => bus.emit('SIDEBAR::reveal-path', target))
  }

  function CHANGE_CLIPBOARD(data: ClipboardEntry | null): void {
    clipboard.value = data
  }

  // Rename and create share one "input is open" state, so they clear together.
  function CLEAR_NAME_INPUT_STATE(): void {
    createCache.value = {}
    renameCache.value = null
    nameInputValue.value = ''
  }

  // Clicking or blurring away accepts the edit, mirroring the Enter key and the
  // Finder / Windows Explorer gesture instead of discarding it (#3207, #3385).
  function COMMIT_NAME_INPUT(): void {
    const value = nameInputValue.value
    if (renameCache.value) {
      RENAME_IN_SIDEBAR(value)
      return
    }
    const { dirname } = createCache.value as CreateCacheEntry
    if (!dirname) return
    if (value) CREATE_FILE_DIRECTORY(value)
    else CLEAR_NAME_INPUT_STATE()
  }

  function SET_FOLDER_COLLAPSED(folder: TreeFolderNode, isCollapsed: boolean): void {
    folder.isCollapsed = isCollapsed
    const root = roots.value.find(root => root.tree === folder) ?? FIND_ROOT(folder.pathname)
    if (root && folder !== root.tree) {
      const relative = window.path.relative(root.pathname, folder.pathname)
      if (isCollapsed) root.expandedPaths.delete(relative)
      else root.expandedPaths.add(relative)
    }
    scheduleWindowCheckpoint()
  }

  function ASK_FOR_OPEN_PROJECT(): void {
    window.electron.ipcRenderer.send('mt::cmd-add-folder')
  }

  let stopSidebarContextMenu: (() => void) | null = null
  onScopeDispose(() => stopSidebarContextMenu?.())

  function LISTEN_FOR_SIDEBAR_CONTEXT_MENU(): () => void {
    // The store survives editor-page remounts, including Vue hot reloads.
    if (stopSidebarContextMenu) return stopSidebarContextMenu

    const unsubscribe: Array<() => void> = []
    const on = (event: string, handler: (value: unknown) => void): void => {
      bus.on(event, handler)
      unsubscribe.push(() => bus.off(event, handler))
    }
    on('SIDEBAR::show-in-folder', () => {
      const { pathname } = activeItem.value
      window.electron.shell.showItemInFolder(pathname)
    })
    on('SIDEBAR::copy-path', () => {
      const { pathname } = activeItem.value
      if (typeof pathname !== 'string' || !pathname) return
      window.electron.clipboard.writeText(pathname)
    })
    on('SIDEBAR::reveal-file', (pathname: unknown) => {
      REVEAL_FILE_IN_SIDE_BAR(typeof pathname === 'string' ? pathname : null)
    })
    on('SIDEBAR::new', (type: unknown) => {
      const { pathname, isDirectory } = activeItem.value
      const dirname = isDirectory ? pathname : window.path.dirname(pathname)
      createCache.value = { dirname, type: String(type) }
      nameInputValue.value = ''
      bus.emit('SIDEBAR::show-new-input')
    })
    on('SIDEBAR::remove', async() => {
      const { pathname } = activeItem.value
      if (typeof pathname !== 'string' || !pathname) return
      try {
        const trashed = await window.electron.ipcRenderer.invoke('mt::fs-trash-item', pathname)
        // The node is gone; drop the selection so Delete cannot retarget it.
        if (trashed && activeItem.value?.pathname === pathname) {
          activeItem.value = {}
        }
      } catch (err) {
        notice.notify({
          title: 'Error while deleting',
          type: 'error',
          message: err instanceof Error ? err.message : String(err)
        })
      }
    })
    on('SIDEBAR::copy-cut', (type: unknown) => {
      const { pathname: src } = activeItem.value
      clipboard.value = { type: String(type), src }
    })
    on('SIDEBAR::paste', async() => {
      const cb = clipboard.value
      const { pathname, isDirectory } = activeItem.value
      const dirname = isDirectory ? pathname : window.path.dirname(pathname)
      if (cb && cb.src) {
        let dest = dirname + PATH_SEPARATOR + window.path.basename(cb.src)

        if (window.path.normalize(cb.src) === window.path.normalize(dest)) {
          if (cb.type === 'cut') {
            notice.notify({
              title: 'Paste Forbidden',
              type: 'warning',
              message: 'Source and destination must not be the same.'
            })
            return
          }
          // Copy in same folder: generate unique name (e.g. "file (copy).md", "file (copy 2).md")
          const ext = window.path.extname(cb.src)
          const base = window.path.basename(cb.src, ext)
          let suffix = 1
          const MAX_COPIES = 99
          dest = dirname + PATH_SEPARATOR + base + ' (copy)' + ext
          while (await window.fileUtils.pathExists(dest)) {
            suffix++
            if (suffix > MAX_COPIES) {
              notice.notify({
                title: 'Too many copies',
                type: 'warning',
                message: `Maximum of ${MAX_COPIES} copies reached. Please clean up first.`
              })
              return
            }
            dest = dirname + PATH_SEPARATOR + base + ` (copy ${suffix})` + ext
          }
        }

        cb.dest = dest

        paste(cb as PasteOptions)
          .then(() => {
            clipboard.value = null
          })
          .catch((err) => {
            notice.notify({
              title: 'Error while pasting',
              type: 'error',
              message: err instanceof Error ? err.message : String(err)
            })
          })
      }
    })
    on('SIDEBAR::rename', () => {
      const { pathname } = activeItem.value
      renameCache.value = pathname
      nameInputValue.value = typeof pathname === 'string' ? window.path.basename(pathname) : ''
      bus.emit('SIDEBAR::show-rename-input')
    })
    stopSidebarContextMenu = () => {
      for (const off of unsubscribe) off()
      stopSidebarContextMenu = null
    }
    return stopSidebarContextMenu
  }

  async function CREATE_FILE_DIRECTORY(name: string): Promise<void> {
    const cache = createCache.value as CreateCacheEntry
    const { dirname, type } = cache
    // A second call after the input closed (or with no create target) is a no-op.
    if (!dirname) return
    // Close the input before the async work: a later click then sees no open
    // input and cannot submit the same edit twice.
    CLEAR_NAME_INPUT_STATE()

    if (type === 'file' && !window.fileUtils.hasMarkdownExtension(name)) {
      name += '.md'
    }

    const fullName = dirname + PATH_SEPARATOR + name

    try {
      // Creating over an existing path would silently overwrite it (outputFile
      // truncates). Refuse instead of destroying the existing file (#1946).
      if (await window.fileUtils.pathExists(fullName)) {
        notice.notify({
          title: 'Error in Side Bar',
          type: 'error',
          message: `A ${type} named "${name}" already exists in this folder.`
        })
        return
      }

      await create(fullName, type as FileCreateType)
      if (type === 'file') {
        newFileNameCache.value = fullName
      }
    } catch (err) {
      notice.notify({
        title: 'Error in Side Bar',
        type: 'error',
        message: err instanceof Error ? err.message : String(err)
      })
    }
  }

  function RENAME_IN_SIDEBAR(name: string): void {
    const editorStore = useEditorStore()
    const src = renameCache.value
    if (!src) return
    // Close the input before the async work: a later click then sees no open
    // input and cannot submit the same rename twice.
    CLEAR_NAME_INPUT_STATE()
    // An empty name would move the node onto its parent directory.
    if (!name) return
    const dirname = window.path.dirname(src)
    const dest = dirname + PATH_SEPARATOR + name
    if (window.path.normalize(dest) === window.path.normalize(src)) return
    rename(src, dest)
      .then(() => {
        // Keep the selection on the new path so a following F2 / Delete acts on
        // the renamed node instead of the one that no longer exists.
        if (activeItem.value?.pathname === src) {
          activeItem.value = {
            ...activeItem.value,
            pathname: dest,
            name: window.path.basename(dest)
          }
        }
        editorStore.RENAME_IF_NEEDED({ src, dest })
      })
      .catch((err) => {
        notice.notify({
          title: 'Error while renaming',
          type: 'error',
          message: err instanceof Error ? err.message : String(err)
        })
      })
  }

  function OPEN_SETTING_WINDOW(): void {
    window.electron.ipcRenderer.send('mt::open-setting-window')
  }

  return {
    activeItem,
    createCache,
    newFileNameCache,
    renameCache,
    nameInputValue,
    clipboard,
    projectTree,
    restoringSession,
    roots,
    availableRoots,
    activeRoot,
    IS_TREE_ENTRY_VISIBLE,
    FIND_ROOT,
    TAB_ROOT_KEY,
    SELECT_ROOT,
    TRANSFER_TABS_TO_ROOT,
    ASSIGN_TABS_TO_ROOT,
    ROOT_BASE,
    TREE_PATH,
    FIND_TREE_NODE,
    GET_DEFAULT_DIRECTORY,
    ROOT_LABEL,
    FILE_LABEL,
    APPLY_ROOTS,
    SHOW_FILES,
    treeVersion,
    movingSource,
    CAPTURE_PROJECT_VIEW,
    RESTORE_PROJECT_VIEW,
    LISTEN_FOR_LOAD_PROJECT,
    LISTEN_FOR_UPDATE_PROJECT,
    START_WATCHING_TREE,
    CHANGE_ACTIVE_ITEM,
    REVEAL_PATH,
    REVEAL_FILE_IN_SIDE_BAR,
    CHANGE_CLIPBOARD,
    CLEAR_NAME_INPUT_STATE,
    COMMIT_NAME_INPUT,
    SET_FOLDER_COLLAPSED,
    ASK_FOR_OPEN_PROJECT,
    LISTEN_FOR_SIDEBAR_CONTEXT_MENU,
    CREATE_FILE_DIRECTORY,
    RENAME_IN_SIDEBAR,
    OPEN_SETTING_WINDOW
  }
})
