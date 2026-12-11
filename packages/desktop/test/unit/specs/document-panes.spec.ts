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

import { nextPaneIndex, usePaneStore } from '@/store/panes'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { useProjectStore } from '@/store/project'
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

describe('nextPaneIndex', () => {
  it('sends a link from either half to the other', () => {
    expect(nextPaneIndex(0, 2)).toBe(1)
    expect(nextPaneIndex(1, 2)).toBe(0)
  })

  it('sends a link from each quarter to the next, wrapping to the first', () => {
    expect([0, 1, 2, 3].map((from) => nextPaneIndex(from, 4))).toEqual([1, 2, 3, 0])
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

  it('shows each linked document in the pane after the link without changing the current file', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const index = fileAt('/docs/index.md')
    editor.UPDATE_CURRENT_FILE(index)
    panes.SET_ARRANGEMENT('quarters')

    // Every link from the first pane opens in the second.
    for (const name of ['b', 'c']) panes.SHOW_IN_PANE(panes.linkTargetPane()!, addTab(`/docs/${name}.md`).id)
    // Links from the second and third panes open in the third and fourth.
    panes.SHOW_IN_PANE(panes.linkTargetPane(1)!, addTab('/docs/d.md').id)
    panes.SHOW_IN_PANE(panes.linkTargetPane(2)!, addTab('/docs/e.md').id)

    expect(editor.currentFile?.id).toBe(index.id)
    expect(layout.paneDocumentIds.map((id) => editor.tabs.find((tab) => tab.id === id)?.filename))
      .toEqual(['index.md', 'c.md', 'd.md', 'e.md'])
    expect(panes.linkTargetPane(3)).toBe(0)
  })

  it('has no link target with a single pane', () => {
    expect(usePaneStore().linkTargetPane()).toBeUndefined()
  })

  it('keeps the source layout and current folder when a bundle folder is pinned', () => {
    const project = useProjectStore()
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    project.APPLY_ROOTS({
      reason: 'restore',
      revision: 1,
      roots: ['/source', '/other'].map(key => ({
        key, pathname: key, watchToken: key, status: 'ready'
      }))
    })
    editor.UPDATE_CURRENT_FILE(fileAt('/source/origin.md'))
    const held = addTab('/source/held.md')
    panes.SET_ARRANGEMENT('halves')
    panes.SHOW_IN_PANE(1, held.id)
    panes.SET_ARRANGEMENT('single')
    project.SELECT_ROOT('/other')

    project.APPLY_ROOTS({
      reason: 'pin',
      revision: 2,
      targetKey: '/generated',
      roots: ['/source', '/other', '/generated'].map(key => ({
        key, pathname: key, watchToken: key, status: 'ready'
      }))
    })
    expect(project.activeRoot?.key).toBe('/other')

    project.SELECT_ROOT('/source')
    expect(layout.paneArrangement).toBe('single')
    expect(layout.HIDDEN_TAB_IDS('/source').has(held.id)).toBe(true)
    expect(editor.folderTabs.map(tab => tab.filename)).toEqual(['origin.md'])
    project.SELECT_ROOT('/generated')
    expect(editor.currentFile).toBeNull()
    expect(editor.folderTabs).toEqual([])
  })

  it('keeps an open file in the source pane when its own folder is pinned', () => {
    const project = useProjectStore()
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    project.APPLY_ROOTS({
      reason: 'restore',
      revision: 1,
      roots: [{ key: '/source', pathname: '/source', watchToken: '/source', status: 'ready' }]
    })
    const source = fileAt('/source/origin.md')
    editor.UPDATE_CURRENT_FILE(source)
    panes.SET_ARRANGEMENT('halves')
    const folder = '/source/generated.bundles'
    const bundle = addTab(folder + '/entry.bundle.md')
    panes.SELECT_TAB(1, bundle.id)

    project.APPLY_ROOTS({
      reason: 'pin',
      revision: 2,
      targetKey: folder,
      roots: ['/source', folder].map(key => ({ key, pathname: key, watchToken: key, status: 'ready' }))
    })

    expect(project.activeRoot?.key).toBe('/source')
    expect(editor.currentFile?.id).toBe(bundle.id)
    expect(layout.paneDocumentIds).toEqual([source.id, bundle.id])
    project.SELECT_ROOT(folder)
    expect(editor.currentFile).toBeNull()
    expect(editor.folderTabs).toEqual([])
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

  it('opens a new document in an empty pane and focuses it', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.SET_ARRANGEMENT('quarters')

    const b = fileAt('/docs/b.md')
    editor.UPDATE_CURRENT_FILE(b)
    expect(layout.paneDocumentIds).toEqual([a.id, b.id, null, null])
    expect(layout.focusedPane).toBe(1)

    const c = fileAt('/docs/c.md')
    editor.UPDATE_CURRENT_FILE(c)
    const d = fileAt('/docs/d.md')
    editor.UPDATE_CURRENT_FILE(d)
    expect(layout.paneDocumentIds).toEqual([a.id, b.id, c.id, d.id])

    // With every pane in use, the next document replaces the focused one.
    const e = fileAt('/docs/e.md')
    editor.UPDATE_CURRENT_FILE(e)
    expect(layout.paneDocumentIds).toEqual([a.id, b.id, c.id, e.id])
    expect(layout.focusedPane).toBe(3)
  })

  it('shows an already open tab in an empty pane when it is selected', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    const b = addTab('/docs/b.md')
    panes.SET_ARRANGEMENT('halves')

    editor.UPDATE_CURRENT_FILE(b)

    expect(layout.paneDocumentIds).toEqual([a.id, b.id])
    expect(layout.focusedPane).toBe(1)
  })

  it('keeps focus on the pane clicked when another pane shows the same document', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    editor.UPDATE_CURRENT_FILE(fileAt('/docs/a.md'))
    panes.SET_ARRANGEMENT('quarters')
    const b = addTab('/docs/b.md')
    panes.SHOW_IN_PANE(1, b.id)
    panes.SHOW_IN_PANE(3, b.id)

    panes.FOCUS_PANE(3)

    expect(layout.focusedPane).toBe(3)
    expect(editor.currentFile?.id).toBe(b.id)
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

  it('clears a saved visible pane that points at another folder', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const project = useProjectStore()
    usePaneStore()
    project.APPLY_ROOTS({
      reason: 'restore',
      revision: 1,
      roots: ['/source', '/other'].map(key => ({
        key, pathname: key, watchToken: key, status: 'ready'
      }))
    })
    project.SELECT_ROOT('/source')
    const source = fileAt('/source/index.md')
    const foreign = fileAt('/other/preview.bundle.md')
    layout.paneArrangement = 'halves'
    layout.paneDocumentIds = [source.id, foreign.id]
    layout.tabPanes = { [source.id]: 0, [foreign.id]: 1 }

    editor.tabs = [source, foreign]

    expect(layout.paneDocumentIds).toEqual([source.id, null])
    expect(editor.tabs).toHaveLength(2)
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

  it('restores each pane to its slot after cycling through smaller arrangements', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.SET_ARRANGEMENT('quarters')
    const b = addTab('/docs/b.md')
    const c = addTab('/docs/c.md')
    const d = addTab('/docs/d.md')
    panes.SHOW_IN_PANE(1, b.id)
    panes.SHOW_IN_PANE(2, c.id)
    panes.SELECT_TAB(3, d.id)
    const companion = addTab('/docs/companion.md')
    panes.MOVE_PANE(1, 2)

    panes.SET_ARRANGEMENT('single')
    expect(editor.folderTabs.map((tab) => tab.id)).toEqual([d.id, companion.id])
    expect(editor.currentFile?.id).toBe(d.id)
    const newTab = addTab('/docs/new.md')

    panes.SET_ARRANGEMENT('halves')
    expect(layout.paneDocumentIds).toEqual([d.id, c.id])
    panes.SET_ARRANGEMENT('quarters')
    expect(layout.paneDocumentIds).toEqual([a.id, c.id, b.id, d.id])
    expect(layout.focusedPane).toBe(3)
    expect(editor.tabsInPane(3).map((tab) => tab.id)).toEqual([d.id, companion.id, newTab.id])
    expect(layout.collapsedPanes).toEqual({})
  })

  it('recovers a hidden pane after the last visible tab is closed', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.SET_ARRANGEMENT('quarters')
    const b = addTab('/docs/b.md')
    panes.SHOW_IN_PANE(3, b.id)
    panes.SET_ARRANGEMENT('single')
    editor.CLEAR_CURRENT_FILE()
    editor.tabs.splice(0, 1)

    expect(panes.hasCollapsedPanes).toBe(true)
    panes.SET_ARRANGEMENT('quarters')
    expect(layout.paneDocumentIds).toEqual([null, null, null, b.id])
    expect(editor.currentFile?.id).toBe(b.id)
    expect(layout.focusedPane).toBe(3)
  })

  it('gives each pane a tab bar of the tabs it has shown', () => {
    const editor = useEditorStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    const b = addTab('/docs/b.md')
    panes.SET_ARRANGEMENT('halves')
    const names = (pane: number) => editor.tabsInPane(pane).map((tab) => tab.filename)
    expect(names(0)).toEqual(['a.md', 'b.md'])
    expect(names(1)).toEqual([])

    const c = addTab('/docs/c.md')
    panes.SHOW_IN_PANE(1, c.id)
    panes.SELECT_TAB(1, b.id)
    expect(names(0)).toEqual(['a.md'])
    expect(names(1)).toEqual(['b.md', 'c.md'])
    expect(editor.currentFile?.id).toBe(b.id)

    // Switching and cycling stay within the focused pane's bar.
    expect(editor.scopeTabs.map((tab) => tab.filename)).toEqual(['b.md', 'c.md'])
    editor.CYCLE_TABS(true)
    expect(editor.currentFile?.id).toBe(c.id)
  })

  it('shows the next tab of an unfocused pane when its document closes', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    editor.UPDATE_CURRENT_FILE(fileAt('/docs/a.md'))
    panes.SET_ARRANGEMENT('halves')
    const b = addTab('/docs/b.md')
    const c = addTab('/docs/c.md')
    panes.SHOW_IN_PANE(1, b.id)
    panes.SHOW_IN_PANE(1, c.id)

    editor.tabs.splice(editor.tabs.indexOf(c), 1)
    expect(layout.paneDocumentIds[1]).toBe(b.id)
    editor.tabs.splice(editor.tabs.indexOf(b), 1)
    expect(layout.paneDocumentIds[1]).toBeNull()
  })

  it('opens a new tab from a pane bar in that pane', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.SET_ARRANGEMENT('quarters')

    panes.TARGET_NEXT_DOCUMENT(2)
    const untitled = createDocumentState({ markdown: '' })
    editor.UPDATE_CURRENT_FILE(untitled)

    expect(layout.paneDocumentIds).toEqual([a.id, null, untitled.id, null])
    expect(layout.focusedPane).toBe(2)
    expect(editor.tabsInPane(2).map((tab) => tab.id)).toEqual([untitled.id])
  })

  it('moves a dragged tab to another pane, which shows it while the old pane shows its next tab', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    const b = addTab('/docs/b.md')
    panes.SET_ARRANGEMENT('halves')
    const names = (pane: number) => editor.tabsInPane(pane).map((tab) => tab.filename)

    panes.MOVE_TAB_TO_PANE(a.id, 1)

    expect(names(0)).toEqual(['b.md'])
    expect(names(1)).toEqual(['a.md'])
    expect(layout.paneDocumentIds).toEqual([b.id, a.id])
    expect(layout.focusedPane).toBe(1)
    expect(editor.currentFile?.id).toBe(a.id)

    panes.MOVE_TAB_TO_PANE(b.id, 1)
    expect(names(0)).toEqual([])
    expect(layout.paneDocumentIds).toEqual([null, b.id])
  })

  it('sets a folder\'s panes aside when another folder is selected and restores them on return', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const project = useProjectStore()
    const panes = usePaneStore()
    const root = (pathname: string) => ({ key: pathname, pathname, watchToken: pathname, status: 'ready' as const })
    project.APPLY_ROOTS({ revision: 1, roots: [root('/a'), root('/b')], reason: 'restore' })
    const a1 = fileAt('/a/one.md')
    const a2 = fileAt('/a/two.md')
    const b1 = fileAt('/b/one.md')
    editor.UPDATE_CURRENT_FILE(b1)
    editor.UPDATE_CURRENT_FILE(a1)
    expect(project.activeRoot?.key).toBe('/a')
    panes.SET_ARRANGEMENT('halves')
    editor.UPDATE_CURRENT_FILE(a2)
    expect(layout.paneDocumentIds).toEqual([a1.id, a2.id])

    project.SELECT_ROOT('/b')
    expect(layout.paneDocumentIds).toEqual([b1.id, null])
    expect(editor.currentFile?.id).toBe(b1.id)

    project.SELECT_ROOT('/a')
    expect(layout.paneDocumentIds).toEqual([a1.id, a2.id])
    expect(layout.focusedPane).toBe(1)
    expect(editor.currentFile?.id).toBe(a2.id)

    project.SELECT_ROOT('/b')
    expect(layout.paneDocumentIds).toEqual([b1.id, null])
  })

  it('moves a tab to the destination folder’s focused pane and fills the vacated pane', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const project = useProjectStore()
    const panes = usePaneStore()
    const root = (pathname: string) => ({ key: pathname, pathname, watchToken: pathname, status: 'ready' as const })
    project.APPLY_ROOTS({ revision: 1, roots: [root('/a'), root('/b')], reason: 'restore' })
    const b = fileAt('/b/one.md')
    editor.UPDATE_CURRENT_FILE(b)
    panes.SET_ARRANGEMENT('halves')
    panes.MOVE_TAB_TO_PANE(b.id, 1)
    project.SELECT_ROOT('/a')
    const a = fileAt('/a/one.md')
    editor.UPDATE_CURRENT_FILE(a)
    const next = addTab('/a/two.md')

    panes.MOVE_TAB_TO_FOLDER(a.id, '/b')

    expect(project.activeRoot?.key).toBe('/b')
    expect(layout.focusedPane).toBe(1)
    expect(layout.paneDocumentIds).toEqual([null, a.id])
    expect(editor.currentFile?.id).toBe(a.id)
    expect(editor.tabsInPane(1).map((tab) => tab.id)).toEqual([b.id, a.id])

    project.SELECT_ROOT('/a')
    expect(layout.paneDocumentIds).toEqual([next.id, null])
    expect(editor.currentFile?.id).toBe(next.id)
    panes.MOVE_TAB_TO_FOLDER(next.id, '/b')
    project.SELECT_ROOT('/a')
    expect(layout.paneDocumentIds).toEqual([null, null])
    expect(editor.currentFile).toBeNull()
  })

  it('moves all tabs in a pane and grows the destination from one pane to two to four', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const project = useProjectStore()
    const panes = usePaneStore()
    const root = (pathname: string) => ({ key: pathname, pathname, watchToken: pathname, status: 'ready' as const })
    project.APPLY_ROOTS({ revision: 1, roots: ['/a', '/b', '/c'].map(root), reason: 'restore' })
    const b = fileAt('/b/one.md')
    editor.UPDATE_CURRENT_FILE(b)
    const a = fileAt('/a/one.md')
    editor.UPDATE_CURRENT_FILE(a)
    const a2 = addTab('/a/two.md')

    panes.MOVE_PANE_TO_FOLDER(0, '/b')

    expect(layout.paneArrangement).toBe('halves')
    expect(layout.paneDocumentIds).toEqual([b.id, a.id])
    expect(editor.tabsInPane(1).map((tab) => tab.id)).toEqual([a.id, a2.id])
    expect(editor.currentFile?.id).toBe(a.id)
    project.SELECT_ROOT('/a')
    expect(layout.paneArrangement).toBe('single')
    expect(editor.folderTabs).toEqual([])
    const c = fileAt('/c/one.md')
    editor.UPDATE_CURRENT_FILE(c)
    panes.MOVE_PANE_TO_FOLDER(0, '/b')

    expect(layout.paneArrangement).toBe('quarters')
    expect(layout.paneDocumentIds).toEqual([b.id, a.id, c.id, null])
    expect(layout.focusedPane).toBe(2)
  })

  it('swaps occupied pane slots and moves into a blank slot while keeping selection and tab sets', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.SET_ARRANGEMENT('quarters')
    const companion = addTab('/docs/companion.md')
    const b = addTab('/docs/b.md')
    panes.SHOW_IN_PANE(1, b.id)
    const originalKeys = [...panes.paneViewKeys]

    panes.MOVE_PANE(0, 1)
    expect(layout.paneDocumentIds).toEqual([b.id, a.id, null, null])
    expect(layout.focusedPane).toBe(1)
    expect(editor.currentFile?.id).toBe(a.id)
    expect(editor.tabsInPane(1).map((tab) => tab.id)).toEqual([a.id, companion.id])

    panes.MOVE_PANE(0, 3)
    expect(layout.paneDocumentIds).toEqual([null, a.id, null, b.id])
    expect(layout.focusedPane).toBe(1)
    expect(editor.tabsInPane(3).map((tab) => tab.id)).toEqual([b.id])
    expect(panes.paneViewKeys).toEqual([originalKeys[3], originalKeys[0], originalKeys[2], originalKeys[1]])
  })

  it('restores displaced panes in reverse order when visible panes are dragged out', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const project = useProjectStore()
    const panes = usePaneStore()
    const root = (pathname: string) => ({ key: pathname, pathname, watchToken: pathname, status: 'ready' as const })
    project.APPLY_ROOTS({ revision: 1, roots: ['/a', '/b', '/c'].map(root), reason: 'restore' })
    const b = fileAt('/b/one.md')
    editor.UPDATE_CURRENT_FILE(b)
    panes.SET_ARRANGEMENT('quarters')
    const b2 = addTab('/b/two.md')
    const b3 = addTab('/b/three.md')
    const b4 = addTab('/b/four.md')
    panes.SHOW_IN_PANE(1, b2.id)
    panes.SHOW_IN_PANE(2, b3.id)
    panes.SELECT_TAB(3, b4.id)
    const b5 = addTab('/b/five.md')

    project.SELECT_ROOT('/a')
    panes.SET_ARRANGEMENT('single')
    const a = fileAt('/a/one.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.MOVE_PANE_TO_FOLDER(0, '/b')
    expect(layout.paneDocumentIds).toEqual([a.id, b.id, b2.id, b3.id])
    expect(layout.hiddenPanes['/b']).toEqual([{ documentId: b4.id, tabIds: [b4.id, b5.id] }])
    expect(editor.folderTabs.map((tab) => tab.id)).not.toContain(b5.id)
    expect(editor.tabs.map((tab) => tab.id)).toContain(b5.id)

    project.SELECT_ROOT('/c')
    panes.SET_ARRANGEMENT('single')
    const c = fileAt('/c/one.md')
    editor.UPDATE_CURRENT_FILE(c)
    panes.MOVE_PANE_TO_FOLDER(0, '/b')
    expect(layout.paneDocumentIds).toEqual([c.id, a.id, b.id, b2.id])
    expect(layout.CAPTURE_WINDOW_LAYOUT().panes.hiddenPanes?.['/b']).toEqual([
      { documentId: b4.id, tabIds: [b4.id, b5.id] },
      { documentId: b3.id, tabIds: [b3.id] }
    ])

    panes.SET_ARRANGEMENT('single')
    panes.SET_ARRANGEMENT('quarters')
    expect(layout.paneDocumentIds).toEqual([c.id, a.id, b.id, b2.id])
    expect(layout.hiddenPanes['/b']).toHaveLength(2)

    panes.MOVE_PANE_TO_FOLDER(0, '/a')
    project.SELECT_ROOT('/b')
    expect(layout.paneDocumentIds).toEqual([a.id, b.id, b2.id, b3.id])
    panes.MOVE_PANE_TO_FOLDER(0, '/c')
    project.SELECT_ROOT('/b')
    expect(layout.paneDocumentIds).toEqual([b.id, b2.id, b3.id, b4.id])
    expect(editor.tabsInPane(3).map((tab) => tab.id)).toEqual([b4.id, b5.id])
    expect(layout.hiddenPanes['/b']).toBeUndefined()
  })

  it.each([undefined, -1, 3])('uses the first pane when saved destination focus is %s', (focused) => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const project = useProjectStore()
    const panes = usePaneStore()
    const root = (pathname: string) => ({ key: pathname, pathname, watchToken: pathname, status: 'ready' as const })
    project.APPLY_ROOTS({ revision: 1, roots: [root('/a'), root('/b')], reason: 'restore' })
    const a = fileAt('/a/one.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.SET_ARRANGEMENT('halves')
    if (focused !== undefined) layout.folderPanes = { '/b': { focused, documentIds: [null, null] } }

    panes.MOVE_TAB_TO_FOLDER(a.id, '/b')

    expect(layout.focusedPane).toBe(0)
    expect(layout.paneDocumentIds).toEqual([a.id, null])
  })

  it('updates the suspended folder panes when a tab moves during Source and Preview', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const project = useProjectStore()
    const panes = usePaneStore()
    const root = (pathname: string) => ({ key: pathname, pathname, watchToken: pathname, status: 'ready' as const })
    project.APPLY_ROOTS({ revision: 1, roots: [root('/a'), root('/b')], reason: 'restore' })
    const b = fileAt('/b/one.md')
    editor.UPDATE_CURRENT_FILE(b)
    panes.SET_ARRANGEMENT('halves')
    panes.MOVE_TAB_TO_PANE(b.id, 1)
    project.SELECT_ROOT('/a')
    const a = fileAt('/a/one.md')
    editor.UPDATE_CURRENT_FILE(a)
    layout.splitPreview = true

    panes.MOVE_TAB_TO_FOLDER(a.id, '/b')
    expect(editor.currentFile?.id).toBe(a.id)
    expect(layout.paneArrangement).toBe('single')

    layout.splitPreview = false
    expect(layout.paneDocumentIds).toEqual([null, a.id])
    expect(layout.focusedPane).toBe(1)
    project.SELECT_ROOT('/a')
    expect(layout.paneDocumentIds).toEqual([null, null])
  })

  it('rotates empty slots and tab groups within the active folder', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const project = useProjectStore()
    const panes = usePaneStore()
    const root = (pathname: string) => ({ key: pathname, pathname, watchToken: pathname, status: 'ready' as const })
    project.APPLY_ROOTS({ revision: 1, roots: [root('/a'), root('/b')], reason: 'restore' })
    const inactive = fileAt('/b/one.md')
    const active = fileAt('/a/one.md')
    editor.UPDATE_CURRENT_FILE(inactive)
    editor.UPDATE_CURRENT_FILE(active)
    panes.SET_ARRANGEMENT('quarters')
    const background = addTab('/a/two.md')
    const shown = addTab('/a/three.md')
    panes.SHOW_IN_PANE(3, shown.id)

    panes.ROTATE_PANES()

    expect(layout.CAPTURE_WINDOW_LAYOUT().panes).toMatchObject({
      arrangement: 'quarters',
      documentIds: [shown.id, active.id, null, null],
      focused: 1,
      tabPanes: { [active.id]: 1, [background.id]: 1, [shown.id]: 0, [inactive.id]: 0 }
    })
    expect(editor.currentFile?.id).toBe(active.id)
  })

  it('keeps the saved layout cloneable while switching between three folders', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const project = useProjectStore()
    const panes = usePaneStore()
    const root = (pathname: string) => ({ key: pathname, pathname, watchToken: pathname, status: 'ready' as const })
    project.APPLY_ROOTS({ revision: 1, roots: [root('/a'), root('/b'), root('/c')], reason: 'restore' })
    for (const folder of ['/c', '/b', '/a']) editor.UPDATE_CURRENT_FILE(fileAt(`${folder}/one.md`))
    panes.SET_ARRANGEMENT('halves')

    for (const folder of ['/b', '/c', '/a', '/b', '/c']) {
      project.SELECT_ROOT(folder)
      // The checkpoint crosses IPC, which uses the structured clone algorithm.
      expect(() => structuredClone(layout.CAPTURE_WINDOW_LAYOUT())).not.toThrow()
    }
    expect(Object.keys(layout.CAPTURE_WINDOW_LAYOUT().panes.folderPanes).sort()).toEqual(['/a', '/b'])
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

  it('brings back the panes Source and Preview replaced when it closes', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.SET_ARRANGEMENT('quarters')
    const b = addTab('/docs/b.md')
    const c = addTab('/docs/c.md')
    panes.SHOW_IN_PANE(1, b.id)
    panes.SHOW_IN_PANE(3, c.id)
    panes.FOCUS_PANE(1)

    layout.splitPreview = true
    expect(layout.paneArrangement).toBe('single')

    layout.splitPreview = false
    expect(layout.paneArrangement).toBe('quarters')
    expect(layout.paneDocumentIds).toEqual([a.id, b.id, null, c.id])
    expect(layout.focusedPane).toBe(1)
    expect(editor.tabsInPane(3).map((tab) => tab.id)).toEqual([c.id])
  })

  it('drops tabs closed during Source and Preview and keeps its current file in view', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.SET_ARRANGEMENT('halves')
    const b = addTab('/docs/b.md')
    panes.SHOW_IN_PANE(1, b.id)

    layout.splitPreview = true
    editor.FORCE_CLOSE_TAB(b)
    const d = fileAt('/docs/d.md')
    editor.UPDATE_CURRENT_FILE(d)

    layout.splitPreview = false
    expect(layout.paneArrangement).toBe('halves')
    expect(layout.paneDocumentIds).toEqual([a.id, d.id])
    expect(layout.focusedPane).toBe(1)
    expect(editor.currentFile?.id).toBe(d.id)
  })

  it('builds a pane layout chosen from Source and Preview on the panes it replaced', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const panes = usePaneStore()
    const a = fileAt('/docs/a.md')
    editor.UPDATE_CURRENT_FILE(a)
    panes.SET_ARRANGEMENT('halves')
    const b = addTab('/docs/b.md')
    panes.SHOW_IN_PANE(1, b.id)

    layout.splitPreview = true
    panes.SET_ARRANGEMENT('quarters')
    expect(layout.splitPreview).toBe(false)
    expect(layout.paneDocumentIds).toEqual([a.id, b.id, null, null])
  })

  it('keeps the set-aside panes with their folder while Source and Preview is open', () => {
    const editor = useEditorStore()
    const layout = useLayoutStore()
    const project = useProjectStore()
    const panes = usePaneStore()
    const root = (pathname: string) => ({ key: pathname, pathname, watchToken: pathname, status: 'ready' as const })
    project.APPLY_ROOTS({ revision: 1, roots: [root('/a'), root('/b')], reason: 'restore' })
    const b1 = fileAt('/b/one.md')
    const a1 = fileAt('/a/one.md')
    editor.UPDATE_CURRENT_FILE(b1)
    editor.UPDATE_CURRENT_FILE(a1)
    panes.SET_ARRANGEMENT('halves')
    const a2 = addTab('/a/two.md')
    panes.SHOW_IN_PANE(1, a2.id)

    layout.splitPreview = true
    project.SELECT_ROOT('/b')
    expect(editor.currentFile?.id).toBe(b1.id)
    layout.splitPreview = false
    expect(layout.paneDocumentIds).toEqual([b1.id, null])

    project.SELECT_ROOT('/a')
    expect(layout.paneDocumentIds).toEqual([a1.id, a2.id])
  })

  it('saves and restores the arrangement with the window layout', () => {
    const layout = useLayoutStore()
    const saved = {
      ...createDefaultLayout(),
      panes: {
        arrangement: 'quarters' as const,
        documentIds: ['a', null, 'c', null],
        focused: 2,
        tabPanes: { a: 0, c: 2, d: 2 },
        folderPanes: { '/other': { documentIds: ['x', null, null, null], focused: 0 } }
      }
    }
    layout.INITIALIZE_WINDOW_LAYOUT(saved)
    expect(layout.CAPTURE_WINDOW_LAYOUT().panes).toEqual(saved.panes)
  })
})
