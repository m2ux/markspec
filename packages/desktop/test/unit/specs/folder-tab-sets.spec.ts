import path from 'path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { ProjectRoot, ProjectRootsSnapshot } from '@shared/types/project'

vi.hoisted(() => {
  Object.assign(window, { path: { sep: '/' } })
})

vi.mock('@/services/notification', () => ({ default: { notify: vi.fn() } }))
vi.mock('@/store/checkpoint', () => ({
  scheduleWindowCheckpoint: vi.fn(),
  requestWindowCheckpoint: vi.fn()
}))

import { useProjectStore } from '@/store/project'
import { useEditorStore } from '@/store/editor'
import { usePaneStore } from '@/store/panes'
import { createDocumentState } from '@/store/help'

const root = (pathname: string): ProjectRoot => ({
  key: pathname,
  pathname,
  watchToken: pathname,
  status: 'ready'
})
let revision = 0
const snapshot = (
  roots: ProjectRoot[],
  reason: ProjectRootsSnapshot['reason'] = 'add',
  targetKey?: string
): ProjectRootsSnapshot => ({ revision: ++revision, roots, reason, targetKey })

const workspace = (...paths: string[]) => ({
  id: 'workspace',
  roots: paths.map(pathname => ({
    id: `id:${pathname}`,
    location: { path: pathname, canonicalPath: pathname, key: pathname }
  }))
})

const fileAt = (pathname: string) =>
  createDocumentState({ pathname, filename: path.posix.basename(pathname), markdown: '# doc\n' })

const untitled = () => createDocumentState({ markdown: '' })

const ids = (tabs: { id: string }[]): string[] => tabs.map((tab) => tab.id)

const open = (tab: ReturnType<typeof fileAt>) => useEditorStore().UPDATE_CURRENT_FILE(tab)

