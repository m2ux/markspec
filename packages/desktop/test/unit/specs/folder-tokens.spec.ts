import path from 'path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/node/fileSearcher', () => ({ default: class {} }))

import { folderTokenTotal } from '@/services/folderTokens'

describe('folderTokenTotal', () => {
  beforeEach(() => {
    Object.assign(window, { path: path.posix })
  })

  const estimates = [
    { pathname: '/notes/a.md', tokens: 10 },
    { pathname: '/notes/projects/p.md', tokens: 5 },
    { pathname: '/notes/projects/alpha/x.md', tokens: 2 },
    { pathname: '/notes-archive/old.md', tokens: 100 }
  ]

  it('counts every file beneath a folder, subfolders included', () => {
    expect(folderTokenTotal(estimates, '/notes')).toEqual({ tokens: 17, files: 3 })
    expect(folderTokenTotal(estimates, '/notes/projects')).toEqual({ tokens: 7, files: 2 })
    expect(folderTokenTotal(estimates, '/notes/projects/alpha/')).toEqual({ tokens: 2, files: 1 })
  })

  it('does not count a sibling whose name only shares a prefix', () => {
    expect(folderTokenTotal(estimates, '/notes').tokens).not.toBeGreaterThan(17)
    expect(folderTokenTotal(estimates, '/notes-archive')).toEqual({ tokens: 100, files: 1 })
  })
})
