import { computed, ref, toRaw, watch } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import { useLayoutStore, type SuspendedPanes } from './layout'
import { useEditorStore } from './editor'
import { scheduleWindowCheckpoint } from './checkpoint'
import { useProjectStore } from './project'
import type { HiddenPaneState, PaneArrangement } from '@shared/types/applicationState'

export const PANE_COUNT: Record<PaneArrangement, number> = { single: 1, halves: 2, quarters: 4 }
export const PANE_DRAG_TYPE = 'application/x-markspec-pane'

/** Advances one pane index, wrapping from the last pane to the first. */
export const nextPaneIndex = (from: number, count: number): number => (from + 1) % count

type PaneSet = Pick<SuspendedPanes, 'arrangement' | 'documentIds' | 'focused' | 'folderPanes'>

/** A link fragment a preview pane reveals once it shows the linked document. */
export interface PaneAnchorRequest {
  pane: number
  anchor: string
  // Distinguishes repeated requests for the same anchor.
  sequence: number
}

export const usePaneStore = defineStore('panes', () => {
  const layout = useLayoutStore()
  const editor = useEditorStore()
  const project = useProjectStore()
  const {
    paneArrangement, paneDocumentIds, focusedPane, tabPanes, folderPanes, folderLayouts, hiddenPanes, suspendedPanes, splitPreview
  } = storeToRefs(layout)
  const paneCount = computed(() => PANE_COUNT[paneArrangement.value])
  const isSplit = computed(() => paneCount.value > 1)
  // A preview keeps its scroll container when its pane moves to another grid cell.
  const paneViewKeys = ref(Array.from({ length: PANE_COUNT.quarters }, (_, index) => index))
  const anchorRequest = ref<PaneAnchorRequest | null>(null)
  const draggedPane = ref<{ index: number; root: string | undefined } | null>(null)
  // The pane the next current file goes to, overriding the empty-pane rule once.
  let targetPane: number | null = null

  const setPaneDocument = (pane: number, id: string | null): void => {
    const ids = [...paneDocumentIds.value]
    ids[pane] = id
    paneDocumentIds.value = ids
    if (id) tabPanes.value = { ...tabPanes.value, [id]: pane }
  }

  function SET_ARRANGEMENT(arrangement: PaneArrangement): void {
    const count = PANE_COUNT[arrangement]
    // Leaving Source and Preview first brings back its set-aside panes for this arrangement to build on.
    if (count > 1) splitPreview.value = false
    else suspendedPanes.value = null
    const current = editor.currentFile?.id ?? null
    if (count === 1) {
      paneDocumentIds.value = []
      focusedPane.value = 0
      const assigned = { ...tabPanes.value }
      for (const tab of editor.folderTabs) delete assigned[tab.id]
      tabPanes.value = assigned
    } else {
      const entering = paneDocumentIds.value.length === 0
      const ids = Array.from({ length: count }, (_, index) => paneDocumentIds.value[index] ?? null)
      // The editable document stays visible: it moves to the first pane if its pane is removed.
      if (focusedPane.value >= count || entering) focusedPane.value = 0
      ids[focusedPane.value] = current
      paneDocumentIds.value = ids
      // Tabs start in the focused pane's bar, and tabs of a removed pane join it.
      const assigned = { ...tabPanes.value }
      for (const tab of editor.folderTabs) {
        const pane = entering ? undefined : tabPanes.value[tab.id]
        assigned[tab.id] = pane !== undefined && pane < count ? pane : focusedPane.value
      }
      if (current) assigned[current] = focusedPane.value
      tabPanes.value = assigned
    }
    paneArrangement.value = arrangement
    const key = project.activeRoot?.key
    if (key) folderLayouts.value[key] = arrangement
  }

  /** The pane a link clicked in `from` opens in, or undefined when the window has one pane. */
  function linkTargetPane(from: number = focusedPane.value): number | undefined {
    return isSplit.value ? nextPaneIndex(from, paneCount.value) : undefined
  }

  function repositionPanes(destinationOf: (pane: number) => number): void {
    const documents: Array<string | null> = Array.from({ length: paneCount.value }, () => null)
    const viewKeys = [...paneViewKeys.value]
    for (let pane = 0; pane < paneCount.value; pane++) {
      const destination = destinationOf(pane)
      documents[destination] = paneDocumentIds.value[pane] ?? null
      viewKeys[destination] = paneViewKeys.value[pane]
    }
    const assigned = { ...tabPanes.value }
    for (const tab of editor.folderTabs) {
      assigned[tab.id] = destinationOf(assigned[tab.id] ?? 0)
    }
    tabPanes.value = assigned
    paneDocumentIds.value = documents
    paneViewKeys.value = viewKeys
    focusedPane.value = destinationOf(focusedPane.value)
  }

  function ROTATE_PANES(): void {
    if (isSplit.value) repositionPanes((pane) => nextPaneIndex(pane, paneCount.value))
  }

  function MOVE_PANE(from: number, to: number): void {
    if (!isSplit.value || from === to || [from, to].some((pane) =>
      !Number.isInteger(pane) || pane < 0 || pane >= paneCount.value
    ) || !editor.tabsInPane(from).length) return
    repositionPanes((pane) => {
      if (pane === from) return to
      return pane === to ? from : pane
    })
  }

  /** Shows an open tab in a pane, moving it to that pane's tab bar. In the focused pane that makes it the current file. */
  function SHOW_IN_PANE(pane: number, id: string, anchor?: string): void {
    const tab = editor.tabs.find((file) => file.id === id)
    if (!tab || pane < 0 || pane >= paneCount.value) return
    if (pane === focusedPane.value) {
      targetPane = pane
      editor.UPDATE_CURRENT_FILE(tab)
      targetPane = null
      if (anchor) editor.SCROLL_TO_ANCHOR(anchor)
      return
    }
    setPaneDocument(pane, id)
    if (anchor) anchorRequest.value = { pane, anchor, sequence: (anchorRequest.value?.sequence ?? 0) + 1 }
  }

  /** Makes a pane's document the editable current file. */
  function FOCUS_PANE(pane: number): void {
    const id = paneDocumentIds.value[pane]
    const tab = id ? editor.tabs.find((file) => file.id === id) : undefined
    if (pane === focusedPane.value || !tab) return
    focusedPane.value = pane
    editor.UPDATE_CURRENT_FILE(tab)
  }

  /** Selects a tab from a pane's tab bar, making it that pane's editable document. */
  function SELECT_TAB(pane: number, id: string): void {
    const tab = editor.tabs.find((file) => file.id === id)
    if (!tab || pane < 0 || pane >= paneCount.value) return
    focusedPane.value = pane
    setPaneDocument(pane, id)
    editor.UPDATE_CURRENT_FILE(tab)
  }

  const nextTabInBar = (tabs: string[], id: string): string | null => {
    const remaining = tabs.filter((tabId) => tabId !== id)
    return remaining[Math.min(tabs.indexOf(id), remaining.length - 1)] ?? null
  }

  /** Moves a tab to another pane's bar and shows it there; the pane it left shows its next tab. */
  function MOVE_TAB_TO_PANE(id: string, pane: number): void {
    const from = tabPanes.value[id]
    if (from === undefined || from === pane || pane < 0 || pane >= paneCount.value) return
    const before = editor.tabsInPane(from).map((tab) => tab.id)
    tabPanes.value = { ...tabPanes.value, [id]: pane }
    if (paneDocumentIds.value[from] === id) {
      const ids = [...paneDocumentIds.value]
      ids[from] = nextTabInBar(before, id)
      paneDocumentIds.value = ids
    }
    SELECT_TAB(pane, id)
  }

  function MOVE_TAB_TO_FOLDER(id: string, key: string): void {
    const tab = editor.folderTabs.find((file) => file.id === id)
    if (!tab || key === project.activeRoot?.key || !project.availableRoots.some((root) => root.key === key)) return

    const suspended = suspendedPanes.value
    const assignments = suspended?.tabPanes ?? tabPanes.value
    const sourceDocuments = (suspended?.documentIds ?? paneDocumentIds.value).map((shown, pane) => {
      if (shown !== id) return shown
      const bar = editor.folderTabs.filter((file) => (assignments[file.id] ?? 0) === pane)
      return nextTabInBar(bar.map((file) => file.id), id)
    })
    if (suspended) suspendedPanes.value = { ...suspended, documentIds: sourceDocuments }
    else paneDocumentIds.value = sourceDocuments

    project.TRANSFER_TABS_TO_ROOT([id], key, id)
    if (isSplit.value) {
      SELECT_TAB(focusedPane.value, id)
    } else {
      const destination = suspendedPanes.value
      if (destination) {
        const documentIds = [...destination.documentIds]
        documentIds[destination.focused] = id
        suspendedPanes.value = {
          ...destination,
          documentIds,
          tabPanes: { ...destination.tabPanes, [id]: destination.focused }
        }
      }
      editor.UPDATE_CURRENT_FILE(tab)
    }
  }

  const paneGroups = (
    arrangement: PaneArrangement, documents: Array<string | null>, ids: string[]
  ): HiddenPaneState[] => Array.from({ length: PANE_COUNT[arrangement] }, (_, pane) => {
    const tabIds = ids.filter((id) => {
      const assigned = tabPanes.value[id] ?? 0
      return (assigned < PANE_COUNT[arrangement] ? assigned : 0) === pane
    })
    const shown = documents[pane]
    return { tabIds, documentId: shown && tabIds.includes(shown) ? shown : tabIds[0] ?? null }
  })

  const applyGroups = (groups: HiddenPaneState[], arrangement: PaneArrangement, focused: number): void => {
    const assigned = { ...tabPanes.value }
    for (const [pane, group] of groups.entries()) {
      for (const id of group.tabIds) assigned[id] = pane
    }
    tabPanes.value = assigned
    paneDocumentIds.value = arrangement === 'single' ? [] :
      Array.from({ length: PANE_COUNT[arrangement] }, (_, pane) => groups[pane]?.documentId ?? null)
    focusedPane.value = focused
    paneArrangement.value = arrangement
  }

  const saveHiddenPanes = (key: string, panes: HiddenPaneState[]): void => {
    if (panes.length) hiddenPanes.value[key] = panes
    else delete hiddenPanes.value[key]
  }

  function MOVE_PANE_TO_FOLDER(pane: number, key: string): void {
    const sourceKey = project.activeRoot?.key
    if (!sourceKey || sourceKey === key || splitPreview.value || !Number.isInteger(pane) || pane < 0 || pane >= paneCount.value ||
      !project.availableRoots.some((root) => root.key === key)) return

    const sourceArrangement = paneArrangement.value
    const source = paneGroups(sourceArrangement, isSplit.value ? paneDocumentIds.value : [editor.currentFile?.id ?? null],
      editor.folderTabs.map((tab) => tab.id))
    const [moved] = source.splice(pane, 1)
    if (!moved?.documentId) return

    const openSource = new Set(editor.tabs.filter((tab) => project.TAB_ROOT_KEY(tab) === sourceKey).map((tab) => tab.id))
    const hiddenSource = [...(hiddenPanes.value[sourceKey] ?? [])]
    while (hiddenSource.length) {
      const restored = hiddenSource.pop()
      if (!restored) break
      const tabIds = restored.tabIds.filter((id) => openSource.has(id))
      if (!tabIds.length) continue
      const documentId = tabIds.find((id) => id === restored.documentId) ?? tabIds[0]
      source.push({ tabIds, documentId })
      break
    }
    saveHiddenPanes(sourceKey, hiddenSource)
    const sourceFocus = focusedPane.value > pane ? focusedPane.value - 1 : focusedPane.value
    const visibleFocus = source[sourceFocus]?.documentId ? sourceFocus :
      Math.max(0, source.findIndex((group) => group.documentId))
    applyGroups(source, sourceArrangement, visibleFocus)

    const remembered = folderPanes.value[key]
    const previousCount = remembered?.documentIds.length
    const arrangement = folderLayouts.value[key] ?? (previousCount === 4 ? 'quarters' : previousCount === 2 ? 'halves' : 'single')
    const hiddenDestination = [...(hiddenPanes.value[key] ?? [])]
    const hiddenIds = new Set(hiddenDestination.flatMap((group) => group.tabIds))
    const destination = paneGroups(arrangement, remembered?.documentIds ?? [],
      editor.tabs.filter((tab) => project.TAB_ROOT_KEY(tab) === key && !hiddenIds.has(tab.id)).map((tab) => tab.id))
    let destinationPane = destination.length
    const resultingArrangement = arrangement === 'single' ? 'halves' : 'quarters'
    const keptTabs = new Set(moved.tabIds)
    if (arrangement === 'quarters') {
      destinationPane = destination.findIndex((group) => !group.tabIds.length)
      if (destinationPane < 0) {
        const displaced = destination.pop()
        if (displaced) {
          hiddenDestination.push(displaced)
          for (const id of displaced.tabIds) keptTabs.add(id)
        }
        destination.unshift(moved)
        destinationPane = 0
      }
    }
    destination[destinationPane] = moved

    for (const tab of editor.tabs) {
      if (keptTabs.has(tab.id)) tab.isPreview = false
    }
    project.TRANSFER_TABS_TO_ROOT(moved.tabIds, key, moved.documentId)
    saveHiddenPanes(key, hiddenDestination)
    folderLayouts.value[sourceKey] = sourceArrangement
    folderLayouts.value[key] = resultingArrangement
    applyGroups(destination, resultingArrangement, destinationPane)
    SELECT_TAB(destinationPane, moved.documentId)
  }

  /** Sends the next new tab to `pane`, as the new-tab button of that pane's tab bar does. */
  function TARGET_NEXT_DOCUMENT(pane: number): void {
    if (pane >= 0 && pane < paneCount.value) targetPane = pane
  }

  const belongsTo = (id: string | null, root: string | undefined): id is string => {
    const tab = id ? editor.tabs.find((file) => file.id === id) : undefined
    return !!tab && (project.TAB_ROOT_KEY(tab) ?? undefined) === root
  }

  // Sets aside the panes shown for folder `previous` and returns the ones folder `key` had.
  const switchFolderPanes = (
    shown: PaneSet,
    key: string | undefined,
    previous: string | undefined
  ): PaneSet => {
    const saved = { ...shown.folderPanes }
    if (previous) {
      saved[previous] = {
        documentIds: (shown.arrangement === 'single' ? [editor.currentFile?.id ?? null] : shown.documentIds)
          .map((id) => (belongsTo(id, previous) ? id : null)),
        focused: shown.focused
      }
    }
    const restored = key ? saved[key] : undefined
    const arrangement = (key && folderLayouts.value[key]) || shown.arrangement
    const count = PANE_COUNT[arrangement]
    const focused = restored?.focused ?? 0
    if (key) delete saved[key]
    return {
      folderPanes: saved,
      arrangement,
      documentIds: Array.from({ length: count === 1 ? 0 : count }, (_, pane) => {
        const id = restored?.documentIds[pane] ?? null
        return belongsTo(id, key) ? id : null
      }),
      focused: Number.isInteger(focused) && focused >= 0 && focused < count ? focused : 0
    }
  }

  // The focused pane holds the current file: focus the pane showing it, or put it in an empty pane.
  const showCurrentFile = (): void => {
    const current = editor.currentFile?.id ?? null
    if (!current) return
    const shownAt = paneDocumentIds.value.indexOf(current)
    if (shownAt >= 0) {
      focusedPane.value = shownAt
      return
    }
    const empty = paneDocumentIds.value[focusedPane.value] === null
      ? focusedPane.value
      : paneDocumentIds.value.indexOf(null)
    const pane = empty >= 0 ? empty : focusedPane.value
    focusedPane.value = pane
    setPaneDocument(pane, current)
  }

  // Each folder keeps its own panes: switching folders sets the panes aside and brings back the
  // ones the selected folder had. Runs before the folder's current file is selected.
  watch(
    () => project.activeRoot?.key,
    (key, previous) => {
      if (key === previous) return
      const suspended = suspendedPanes.value
      if (splitPreview.value) {
        // Panes set aside for Source and Preview follow the folder too.
        if (suspended) {
          const raw = toRaw(suspended)
          suspendedPanes.value = {
            ...raw,
            ...switchFolderPanes(raw, key, previous)
          }
        }
        return
      }
      const next = switchFolderPanes(
        {
          arrangement: paneArrangement.value,
          documentIds: paneDocumentIds.value,
          focused: focusedPane.value,
          folderPanes: toRaw(folderPanes.value)
        },
        key,
        previous
      )
      folderPanes.value = next.folderPanes
      paneDocumentIds.value = next.documentIds
      focusedPane.value = next.focused
      paneArrangement.value = next.arrangement
      const assigned = { ...tabPanes.value }
      for (const tab of editor.folderTabs) {
        if ((assigned[tab.id] ?? 0) >= paneCount.value) assigned[tab.id] = next.focused
      }
      tabPanes.value = assigned
      // A tab selected from another folder, such as through Quick Open, switches folders after it
      // became current; it joins the restored panes.
      if (isSplit.value && belongsTo(editor.currentFile?.id ?? null, key)) showCurrentFile()
    },
    { flush: 'sync' }
  )

  // Closing Source and Preview brings back the pane layout it replaced, without the tabs closed
  // in the meantime and with the current file in view.
  watch(
    splitPreview,
    (enabled) => {
      const saved = suspendedPanes.value
      if (enabled || !saved) return
      suspendedPanes.value = null
      const count = PANE_COUNT[saved.arrangement]
      const open = new Set(editor.tabs.map((file) => file.id))
      const focused = Math.min(saved.focused, count - 1)
      const assigned: Record<string, number> = {}
      for (const tab of editor.tabs) {
        const pane = saved.tabPanes[tab.id]
        assigned[tab.id] = pane ?? focused
      }
      paneDocumentIds.value = Array.from({ length: count === 1 ? 0 : count }, (_, pane) => {
        const id = saved.documentIds[pane] ?? null
        return id && open.has(id) ? id : null
      })
      focusedPane.value = focused
      tabPanes.value = assigned
      folderPanes.value = saved.folderPanes
      paneArrangement.value = saved.arrangement
      if (isSplit.value) showCurrentFile()
    },
    { flush: 'sync' }
  )

  // Selecting a tab shown in another pane focuses that pane instead of showing it twice. Any
  // other document fills an empty pane, so it joins the documents in view instead of replacing one.
  watch(
    () => editor.currentFile?.id,
    (id) => {
      if (!id) return
      const root = project.activeRoot?.key
      const hidden = root && hiddenPanes.value[root]
      if (root && hidden && hidden.some((pane) => pane.tabIds.includes(id))) {
        saveHiddenPanes(root, hidden.map((pane) => ({
          documentId: pane.documentId === id ? null : pane.documentId,
          tabIds: pane.tabIds.filter((tabId) => tabId !== id)
        })).filter((pane) => pane.tabIds.length))
      }
      if (!isSplit.value) return
      if (targetPane !== null) {
        focusedPane.value = targetPane
        targetPane = null
      }
      if (paneDocumentIds.value[focusedPane.value] === id) {
        setPaneDocument(focusedPane.value, id)
        return
      }
      const shownAt = paneDocumentIds.value.indexOf(id)
      if (shownAt >= 0) {
        focusedPane.value = shownAt
        return
      }
      // Closing the focused pane's tab empties that pane first, so its successor stays there.
      const emptyPane = paneDocumentIds.value[focusedPane.value] === null
        ? focusedPane.value
        : paneDocumentIds.value.indexOf(null)
      const pane = emptyPane >= 0 ? emptyPane : focusedPane.value
      focusedPane.value = pane
      setPaneDocument(pane, id)
    },
    { flush: 'sync' }
  )

  // Opening a file replaces the preview tab, which would close the document a split window keeps
  // while a pane waits for the next one. Shown documents stay open until every pane is in use.
  watch(
    () => isSplit.value && paneDocumentIds.value.includes(null) &&
      editor.tabs.some((file) => file.isPreview && paneDocumentIds.value.includes(file.id)),
    (shouldKeep) => {
      if (!shouldKeep) return
      for (const file of editor.tabs) {
        if (file.isPreview && paneDocumentIds.value.includes(file.id)) file.isPreview = false
      }
      scheduleWindowCheckpoint()
    },
    { flush: 'sync', immediate: true }
  )

  // A tab opened in the background joins the focused pane's bar. When an unfocused pane's tab
  // closes, the pane shows its next tab; the focused pane follows the next current file instead.
  watch(
    () => editor.tabs.map((file) => file.id),
    (ids, previous = []) => {
      if (!isSplit.value) return
      const open = new Set(ids)
      const assigned: Record<string, number> = {}
      for (const id of ids) assigned[id] = tabPanes.value[id] ?? focusedPane.value
      const shown = paneDocumentIds.value.map((id, pane) => {
        if (id === null || open.has(id)) return id
        if (pane === focusedPane.value) return null
        const before = previous.filter((tabId) => tabPanes.value[tabId] === pane)
        const remaining = before.filter((tabId) => open.has(tabId))
        return remaining[Math.min(before.indexOf(id), remaining.length - 1)] ?? null
      })
      const changedTabs = Object.keys(assigned).length !== Object.keys(tabPanes.value).length ||
        ids.some((id) => tabPanes.value[id] !== assigned[id])
      if (changedTabs) tabPanes.value = assigned
      if (shown.some((id, pane) => id !== paneDocumentIds.value[pane])) paneDocumentIds.value = shown
    },
    { flush: 'sync' }
  )

  return {
    paneCount,
    isSplit,
    paneViewKeys,
    anchorRequest,
    draggedPane,
    SET_ARRANGEMENT,
    ROTATE_PANES,
    MOVE_PANE,
    linkTargetPane,
    SHOW_IN_PANE,
    FOCUS_PANE,
    SELECT_TAB,
    MOVE_TAB_TO_PANE,
    MOVE_TAB_TO_FOLDER,
    MOVE_PANE_TO_FOLDER,
    TARGET_NEXT_DOCUMENT
  }
})