describe('folder tab sets', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    Object.assign(window, {
      path: path.posix,
      fileUtils: { isSamePathSync: (a: string, b: string) => a === b },
      electron: { ipcRenderer: { send: vi.fn(), invoke: vi.fn(), on: vi.fn() } }
    })
  })

  it('shows every tab while no folder is open', () => {
    const editor = useEditorStore()
    const a = fileAt('/a/one.md')
    const loose = untitled()
    open(a)
    open(loose)
    expect(ids(editor.folderTabs)).toEqual([a.id, loose.id])
  })

  it('gives each folder the tabs inside it and switches sets with the folder', () => {
    const project = useProjectStore()
    const editor = useEditorStore()
    project.APPLY_ROOTS(snapshot([root('/a'), root('/b')], 'restore'))
    const a = fileAt('/a/one.md')
    const b = fileAt('/b/two.md')
    open(a)
    open(b)

    expect(project.activeRoot?.key).toBe('/b')
    expect(ids(editor.folderTabs)).toEqual([b.id])

    project.SELECT_ROOT('/a')
    expect(editor.currentFile?.id).toBe(a.id)
    expect(ids(editor.folderTabs)).toEqual([a.id])

    project.SELECT_ROOT('/b')
    expect(editor.currentFile?.id).toBe(b.id)
  })

  it('returns to the tab last used in a folder', () => {
    const project = useProjectStore()
    const editor = useEditorStore()
    project.APPLY_ROOTS(snapshot([root('/a'), root('/b')], 'restore'))
    const first = fileAt('/a/first.md')
    const second = fileAt('/a/second.md')
    open(first)
    open(second)
    open(first)
    open(fileAt('/b/other.md'))

    project.SELECT_ROOT('/a')
    expect(editor.currentFile?.id).toBe(first.id)
  })

  it('keeps untitled tabs in the folder that was active when they opened', () => {
    const project = useProjectStore()
    const editor = useEditorStore()
    project.APPLY_ROOTS(snapshot([root('/a'), root('/b')], 'restore'))
    project.SELECT_ROOT('/b')
    const draft = untitled()
    open(draft)

    project.SELECT_ROOT('/a')
    expect(ids(editor.folderTabs)).not.toContain(draft.id)
    expect(editor.currentFile).toBeNull()

    project.SELECT_ROOT('/b')
    expect(editor.currentFile?.id).toBe(draft.id)
  })

  it('shows no document for a folder without tabs and leaves other tabs open', () => {
    const project = useProjectStore()
    const editor = useEditorStore()
    project.APPLY_ROOTS(snapshot([root('/a')], 'restore'))
    const a = fileAt('/a/one.md')
    open(a)

    project.APPLY_ROOTS(snapshot([root('/a'), root('/b')], 'add', '/b'))
    expect(project.activeRoot?.key).toBe('/b')
    expect(editor.currentFile).toBeNull()
    expect(ids(editor.tabs)).toEqual([a.id])
  })

  it('moves loose tabs into the first folder added', () => {
    const project = useProjectStore()
    const editor = useEditorStore()
    const draft = untitled()
    open(draft)

    project.APPLY_ROOTS(snapshot([root('/a')], 'add', '/a'))
    expect(project.TAB_ROOT_KEY(draft)).toBe('/a')
    expect(editor.currentFile?.id).toBe(draft.id)
  })

  it('moves a removed folder\'s tabs, current one included, into its neighbour', () => {
    const project = useProjectStore()
    const editor = useEditorStore()
    project.APPLY_ROOTS(snapshot([root('/a'), root('/b')], 'restore'))
    const a = fileAt('/a/one.md')
    const b = fileAt('/b/two.md')
    open(a)
    open(b)

    project.APPLY_ROOTS(snapshot([root('/a')], 'remove', '/b'))
    expect(project.activeRoot?.key).toBe('/a')
    expect(editor.currentFile?.id).toBe(b.id)
    expect(ids(editor.folderTabs)).toEqual([a.id, b.id])
  })

  it('prefers the deepest folder for nested roots', () => {
    const project = useProjectStore()
    project.APPLY_ROOTS(snapshot([root('/a'), root('/a/sub')], 'restore'))
    expect(project.TAB_ROOT_KEY(fileAt('/a/sub/doc.md'))).toBe('/a/sub')
    expect(project.TAB_ROOT_KEY(fileAt('/a/doc.md'))).toBe('/a')
  })

  it('cycles and closes within the active folder', () => {
    const project = useProjectStore()
    const editor = useEditorStore()
    project.APPLY_ROOTS(snapshot([root('/a'), root('/b')], 'restore'))
    const first = fileAt('/a/first.md')
    const other = fileAt('/b/other.md')
    const second = fileAt('/a/second.md')
    open(first)
    open(other)
    open(second)

    editor.CYCLE_TABS(true)
    expect(editor.currentFile?.id).toBe(first.id)

    editor.FORCE_CLOSE_TAB(first)
    expect(editor.currentFile?.id).toBe(second.id)
    expect(project.activeRoot?.key).toBe('/a')
  })

  it('saves folder assignments for loose tabs and restores them', () => {
    const project = useProjectStore()
    const folders = workspace('/a', '/b')
    project.APPLY_ROOTS(snapshot([root('/a'), root('/b')], 'restore'))
    project.SELECT_ROOT('/b')
    const draft = untitled()
    const inside = fileAt('/a/one.md')
    open(draft)
    open(inside)

    const view = project.CAPTURE_PROJECT_VIEW(folders)
    expect(view.documentRoots).toEqual([{ documentId: draft.id, rootId: 'id:/b' }])

    setActivePinia(createPinia())
    const restoredProject = useProjectStore()
    const restoredEditor = useEditorStore()
    restoredProject.APPLY_ROOTS(snapshot([root('/a'), root('/b')], 'restore'))
    restoredProject.RESTORE_PROJECT_VIEW(folders, view)
    restoredEditor.$patch((state) => {
      state.tabs = [draft, inside]
    })
    restoredEditor.UPDATE_CURRENT_FILE(inside)

    expect(restoredProject.activeRoot?.key).toBe('/a')
    expect(ids(restoredEditor.folderTabs)).toEqual([inside.id])
    expect(restoredProject.TAB_ROOT_KEY(draft)).toBe('/b')
  })

  it('restores an explicit assignment for a file and falls back to its path if the folder is removed', () => {
    const project = useProjectStore()
    const editor = useEditorStore()
    const panes = usePaneStore()
    const a = fileAt('/a/one.md')
    const folders = workspace('/a', '/b')
    project.APPLY_ROOTS(snapshot([root('/a'), root('/b')], 'restore'))
    open(a)

    panes.MOVE_TAB_TO_FOLDER(a.id, '/a')
    expect(project.activeRoot?.key).toBe('/a')
    panes.MOVE_TAB_TO_FOLDER(a.id, '/b')
    expect(project.activeRoot?.key).toBe('/b')
    expect(editor.currentFile?.pathname).toBe('/a/one.md')
    expect(ids(editor.folderTabs)).toEqual([a.id])
    const view = project.CAPTURE_PROJECT_VIEW(folders)
    expect(view.documentRoots).toEqual([{ documentId: a.id, rootId: 'id:/b', explicit: true }])

    setActivePinia(createPinia())
    const restored = useProjectStore()
    restored.APPLY_ROOTS(snapshot([root('/a'), root('/b')], 'restore'))
    restored.RESTORE_PROJECT_VIEW(folders, view, a)
    expect(restored.activeRoot?.key).toBe('/b')
    useEditorStore().tabs = [a]
    open(a)
    expect(restored.activeRoot?.key).toBe('/b')
    expect(restored.TAB_ROOT_KEY(a)).toBe('/b')

    restored.APPLY_ROOTS(snapshot([root('/a')], 'remove', '/b'))
    expect(restored.TAB_ROOT_KEY(a)).toBe('/a')
    expect(restored.CAPTURE_PROJECT_VIEW(folders).documentRoots).toEqual([])
  })
})
