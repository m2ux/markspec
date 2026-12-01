import { computed, shallowRef } from 'vue'
import { useEditorStore } from '@/store/editor'

/** A reading position: the tab it was in and how far that tab was scrolled. */
interface NavigationEntry {
  tabId: string
  // Lets an entry survive its tab being closed and reopened under a new id.
  pathname: string | null
  scrollTop: number
}

/** The editor's viewport; `scrollTo` must supersede a link jump that is still animating. */
interface NavigationView {
  scrollTop: () => number
  scrollTo: (top: number) => void
}

// Browsers cap session history too; a long reading session should not grow without bound.
const MAX_ENTRIES = 100

const backEntries = shallowRef<NavigationEntry[]>([])
const forwardEntries = shallowRef<NavigationEntry[]>([])

let view: NavigationView | null = null

export const canGoBack = computed(() => backEntries.value.length > 0)
export const canGoForward = computed(() => forwardEntries.value.length > 0)

export const registerNavigationView = (next: NavigationView | null): void => {
  view = next
}

const currentEntry = (): NavigationEntry | null => {
  const file = useEditorStore().currentFile
  if (!file) return null
  return { tabId: file.id, pathname: file.pathname || null, scrollTop: view?.scrollTop() ?? 0 }
}

/** Records where the reader is before a link moves them, and drops the forward branch. */
export const recordNavigation = (): void => {
  const entry = currentEntry()
  if (!entry) return
  backEntries.value = [...backEntries.value, entry].slice(-MAX_ENTRIES)
  forwardEntries.value = []
}

const findTab = (entry: NavigationEntry) => {
  const { tabs } = useEditorStore()
  return (
    tabs.find((tab) => tab.id === entry.tabId) ??
    (entry.pathname ? tabs.find((tab) => tab.pathname === entry.pathname) : undefined)
  )
}

// Another tab brings back its own saved scroll position when it is selected; only a
// move within the current document needs the recorded offset applied.
const show = (entry: NavigationEntry): void => {
  const editorStore = useEditorStore()
  const tab = findTab(entry)
  if (!tab) return
  if (tab.id === editorStore.currentFile?.id) {
    view?.scrollTo(entry.scrollTop)
  } else {
    editorStore.UPDATE_CURRENT_FILE(tab)
  }
}

const travel = (from: typeof backEntries, to: typeof backEntries): void => {
  const here = currentEntry()
  // Entries whose tab has since been closed are skipped, as a browser skips pruned history.
  const remaining = [...from.value]
  let target = remaining.pop()
  while (target && !findTab(target)) target = remaining.pop()
  from.value = remaining
  if (!target) return
  if (here) to.value = [...to.value, here]
  show(target)
}

export const goBack = (): void => travel(backEntries, forwardEntries)

export const goForward = (): void => travel(forwardEntries, backEntries)
