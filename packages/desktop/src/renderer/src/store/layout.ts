import { computed, reactive, ref, watch, onScopeDispose } from 'vue'
import { defineStore } from 'pinia'
import bus from '../bus'
import { usePreferencesStore } from './preferences'
import { useProjectStore } from './project'
import type { PaneArrangement, PaneLayoutState, WindowLayoutState } from '@shared/types/applicationState'
import { createDefaultLayout } from '@shared/applicationState/defaults'

interface LayoutPartial {
  rightColumn?: string
  showSideBar?: boolean
  showTabBar?: boolean
  sideBarWidth?: number | string
}

const defaultLayout = createDefaultLayout()

// A checkpoint crosses IPC, which cannot clone reactive proxies.
const copyPanes = (panes: PaneLayoutState): PaneLayoutState => ({
  arrangement: panes.arrangement,
  documentIds: [...panes.documentIds],
  focused: panes.focused,
  tabPanes: { ...panes.tabPanes },
  folderPanes: Object.fromEntries(Object.entries(panes.folderPanes).map(([key, entry]) => [
    key, { documentIds: [...entry.documentIds], focused: entry.focused }
  ]))
})

/** CSS pixels; mirrors `--folder-rail-width`. The folder rail is always shown. */
export const FOLDER_RAIL_WIDTH = 48

const normalizeSideBarWidth = (width: unknown): number => {
  const numericWidth = Number(width)
  return Number.isFinite(numericWidth)
    ? Math.max(numericWidth, 220)
    : defaultLayout.sidebar.preferredWidthPx
}

