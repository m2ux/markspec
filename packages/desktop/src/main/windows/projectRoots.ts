import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import type { ProjectRoot, ProjectRootsSnapshot, ProjectWatchRequest } from '@shared/types/project'
import { containsPath } from 'common/filesystem/paths'
export { containsPath } from 'common/filesystem/paths'

interface RootEffects {
  publish: (snapshot: ProjectRootsSnapshot) => void
  watch: (root: ProjectRoot, directory: string, token: string) => () => void
  remember: (pathname: string) => void
}

export const resolveExistingPath = (pathname: string): string => {
  try {
    return fs.realpathSync(pathname)
  } catch {
    return path.resolve(pathname)
  }
}

const resolveUnavailableRoot = (pathname: string): string => {
  const parts: string[] = []
  let current = path.resolve(pathname)
  while (true) {
    try {
      return path.join(fs.realpathSync(current), ...parts)
    } catch {
      const parent = path.dirname(current)
      if (parent === current) return path.resolve(pathname)
      parts.unshift(path.basename(current))
      current = parent
    }
  }
}

export const resolveProjectDirectory = (pathname: string): string => {
  const resolved = fs.realpathSync(pathname)
  if (!fs.statSync(resolved).isDirectory()) throw new Error('Not a directory')
  fs.accessSync(resolved, fs.constants.R_OK | fs.constants.X_OK)
  fs.readdirSync(resolved)
  return resolved
}

const readyRoot = (pathname: string, key: string, homeShortcut: boolean): ProjectRoot => ({
  key,
  pathname: path.resolve(pathname),
  watchToken: randomUUID(),
  status: 'ready',
  homeShortcut
})

export class ProjectRoots {
  roots: ProjectRoot[] = []
  private _revision = 0
  private _directoryWatches = new Map<string, { rootKey: string; token: string; close: () => void }>()

  constructor(private _effects: RootEffects) {}

  snapshot(): ProjectRootsSnapshot {
    return { revision: this._revision, reason: 'restore', roots: this.roots.map(root => ({ ...root })) }
  }

  private _publish(reason: ProjectRootsSnapshot['reason'], targetKey?: string, nextHomeKey?: string): void {
    this._effects.publish({
      revision: ++this._revision,
      roots: this.roots.map((root) => ({ ...root })),
      reason,
      targetKey,
      ...(nextHomeKey ? { nextHomeKey } : {})
    })
  }

  syncWatches(request: ProjectWatchRequest | null): void {
    const root = this.roots.find(root =>
      root.key === request?.rootKey && root.watchToken === request.watchToken && root.status !== 'unavailable'
    )
    const requested = new Map<string, string>()
    if (root && request && Array.isArray(request.directories)) {
      for (const { pathname, token } of request.directories) {
        if (typeof pathname === 'string' && typeof token === 'string' && containsPath(root.pathname, pathname)) {
          requested.set(pathname, token)
        }
      }
    }
    for (const [pathname, existing] of this._directoryWatches) {
      if (existing.rootKey === root?.key && requested.get(pathname) === existing.token) {
        requested.delete(pathname)
      } else {
        existing.close()
        this._directoryWatches.delete(pathname)
      }
    }
    if (!root) return
    for (const [pathname, token] of requested) {
      try {
        if (!containsPath(root.key, fs.realpathSync(pathname))) throw new Error('Folder is outside the workspace root')
        const close = this._effects.watch(root, pathname, token)
        this._directoryWatches.set(pathname, { rootKey: root.key, token, close })
      } catch (error) {
        if (pathname === root.pathname) {
          this.setStatus(root.key, root.watchToken, 'unavailable', String(error))
          break
        }
      }
    }
  }

  add(pathname: string, replace = false, select = true, homeShortcut = false): void {
    const resolved = resolveProjectDirectory(pathname)
    const duplicate = this.roots.find((root) => path.relative(root.key, resolved) === '')
    if (duplicate && !replace) {
      if (!homeShortcut) duplicate.homeShortcut = false
      if (select) this._publish('reveal', duplicate.key)
      return
    }
    const root = readyRoot(pathname, resolved, homeShortcut)
    if (replace) this.clear()
    this.roots.push(root)
    this._effects.remember(root.pathname)
    this._publish(replace ? 'replace' : select ? 'add' : 'pin', root.key)
  }

  remove(key: string): boolean {
    if (!this.roots.some(root => root.key === key)) return false
    this._detachRoot(key)
    this._publish('remove', key)
    return true
  }

  changeHome(previous: ProjectRoot, pathname?: string): boolean {
    let next: ProjectRoot | undefined
    if (pathname) {
      const key = resolveProjectDirectory(pathname)
      next = this.roots.find(root => path.relative(root.key, key) === '')
      if (!next) {
        next = readyRoot(pathname, key, true)
        this.roots.push(next)
      }
    }
    if (previous.homeShortcut !== false) this._detachRoot(previous.key)
    else if (!next) return false
    this._publish('home', previous.key, next?.key)
    return true
  }

  private _detachRoot(key: string): void {
    this.roots = this.roots.filter(root => root.key !== key)
    this._closeRootWatches(key)
  }

  retry(key: string): boolean {
    const root = this.roots.find((root) => root.key === key)
    if (!root) return false
    this._closeRootWatches(root.key)
    root.watchToken = randomUUID()
    try {
      const resolved = resolveProjectDirectory(root.pathname)
      if (path.relative(root.key, resolved) !== '') throw new Error('Folder location changed')
      root.status = 'ready'
      delete root.error
      this._publish('status', key)
    } catch (error) {
      this.setStatus(key, root.watchToken, 'unavailable', String(error))
    }
    return true
  }

  setStatus(key: string, token: string, status: ProjectRoot['status'], error?: string): void {
    const root = this.roots.find((root) => root.key === key && root.watchToken === token)
    if (!root) return
    if (status === root.status && error === root.error) return
    root.status = status
    root.error = error
    if (status === 'unavailable') this._closeRootWatches(key)
    this._publish('status', key)
  }

  restore(entries: Pick<ProjectRoot, 'pathname' | 'homeShortcut'>[]): void {
    this.clear()
    for (const entry of entries) {
      const pathname = path.resolve(entry.pathname)
      let key = resolveUnavailableRoot(pathname)
      let error: string | undefined
      try {
        key = resolveProjectDirectory(pathname)
      } catch (err) {
        error = String(err)
      }
      if (this.roots.some((root) => path.relative(root.key, key) === '')) continue
      this.roots.push({
        key,
        pathname,
        watchToken: randomUUID(),
        status: error ? 'unavailable' : 'ready',
        homeShortcut: entry.homeShortcut,
        error
      })
    }
    this._publish('restore')
  }

  private _closeRootWatches(key: string): void {
    for (const [directory, watcher] of this._directoryWatches) {
      if (watcher.rootKey !== key) continue
      watcher.close()
      this._directoryWatches.delete(directory)
    }
  }

  clear(): void {
    for (const watcher of this._directoryWatches.values()) watcher.close()
    this._directoryWatches.clear()
    this.roots = []
  }
}
