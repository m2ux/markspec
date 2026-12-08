import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProjectRoots, containsPath } from 'main_renderer/windows/projectRoots'
import type { ProjectRoot } from '@shared/types/project'

describe('window project roots (#2222)', () => {
  let directory: string
  let a: string
  let b: string
  const closeWatch = vi.fn()
  const effects = {
    publish: vi.fn(),
    watch: vi.fn((_root: ProjectRoot, _directory: string, _token: string) => closeWatch),
    remember: vi.fn()
  }
  let project: ProjectRoots

  beforeEach(() => {
    vi.clearAllMocks()
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-roots-'))
    a = path.join(directory, 'a')
    b = path.join(directory, 'b')
    fs.mkdirSync(a)
    fs.mkdirSync(b)
    a = fs.realpathSync(a)
    b = fs.realpathSync(b)
    project = new ProjectRoots(effects)
  })

  afterEach(() => fs.rmSync(directory, { recursive: true, force: true }))

  const watchDirectories = (pathname: string, directories = [pathname]) => {
    const root = project.roots.find(root => root.pathname === pathname)
    if (!root) throw new Error('Missing fixture root')
    project.syncWatches({
      rootKey: root.key, watchToken: root.watchToken,
      directories: directories.map(pathname => ({ pathname, token: pathname }))
    })
  }

  it('appends roots without watching them until selected', () => {
    project.add(a)
    project.add(b)
    expect(project.roots.map((root) => root.pathname)).toEqual([a, b])
    expect(effects.watch).not.toHaveBeenCalled()
    const otherWindow = new ProjectRoots({ ...effects })
    otherWindow.add(b)
    expect(project.roots).toHaveLength(2)
  })

  it('switches one active root and releases collapsed directory watches', () => {
    const child = path.join(a, 'child')
    fs.mkdirSync(child)
    project.add(a)
    project.add(b)
    watchDirectories(a, [a, child, b])
    expect(effects.watch.mock.calls.map(([, directory]) => directory)).toEqual([a, child])
    watchDirectories(a)
    expect(closeWatch).toHaveBeenCalledTimes(1)
    watchDirectories(b)
    expect(closeWatch).toHaveBeenCalledTimes(2)
    expect(effects.watch.mock.calls.map(([, directory]) => directory)).toEqual([a, child, b])
  })

  it('deduplicates aliases and keeps nested roots when restoring the window', () => {
    project.add(a)
    const alias = path.join(directory, 'alias')
    fs.symlinkSync(a, alias, process.platform === 'win32' ? 'junction' : 'dir')
    project.add(alias)
    expect(project.roots).toHaveLength(1)
    expect(effects.publish.mock.lastCall?.[0].reason).toBe('reveal')
    project.add(directory)
    expect(project.roots.map((root) => root.pathname)).toEqual([a, directory])
    expect(containsPath(a, `${a}-sibling`)).toBe(false)

    project.restore([{ pathname: directory }, { pathname: a }, { pathname: alias }])
    expect(project.roots.map((root) => root.pathname)).toEqual([directory, a])
  })

  it('validates replacement before unloading the existing roots', () => {
    project.add(a)
    project.add(b)
    watchDirectories(a)
    expect(() => project.add(path.join(directory, 'missing'), true)).toThrow()
    expect(project.roots).toHaveLength(2)
    expect(closeWatch).not.toHaveBeenCalled()
    project.add(b, true)
    expect(project.roots.map((root) => root.pathname)).toEqual([b])
    expect(closeWatch).toHaveBeenCalledOnce()
  })

  it('keeps a Home shortcut distinct from an explicitly added root', () => {
    project.add(a, false, true, true)
    project.restore(project.roots)
    expect(project.roots[0].homeShortcut).toBe(true)

    project.add(a)
    project.add(a, false, true, true)
    expect(project.roots).toHaveLength(1)
    expect(project.roots[0].homeShortcut).toBe(false)
  })

  it('removes only its target and ignores a removed watcher after readding the same path', () => {
    project.add(a)
    project.add(b)
    const old = { ...project.roots[0] }
    watchDirectories(a)
    expect(project.remove(old.key)).toBe(true)
    expect(project.roots.map((root) => root.pathname)).toEqual([b])
    expect(closeWatch).toHaveBeenCalledOnce()
    project.add(a)
    project.setStatus(old.key, old.watchToken, 'unavailable', 'stale')
    expect(project.roots[1].status).toBe('ready')
    expect(project.roots[1].watchToken).not.toBe(old.watchToken)
  })

  it('restores accessible and unavailable roots without starting background watches', () => {
    const missing = path.join(directory, 'missing')
    project.restore([
      { pathname: a },
      { pathname: missing }
    ])
    expect(project.roots.map((root) => root.status)).toEqual(['ready', 'unavailable'])
    expect(effects.watch).not.toHaveBeenCalled()
    expect(effects.remember).not.toHaveBeenCalled()
    watchDirectories(a)
    expect(effects.watch).toHaveBeenCalledTimes(1)
    fs.mkdirSync(missing)
    project.retry(project.roots[1].key)
    expect(project.roots[1].status).toBe('ready')
    expect(effects.watch).toHaveBeenCalledTimes(1)
  })

  it('keeps a failed watcher removable instead of leaving the root loading forever', () => {
    effects.watch.mockImplementationOnce(() => {
      throw new Error('watch failed')
    })
    project.add(a)
    watchDirectories(a)
    expect(project.roots[0].status).toBe('unavailable')
    expect(project.remove(project.roots[0].key)).toBe(true)
    expect(project.roots).toHaveLength(0)
  })
})
