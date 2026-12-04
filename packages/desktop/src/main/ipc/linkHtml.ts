import { BrowserWindow, ipcMain, net } from 'electron'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { FOLDER_PREVIEW_ENTRIES, matchesWebPreviewRule, webPreviewUrl, type FolderPreviewEntry, type WebPreview } from '@shared/types/linkPreview'
import { resolveCommand } from '../utils/resolveCommand'
import { canSignInForPreview, openPreviewSignIn, previewSession } from './previewSignIn'
import { fetchWebContent } from './webPreview'

const TIMEOUT_MS = 1500
const MAX_BYTES = 1024 * 1024
const run = promisify(execFile)

type FetchLinkHtml = (url: string, init: RequestInit) => Promise<Response>

export const fetchLinkHtml = async(
  url: string, fetchImpl: FetchLinkHtml, redirect: RequestRedirect = 'follow'
): Promise<string> => {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return ''
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) return ''

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      credentials: 'omit',
      redirect
    })
    if (
      response.status !== 200 ||
      !/^text\/html\b/i.test(response.headers.get('content-type') ?? '')
    ) {
      await response.body?.cancel()
      return ''
    }
    const reader = response.body?.getReader()
    if (!reader) return ''
    const decoder = new TextDecoder()
    let html = ''
    let size = 0
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) return html + decoder.decode()
        size += value.byteLength
        if (size > MAX_BYTES) return ''
        html += decoder.decode(value, { stream: true })
      }
    } finally {
      // Stop oversized or interrupted responses instead of leaving them streaming.
      await reader.cancel().catch(() => {})
    }
  } catch {
    return ''
  } finally {
    clearTimeout(timer)
  }
}

const gitHubIssuePath = (url: URL): string | undefined => {
  if (url.origin !== 'https://github.com') return
  return /^\/[\da-z][\da-z-]*\/[\da-z_.-]+\/issues\/[1-9]\d*(?=\/?$)/i.exec(url.pathname)?.[0]
}

const getGitHubJson = async(endpoint: string): Promise<unknown> => {
  try {
    const cli = await resolveCommand('gh')
    if (!cli) return null
    const env: NodeJS.ProcessEnv = { ...process.env, GH_PROMPT_DISABLED: '1' }
    delete env.GH_TOKEN
    delete env.GITHUB_TOKEN
    delete env.GH_DEBUG
    const { stdout } = await run(cli, [
      'api', '--hostname', 'github.com', '--method', 'GET', endpoint
    ], { env, timeout: 5000, maxBuffer: MAX_BYTES, windowsHide: true })
    return JSON.parse(stdout)
  } catch {
    return null
  }
}

const fetchGitHubIssue = async(issuePath: string): Promise<WebPreview | null> => {
  const issue = await getGitHubJson(`repos${issuePath}`)
  if (!issue || typeof issue !== 'object') return null
  const { title, body, html_url } = issue as Record<string, unknown>
  const canonicalUrl = typeof html_url === 'string' ? webPreviewUrl(html_url) : null
  if (!canonicalUrl || gitHubIssuePath(canonicalUrl)?.toLowerCase() !== issuePath.toLowerCase()) return null
  return typeof title === 'string' && title.trim()
    ? { kind: 'github-issue', title, body: typeof body === 'string' ? body : '' }
    : null
}

interface GitHubFolder {
  repository: string
  commit: string
  segments: string[]
}

const gitHubFolderPath = (url: URL): GitHubFolder | null => {
  if (url.origin !== 'https://github.com') return null
  const match = /^\/([\da-z][\da-z-]*\/[\da-z_.-]+)\/tree\/([a-f\d]{40})(?:\/(.*?))?\/?$/i.exec(url.pathname)
  if (!match) return null
  const [, repository, commit, pathname] = match
  try {
    const segments = pathname ? pathname.split('/').map(segment => decodeURIComponent(segment)) : []
    if (segments.some(segment => !segment || segment === '.' || segment === '..' || /[/\\]/.test(segment))) return null
    return { repository, commit: commit.toLowerCase(), segments }
  } catch {
    return null
  }
}

const fetchGitHubFolder = async({ repository, commit, segments }: GitHubFolder): Promise<WebPreview | null> => {
  const prefix = `/repos/${repository}/contents/`
  const directory = segments.length ? `${segments.join('/')}/` : ''
  const endpoint = prefix.slice(1) + segments.map(segment => encodeURIComponent(segment)).join('/')
  const listing = await getGitHubJson(`${endpoint}?ref=${commit}`)
  if (!Array.isArray(listing)) return null

  const entries: FolderPreviewEntry[] = []
  try {
    for (const entry of listing) {
      const canonical = typeof entry?.url === 'string' ? URL.parse(entry.url) : null
      if (!canonical || canonical.origin !== 'https://api.github.com' ||
        canonical.searchParams.get('ref')?.toLowerCase() !== commit ||
        canonical.pathname.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) return null
      const { name, type } = entry
      if (typeof name !== 'string' || !name || name.includes('/') ||
        entry.path !== directory + name ||
        decodeURIComponent(canonical.pathname.slice(prefix.length)) !== entry.path) return null
      entries.push({ name, isDirectory: type === 'dir' })
    }
  } catch {
    return null
  }
  entries.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name))
  return { kind: 'github-folder', entries: entries.slice(0, FOLDER_PREVIEW_ENTRIES), truncated: entries.length > FOLDER_PREVIEW_ENTRIES }
}

export const registerLinkHtmlHandler = (
  readWhitelist: () => readonly string[], useGitHubCli: () => boolean
): void => {
  const isAllowed = (url: URL) => readWhitelist().some(entry => matchesWebPreviewRule(url, entry))
  ipcMain.handle('mt::link-preview::sign-in', (event, href: string) => {
    const url = typeof href === 'string' ? webPreviewUrl(href) : null
    const parent = BrowserWindow.fromWebContents(event.sender)
    if (!parent || !url || !canSignInForPreview(url) || !isAllowed(url)) return false
    openPreviewSignIn(url, parent)
    return true
  })
  ipcMain.handle('mt::link::fetch-html', (_event, url: string) => fetchLinkHtml(url, net.fetch))
  ipcMain.handle('mt::link-preview::fetch-web', async(_event, href: string): Promise<WebPreview | null> => {
    const url = typeof href === 'string' ? webPreviewUrl(href) : null
    if (!url || !isAllowed(url)) return null
    const web = await fetchWebContent(url, isAllowed, previewSession(url.origin))
    if (!isAllowed(url)) return null
    if (web) return web
    const issue = gitHubIssuePath(url)
    const folder = gitHubFolderPath(url)
    const loadPreview = issue ? () => fetchGitHubIssue(issue) : folder ? () => fetchGitHubFolder(folder) : null
    if (!loadPreview) return canSignInForPreview(url) ? { kind: 'site-sign-in' } : null
    const enabled = useGitHubCli()
    if (!enabled) return { kind: 'github-cli', enabled }
    const preview = await loadPreview()
    return useGitHubCli() && isAllowed(url)
      ? preview ?? { kind: 'github-cli', enabled }
      : null
  })
}