export const useLayoutStore = defineStore('layout', () => {
  const preferencesStore = usePreferencesStore()
  let initializing = false
  const outlineVisible = ref(defaultLayout.outline.visible)
  const outlinePosition = ref(defaultLayout.outline.position)
  const outlineWidth = ref(defaultLayout.outline.preferredWidthPx)
  let changed: (() => void) | undefined
  const showToc = outlineVisible
  const rightColumn = ref(defaultLayout.sidebar.activeView)
  const showSideBar = ref(defaultLayout.sidebar.visible)
  const showTabBar = ref(defaultLayout.tabBar.visible)
  // The unfiled view has its own setting alongside the pinned folders.
  const bundleOutputVisibility = reactive(new Map<string | null, boolean>())
  const activeBundleRoot = computed(() => useProjectStore().activeRoot?.key ?? null)
  const showBundleOutput = computed(() => bundleOutputVisibility.get(activeBundleRoot.value) ?? false)
  const bundleOutputHeightPx = ref<number>()
  const splitPreview = ref(defaultLayout.modes.splitPreview)
  const paneArrangement = ref<PaneArrangement>(defaultLayout.panes.arrangement)
  // Document id per pane; the focused pane always holds the current file.
  const paneDocumentIds = ref<Array<string | null>>([])
  const focusedPane = ref(0)
  const tabPanes = ref<Record<string, number>>({})
  const folderPanes = ref<PaneLayoutState['folderPanes']>({})
  const folderLayouts = ref<NonNullable<PaneLayoutState['folderLayouts']>>({})
  const hiddenPanes = ref<NonNullable<PaneLayoutState['hiddenPanes']>>({})
  const collapsedPanes = ref<NonNullable<PaneLayoutState['collapsedPanes']>>({})

  function HIDDEN_TAB_IDS(key: string): Set<string> {
    return new Set([
      ...(hiddenPanes.value[key] ?? []).flatMap((pane) => pane.tabIds),
      ...(collapsedPanes.value[key]?.hidden ?? []).flatMap((pane) => pane.tabIds)
    ])
  }
  // Source and Preview suspends the document mode and pane layout until it closes.
  const suspendedPanes = ref<PaneLayoutState | null>(null)
  const modeBeforeSplit = ref<NonNullable<WindowLayoutState['splitContext']>['mode']>()
  const sideBarWidth = ref(defaultLayout.sidebar.preferredWidthPx)
  const viewportWidth = ref(window.innerWidth)
  const viewportHeight = ref(window.innerHeight)
  const updateViewport = (): void => {
    viewportWidth.value = window.innerWidth
    viewportHeight.value = window.innerHeight
  }
  window.addEventListener('resize', updateViewport)
  onScopeDispose(() => window.removeEventListener('resize', updateViewport))
  const sideBarMaximumWidth = computed(() =>
    Math.max(220, viewportWidth.value - 320 - FOLDER_RAIL_WIDTH)
  )

  // Includes the folder rail, which takes space whether or not the file pane is docked.
  const effectiveSideBarWidth = computed<number>(() => {
    const paneWidth = showSideBar.value
      ? Math.min(Number(sideBarWidth.value), sideBarMaximumWidth.value)
      : 0
    return FOLDER_RAIL_WIDTH + paneWidth
  })

  function SET_LAYOUT(
    layout: LayoutPartial
  ): void {
    if (layout.rightColumn !== undefined)
      rightColumn.value = layout.rightColumn === 'search' ? 'search' : 'files'
    if (layout.showSideBar !== undefined) showSideBar.value = !!layout.showSideBar
    if (layout.showTabBar !== undefined) showTabBar.value = !!layout.showTabBar
    if (layout.sideBarWidth !== undefined)
      sideBarWidth.value = normalizeSideBarWidth(layout.sideBarWidth)
  }

  function TOGGLE_LAYOUT_ENTRY(entryName: unknown): void {
    if (entryName === 'showToc') outlineVisible.value = !outlineVisible.value
    else if (entryName === 'showSideBar') showSideBar.value = !showSideBar.value
    else if (entryName === 'showTabBar') showTabBar.value = !showTabBar.value
    else if (entryName === 'showBundleOutput') bundleOutputVisibility.set(activeBundleRoot.value, !showBundleOutput.value)
  }

  function SHOW_BUNDLE_OUTPUT_ON_FIRST_RUN(root: string | null): void {
    if (!bundleOutputVisibility.has(root)) bundleOutputVisibility.set(root, true)
  }

  function SET_SIDE_BAR_WIDTH(
    width: number | string
  ): void {
    const normalizedWidth = normalizeSideBarWidth(width)
    sideBarWidth.value = normalizedWidth
  }

  function LISTEN_FOR_LAYOUT(): void {
    window.electron.ipcRenderer.on('mt::set-view-layout', (_e, layout) => {
      const l = layout as unknown as LayoutPartial
      if (l.rightColumn) {
        SET_LAYOUT({
          ...l,
          showSideBar: true
        })
      } else {
        SET_LAYOUT(l)
      }
      DISPATCH_LAYOUT_MENU_ITEMS()
    })

    window.electron.ipcRenderer.on('mt::toggle-view-layout-entry', (_e, entryName) => {
      TOGGLE_LAYOUT_ENTRY(entryName)
      DISPATCH_LAYOUT_MENU_ITEMS()
    })

    bus.on('view:toggle-layout-entry', (entryName: unknown) => {
      TOGGLE_LAYOUT_ENTRY(entryName)
      DISPATCH_LAYOUT_MENU_ITEMS()
    })
  }

  function DISPATCH_LAYOUT_MENU_ITEMS(): void {
    const { windowId } = window.marktext?.env ?? {}
    window.electron.ipcRenderer.send('mt::view-layout-changed', Number(windowId), {
      showToc: showToc.value,
      showTabBar: showTabBar.value,
      showSideBar: showSideBar.value,
      showBundleOutput: !!showBundleOutput.value
    })
  }

  function INITIALIZE_WINDOW_LAYOUT(layout: WindowLayoutState, onChange?: () => void): void {
    initializing = true
    const state = structuredClone(layout)
    showSideBar.value = state.sidebar.visible
    rightColumn.value = state.sidebar.activeView
    sideBarWidth.value = normalizeSideBarWidth(state.sidebar.preferredWidthPx)
    showTabBar.value = state.tabBar.visible
    bundleOutputHeightPx.value = state.bundleOutputHeightPx
    outlineVisible.value = state.outline.visible
    outlinePosition.value = state.outline.position
    outlineWidth.value = state.outline.preferredWidthPx
    preferencesStore.SET_MODE({ type: 'sourceCode', checked: state.modes.sourceCode })
    preferencesStore.SET_MODE({ type: 'focus', checked: state.modes.focus })
    preferencesStore.SET_MODE({ type: 'typewriter', checked: state.modes.typewriter })
    suspendedPanes.value = null
    splitPreview.value = state.modes.splitPreview
    paneArrangement.value = state.panes.arrangement
    paneDocumentIds.value = [...state.panes.documentIds]
    focusedPane.value = state.panes.focused
    tabPanes.value = { ...state.panes.tabPanes }
    folderPanes.value = structuredClone(state.panes.folderPanes)
    folderLayouts.value = state.panes.folderLayouts ?? {}
    hiddenPanes.value = state.panes.hiddenPanes ?? {}
    collapsedPanes.value = state.panes.collapsedPanes ?? {}
    suspendedPanes.value = state.splitContext?.panes ?? null
    modeBeforeSplit.value = state.splitContext?.mode
    changed = onChange
    initializing = false
  }

  function CAPTURE_WINDOW_LAYOUT(): WindowLayoutState {
    return {
      sidebar: {
        visible: showSideBar.value,
        activeView: rightColumn.value,
        preferredWidthPx: sideBarWidth.value
      },
      outline: {
        visible: showToc.value,
        position: outlinePosition.value,
        preferredWidthPx: outlineWidth.value
      },
      tabBar: { visible: showTabBar.value },
      bundleOutputHeightPx: bundleOutputHeightPx.value,
      modes: {
        sourceCode: preferencesStore.sourceCode,
        focus: preferencesStore.focus,
        typewriter: preferencesStore.typewriter,
        splitPreview: splitPreview.value
      },
      splitContext: splitPreview.value && (suspendedPanes.value || modeBeforeSplit.value) ? {
        panes: suspendedPanes.value ? copyPanes(suspendedPanes.value) : undefined,
        mode: modeBeforeSplit.value ? { ...modeBeforeSplit.value } : undefined
      } : undefined,
      panes: {
        ...capturePanes(),
        ...(Object.keys(folderLayouts.value).length && { folderLayouts: { ...folderLayouts.value } }),
        ...(Object.keys(hiddenPanes.value).length && {
          hiddenPanes: Object.fromEntries(Object.entries(hiddenPanes.value).map(([key, panes]) => [
            key, panes.map((pane) => ({ documentId: pane.documentId, tabIds: [...pane.tabIds] }))
          ]))
        }),
        ...(Object.keys(collapsedPanes.value).length && {
          collapsedPanes: Object.fromEntries(Object.entries(collapsedPanes.value).map(([key, state]) => [
            key, {
              visibleSlots: [...state.visibleSlots],
              hidden: state.hidden.map((pane) => ({ ...pane, tabIds: [...pane.tabIds] }))
            }
          ]))
        })
      }
    }
  }

  function capturePanes(): PaneLayoutState {
    return copyPanes({
      arrangement: paneArrangement.value,
      documentIds: paneDocumentIds.value,
      focused: focusedPane.value,
      tabPanes: suspendedPanes.value?.tabPanes ?? tabPanes.value,
      folderPanes: suspendedPanes.value?.folderPanes ?? folderPanes.value
    })
  }

  function SET_OUTLINE_WIDTH(width: number): void {
    if (Number.isFinite(width)) outlineWidth.value = Math.max(180, Math.min(600, width))
  }

  watch(
    () => [
      rightColumn.value,
      showSideBar.value,
      showTabBar.value,
      bundleOutputHeightPx.value,
      sideBarWidth.value,
      outlineVisible.value,
      outlinePosition.value,
      outlineWidth.value,
      preferencesStore.sourceCode,
      preferencesStore.focus,
      preferencesStore.typewriter,
      splitPreview.value,
      paneArrangement.value,
      focusedPane.value,
      ...paneDocumentIds.value,
      JSON.stringify(tabPanes.value),
      JSON.stringify(folderPanes.value),
      JSON.stringify(folderLayouts.value),
      JSON.stringify(hiddenPanes.value),
      JSON.stringify(collapsedPanes.value)
    ],
    () => {
      if (!initializing) changed?.()
    },
    { flush: 'sync' }
  )

  watch(
    () => preferencesStore.tocPosition,
    (position) => { outlinePosition.value = position },
    { flush: 'sync' }
  )

  watch([showToc, showBundleOutput], DISPATCH_LAYOUT_MENU_ITEMS)

  // The preview only accompanies source mode, so leaving source mode by any route ends it.
  watch(
    () => preferencesStore.sourceCode,
    (enabled) => {
      if (!enabled) splitPreview.value = false
    }
  )

  // Source and Preview is already a two-way split, so it and the pane layouts exclude each other.
  watch(splitPreview, (enabled) => {
    if (!enabled) {
      modeBeforeSplit.value = undefined
      return
    }
    suspendedPanes.value = capturePanes()
    paneArrangement.value = 'single'
    paneDocumentIds.value = []
    focusedPane.value = 0
    tabPanes.value = {}
    folderPanes.value = {}
  }, { flush: 'sync' })
  watch(paneArrangement, (arrangement) => {
    if (arrangement !== 'single') splitPreview.value = false
  }, { flush: 'sync' })

  return {
    outlinePosition,
    outlineWidth,
    sideBarMaximumWidth,
    INITIALIZE_WINDOW_LAYOUT,
    CAPTURE_WINDOW_LAYOUT,
    SET_OUTLINE_WIDTH,
    showToc,
    rightColumn,
    showSideBar,
    showTabBar,
    showBundleOutput,
    SHOW_BUNDLE_OUTPUT_ON_FIRST_RUN,
    bundleOutputHeightPx,
    viewportHeight,
    splitPreview,
    paneArrangement,
    paneDocumentIds,
    focusedPane,
    tabPanes,
    folderPanes,
    folderLayouts,
    hiddenPanes,
    collapsedPanes,
    HIDDEN_TAB_IDS,
    suspendedPanes,
    modeBeforeSplit,
    sideBarWidth,
    effectiveSideBarWidth,
    SET_LAYOUT,
    TOGGLE_LAYOUT_ENTRY,
    SET_SIDE_BAR_WIDTH,
    LISTEN_FOR_LAYOUT,
    DISPATCH_LAYOUT_MENU_ITEMS
  }
})
