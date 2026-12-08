import type { FileChangeDetail } from './files'

export interface SidebarMoveRequest {
  rootKey: string
  source: string
  targetDirectory: string
}

export type SidebarMoveResult =
  | { status: 'moved'; destination: string }
  | { status: 'canceled' }
  | { status: 'failed'; message: string }

export interface ProjectRoot {
  key: string
  pathname: string
  watchToken: string
  status: 'loading' | 'ready' | 'unavailable'
  error?: string
  homeShortcut?: boolean
}

export interface ProjectRootsSnapshot {
  revision: number
  roots: ProjectRoot[]
  reason: 'add' | 'remove' | 'replace' | 'restore' | 'status' | 'reveal' | 'home' | 'pin'
  targetKey?: string
  nextHomeKey?: string
}

export interface ProjectTreeEvent {
  rootKey: string
  watchToken: string
  directory: string
  directoryToken: string
  type: 'add' | 'unlink' | 'addDir' | 'unlinkDir' | 'change'
  change: FileChangeDetail
}

export type ProjectDirectorySnapshot = Pick<ProjectTreeEvent, 'rootKey' | 'watchToken' | 'directory' | 'directoryToken'> & {
  entries: FileChangeDetail[]
}

export interface ProjectWatchRequest {
  rootKey: string
  watchToken: string
  directories: Array<{ pathname: string; token: string }>
}

export interface ProjectRootWatch {
  rootKey: string
  watchToken: string
  directoryToken: string
  onStatus: (status: 'ready' | 'unavailable', error?: string) => void
}
