import { computed, ref, watch } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import { useLayoutStore } from './layout'
import { useEditorStore } from './editor'
import type { PaneArrangement } from '@shared/types/applicationState'

export const PANE_COUNT: Record<PaneArrangement, number> = { single: 1, halves: 2, quarters: 4 }

/**
 * Links fill the panes in turn: the pane after the one the previous link filled, skipping the
 * pane the link was clicked in, so repeated links populate every pane before one is reused.
 */
export const nextLinkPane = (lastFilled: number, from: number, count: number): number => {
  const next = (lastFilled + 1) % count
  return next === from ? (next + 1) % count : next
}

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
  const { paneArrangement, paneDocumentIds, focusedPane } = storeToRefs(layout)
  const paneCount = computed(() => PANE_COUNT[paneArrangement.value])
  const isSplit = computed(() => paneCount.value > 1)
  // Not saved: after a restart the next link goes to the pane after the focused one.
  let lastLinkPane = focusedPane.value
  const anchorRequest = ref<PaneAnchorRequest | null>(null)

  function SET_ARRANGEMENT(arrangement: PaneArrangement): void {
    const count = PANE_COUNT[arrangement]
    const current = editor.currentFile?.id ?? null
    if (count === 1) {
      paneDocumentIds.value = []
      focusedPane.value = 0
    } else {
      const ids = Array.from({ length: count }, (_, index) => paneDocumentIds.value[index] ?? null)
      // The editable document stays visible: it moves to the first pane if its pane is removed.
      if (focusedPane.value >= count || paneDocumentIds.value.length === 0) focusedPane.value = 0
      ids[focusedPane.value] = current
      paneDocumentIds.value = ids
    }
    lastLinkPane = focusedPane.value
    paneArrangement.value = arrangement
  }

  /** The pane a link clicked in `from` opens in, or undefined when the window has one pane. */
  function linkTargetPane(from: number = focusedPane.value): number | undefined {
    return isSplit.value ? nextLinkPane(lastLinkPane, from, paneCount.value) : undefined
  }

  /** Shows an open tab in a pane; in the focused pane that makes it the current file. */
  function SHOW_IN_PANE(pane: number, id: string, anchor?: string): void {
    const tab = editor.tabs.find((file) => file.id === id)
    if (!tab || pane < 0 || pane >= paneCount.value) return
    lastLinkPane = pane
    if (pane === focusedPane.value) {
      editor.UPDATE_CURRENT_FILE(tab)
      if (anchor) editor.SCROLL_TO_ANCHOR(anchor)
      return
    }
    const ids = [...paneDocumentIds.value]
    ids[pane] = id
    paneDocumentIds.value = ids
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

  // Selecting a tab shown in another pane focuses that pane instead of showing it twice.
  watch(
    () => editor.currentFile?.id,
    (id) => {
      if (!isSplit.value || !id) return
      const shownAt = paneDocumentIds.value.indexOf(id)
      if (shownAt >= 0) {
        focusedPane.value = shownAt
        return
      }
      const ids = [...paneDocumentIds.value]
      ids[focusedPane.value] = id
      paneDocumentIds.value = ids
    },
    { flush: 'sync' }
  )

  // A closed tab leaves its pane empty; the focused pane follows the next current file instead.
  watch(
    () => editor.tabs.map((file) => file.id),
    (ids) => {
      const open = new Set(ids)
      if (paneDocumentIds.value.every((id) => id === null || open.has(id))) return
      paneDocumentIds.value = paneDocumentIds.value.map((id) => (id && open.has(id) ? id : null))
    },
    { flush: 'sync' }
  )

  return {
    paneCount,
    isSplit,
    anchorRequest,
    SET_ARRANGEMENT,
    linkTargetPane,
    SHOW_IN_PANE,
    FOCUS_PANE
  }
})
