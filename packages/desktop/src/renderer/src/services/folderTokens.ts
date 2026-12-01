import { estimateTokens } from '@muyajs/core'
import FileSearcher from '@/node/fileSearcher'

export interface FileTokenEstimate {
  pathname: string
  tokens: number
}

/** Totals for one folder, counting every Markdown file beneath it. */
export interface FolderTokenTotal {
  tokens: number
  files: number
}

export interface FolderTokenRequest {
  promise: Promise<FileTokenEstimate[]>
  cancel: () => void
}

// Bounds concurrent IPC file reads so large folders do not flood the main process.
const READ_CONCURRENCY = 8

/**
 * Estimates the tokens of every Markdown file under `root`, found with the same search and
 * exclusions as Quick Open. `openDocuments` maps a pathname to the text open in the editor, which
 * is counted in place of the file so unsaved edits are included.
 */
export const estimateFolderTokens = (
  root: string,
  openDocuments: ReadonlyMap<string, string>
): FolderTokenRequest => {
  let cancelled = false
  const paths: string[] = []
  const search = new FileSearcher().search([root], '', {
    didMatch: (pathname: unknown) => {
      if (typeof pathname === 'string') paths.push(pathname)
    },
    inclusions: window.fileUtils.MARKDOWN_INCLUSIONS
  })

  const tokensOf = async(pathname: string): Promise<number> => {
    const open = openDocuments.get(window.path.normalize(pathname))
    if (open !== undefined) return estimateTokens(open)
    try {
      const content = await window.fileUtils.readFile(pathname, 'utf8')
      return typeof content === 'string' ? estimateTokens(content) : 0
    } catch {
      // A file removed or unreadable since the search contributes nothing.
      return 0
    }
  }

  const promise = (async(): Promise<FileTokenEstimate[]> => {
    await search
    const estimates: FileTokenEstimate[] = []
    let next = 0
    const worker = async(): Promise<void> => {
      while (!cancelled && next < paths.length) {
        const pathname = paths[next++]!
        estimates.push({ pathname, tokens: await tokensOf(pathname) })
      }
    }
    await Promise.all(Array.from({ length: Math.min(READ_CONCURRENCY, paths.length) }, worker))
    if (cancelled) throw new Error('Folder token estimate cancelled')
    return estimates
  })()

  return {
    promise,
    cancel: () => {
      cancelled = true
      search.cancel()
    }
  }
}

/** Totals for `folder` from per-file estimates, including files in its subfolders. */
export const folderTokenTotal = (
  estimates: readonly FileTokenEstimate[],
  folder: string
): FolderTokenTotal => {
  const prefix = folder.endsWith(window.path.sep) ? folder : folder + window.path.sep
  let tokens = 0
  let files = 0
  for (const estimate of estimates) {
    if (!estimate.pathname.startsWith(prefix)) continue
    tokens += estimate.tokens
    files++
  }
  return { tokens, files }
}
