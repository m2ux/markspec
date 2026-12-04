import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import type { WorkspaceDescriptor } from '../../../src/shared/types/applicationState'
import type { ProjectWatchRequest } from '@shared/types/project'
const { listeners } = vi.hoisted(() => {
  Object.assign(window, {
    path: { sep: '/' },
    electron: { ipcRenderer: { send: () => {}, on: () => {} } }
  })
  return { listeners: new Map<string, (...args: unknown[]) => void>() }
})
vi.mock('@/services/notification', () => ({ default: { notify: vi.fn() } }))
vi.mock('@/store/checkpoint', () => ({ scheduleWindowCheckpoint: vi.fn() }))
import { useProjectStore } from '@/store/project'

const workspace: WorkspaceDescriptor = {
  id: 'workspace',
  roots: [
    { id: 'a-id', location: { path: '/a', canonicalPath: '/a', key: 'a-id' } },
    { id: 'b-id', location: { path: '/b', canonicalPath: '/b', key: 'b-id' } }
  ]
}
beforeEach(() => {
  Object.assign(window, {
    path,
    electron: {
      ipcRenderer: {
        send: vi.fn(),
        on: (name: string, listener: (...args: unknown[]) => void) => listeners.set(name, listener)
      }
    }
  })
  setActivePinia(createPinia())
  listeners.clear()
})
const initialize = async() => {
  const store = useProjectStore()
  store.APPLY_ROOTS({
    revision: 1,
    reason: 'restore',
    roots: ['/a', '/b'].map((pathname) => ({
      key: pathname,
      pathname,
      watchToken: pathname,
      status: 'loading'
    }))
  })
  store.LISTEN_FOR_UPDATE_PROJECT()
  store.START_WATCHING_TREE()
  await nextTick()
  return store
}
const addDirectory = (pathname: string) => {
  const request = vi.mocked(window.electron.ipcRenderer.send).mock.lastCall?.[1] as ProjectWatchRequest
  const { pathname: directory, token: directoryToken } = request.directories[0]
  listeners.get('mt::update-object-tree')?.(null, {
    rootKey: request.rootKey,
    watchToken: request.watchToken,
    directory,
    directoryToken,
    type: 'addDir',
    change: { pathname }
  })
}
describe('workspace-root view state', () => {
  it('keeps a fresh workspace root expanded and lazy descendants collapsed without historical state', async() => {
    const store = await initialize()
    store.RESTORE_PROJECT_VIEW(workspace, { roots: [] })
    addDirectory('/a/notes')
    expect(store.roots[0].tree.isCollapsed).toBe(false)
    expect(store.roots[0].tree.folders[0].isCollapsed).toBe(true)
    expect(store.restoringSession).toBe(false)
  })
  it('matches a displayed alias through the native canonical root key', () => {
    const store = useProjectStore()
    store.APPLY_ROOTS({ revision: 1, reason: 'restore', roots: [{ key: '/a', pathname: '/alias-a', watchToken: 'alias', status: 'loading' }] })
    store.RESTORE_PROJECT_VIEW(workspace, { roots: [{ rootId: 'a-id', expandedPaths: ['notes'] }] })
    expect([...store.roots[0].expandedPaths]).toEqual(['notes'])
  })
  it('rebuilds lazy file trees with descendant folds and never restores a collapsed root', async() => {
    const first = await initialize()
    addDirectory('/a/notes')
    first.SET_FOLDER_COLLAPSED(first.roots[0].tree.folders[0], true)
    const state = first.CAPTURE_PROJECT_VIEW(workspace)
    setActivePinia(createPinia())
    const restored = await initialize()
    restored.RESTORE_PROJECT_VIEW(workspace, state)
    addDirectory('/a/notes')
    expect(restored.roots[0].tree.folders[0].isCollapsed).toBe(true)
    expect(restored.roots[1].tree.isCollapsed).toBeFalsy()
    expect(restored.CAPTURE_PROJECT_VIEW(workspace)).toEqual(state)
  })
  it('ignores foreign roots and unsafe relative paths and resets when restoration is disabled', async() => {
    const store = await initialize()
    addDirectory('/a/notes')
    store.RESTORE_PROJECT_VIEW(workspace, {
      roots: [
        { rootId: 'a-id', expandedPaths: ['notes', '../escape', '/absolute', 'C:\\absolute'] },
        { rootId: 'foreign', expandedPaths: [''] }
      ]
    })
    expect(store.CAPTURE_PROJECT_VIEW(workspace).roots).toEqual([
      { rootId: 'a-id', expandedPaths: ['notes'] },
      { rootId: 'b-id', expandedPaths: [] }
    ])
    store.RESTORE_PROJECT_VIEW(workspace, { roots: [] })
    expect(store.roots[0].tree.folders[0].isCollapsed).toBe(true)
  })
})
