import path from 'path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'

vi.hoisted(() => {
  Object.assign(window, { path: { sep: '/' } })
})

vi.mock('@/services/notification', () => ({ default: { notify: vi.fn() } }))
vi.mock('@/store/checkpoint', () => ({
  scheduleWindowCheckpoint: vi.fn(),
  requestWindowCheckpoint: vi.fn()
}))

import { nextLinkPane, usePaneStore } from '@/store/panes'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { createDocumentState } from '@/store/help'
import { createDefaultLayout } from '@shared/applicationState/defaults'

const fileAt = (pathname: string) =>
  createDocumentState({ pathname, filename: path.posix.basename(pathname), markdown: '# doc\n' })

const addTab = (pathname: string) => {
  const editor = useEditorStore()
  const tab = fileAt(pathname)
  editor.tabs.push(tab)
  editor.updateTabIdToIndex()
  return tab
}

describe('nextLinkPane', () => {
  it('sends every link from one half to the other', () => {
    expect(nextLinkPane(0, 0, 2)).toBe(1)
    expect(nextLinkPane(1, 0, 2)).toBe(1)
    expect(nextLinkPane(0, 1, 2)).toBe(0)
    expect(nextLinkPane(1, 1, 2)).toBe(0)
  })

  it('fills the other quarters in turn before reusing one', () => {
    const order: number[] = []
    let last = 0
    for (let i = 0; i < 5; i++) {
      last = nextLinkPane(last, 0, 4)
      order.push(last)
    }
    expect(order).toEqual([1, 2, 3, 1, 2])
  })

  it('continues the shared order from whichever pane the link is in', () => {
    expect(nextLinkPane(1, 2, 4)).toBe(3)
    expect(nextLinkPane(2, 3, 4)).toBe(0)
  })
})

describe('document panes', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    Object.assign(window, {
      path: path.posix,
      fileUtils: { isSamePathSync: (a: string, b: string) => a === b },
      electron: { ipcRenderer: { send: vi.fn(), invoke: vi.fn(), on: vi.fn() } }
    })
  })

  it('keeps the current file in the first pane when splitting and when leaving', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)

    panes.SET_ARRANGEMENT('quarters')
    expect(layout.paneDocumentIds).toEqual([a.id, null, null, null])
    expect(layout.focusedPane).toBe(0)

    panes.SET_ARRANGEMENT('single')
    expect(layout.paneDocumentIds).toEqual([])
    expect(editor.currentFile?.id).toBe(a.id)
  })

  it('shows linked documents in the next panes without changing the current file', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const index = fileAt('/docs/index.md')
    editor.UPDATE_CURRENT_FILE(index)
    panes.SET_ARRANGEMENT('quarters')

    const targets: number[] = []
    for (const name of ['b', 'c', 'd', 'e']) {
      const target = panes.linkTargetPane()!
      targets.push(target)
      panes.SHOW_IN_PANE(target, addTab(`/docs/${name}.md`).id)
    }

    expect(targets).toEqual([1, 2, 3, 1])
    expect(editor.currentFile?.id).toBe(index.id)
    expect(layout.paneDocumentIds.map((id) => editor.tabs.find((tab) => tab.id === id)?.filename))
      .toEqual(['index.md', 'e.md', 'c.md', 'd.md'])
  })

  it('has no link target with a single pane', () => {
    expect(usePaneStore().linkTargetPane()).toBeUndefined()
  })

  it('makes a pane editable when it is focused, leaving the previous document in its pane', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.SET_ARRANGEMENT('halves')
    const b = addTab('/docs/b.md')
    panes.SHOW_IN_PANE(1, b.id)

    panes.FOCUS_PANE(1)

    expect(layout.focusedPane).toBe(1)
    expect(editor.currentFile?.id).toBe(b.id)
    expect(layout.paneDocumentIds).toEqual([a.id, b.id])
  })

  it('focuses the pane already showing a selected tab and fills the focused pane otherwise', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.SET_ARRANGEMENT('halves')
    const b = addTab('/docs/b.md')
    panes.SHOW_IN_PANE(1, b.id)

    editor.UPDATE_CURRENT_FILE(b)
    expect(layout.focusedPane).toBe(1)

    const c = addTab('/docs/c.md')
    editor.UPDATE_CURRENT_FILE(c)
    expect(layout.paneDocumentIds).toEqual([a.id, c.id])
  })

  it('empties the pane of a closed tab', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    editor.UPDATE_CURRENT_FILE(fileAt('/docs/a.md'))
    panes.SET_ARRANGEMENT('halves')
    const b = addTab('/docs/b.md')
    panes.SHOW_IN_PANE(1, b.id)

    editor.tabs.splice(editor.tabs.indexOf(b), 1)

    expect(layout.paneDocumentIds[1]).toBeNull()
  })

  it('moves the editable document into a remaining pane when going from quarters to halves', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    editor.UPDATE_CURRENT_FILE(fileAt('/docs/a.md'))
    panes.SET_ARRANGEMENT('quarters')
    const d = addTab('/docs/d.md')
    panes.SHOW_IN_PANE(3, d.id)
    panes.FOCUS_PANE(3)

    panes.SET_ARRANGEMENT('halves')

    expect(layout.focusedPane).toBe(0)
    expect(layout.paneDocumentIds[0]).toBe(d.id)
    expect(layout.paneDocumentIds).toHaveLength(2)
  })

  it('ends the pane layout when Source and Preview starts, and the reverse', async() => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    editor.UPDATE_CURRENT_FILE(fileAt('/docs/a.md'))
    panes.SET_ARRANGEMENT('halves')

    layout.splitPreview = true
    await nextTick()
    expect(layout.paneArrangement).toBe('single')
    expect(layout.paneDocumentIds).toEqual([])

    panes.SET_ARRANGEMENT('quarters')
    await nextTick()
    expect(layout.splitPreview).toBe(false)
  })

  it('saves and restores the arrangement with the window layout', () => {
    const layout = useLayoutStore()
    const saved = {
      ...createDefaultLayout(),
      panes: { arrangement: 'quarters' as const, documentIds: ['a', null, 'c', null], focused: 2 }
    }
    layout.INITIALIZE_WINDOW_LAYOUT(saved)
    expect(layout.CAPTURE_WINDOW_LAYOUT().panes).toEqual(saved.panes)
  })
})
