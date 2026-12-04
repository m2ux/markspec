import { BrowserWindow, ipcMain, net } from 'electron'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { FOLDER_PREVIEW_ENTRIES, matchesWebPreviewRule, webPreviewUrl, type FolderPreviewEntry, type WebPreview } from '@shared/types/linkPreview'
import { hasMarkdownExtension } from '@shared/markdownExtensions'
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

const fetchGitHubJson = async(endpoint: string, useCli: boolean): Promise<unknown> => {
  if (useCli) {
    const value = await getGitHubJson(endpoint)
    if (value !== null) return value
  }
  const url = new URL(`https://api.github.com/${endpoint}`)
  const result = await fetchWebContent(url, target => target.href === url.href)
  if (result?.kind !== 'text' || result.truncated) return null
  try {
    return JSON.parse(result.text)
  } catch {
    return null
  }
}

const fetchGitHubIssue = async(issuePath: string, useCli: boolean): Promise<WebPreview | null> => {
  const issue = await fetchGitHubJson(`repos${issuePath}`, useCli)
  if (!issue || typeof issue !== 'object') return null
  const { title, body, html_url } = issue as Record<string, unknown>
  const canonicalUrl = typeof html_url === 'string' ? webPreviewUrl(html_url) : null
  if (!canonicalUrl || gitHubIssuePath(canonicalUrl)?.toLowerCase() !== issuePath.toLowerCase()) return null
  return typeof title === 'string' && title.trim()
    ? { kind: 'markdown', title, markdown: typeof body === 'string' ? body : '', url: canonicalUrl.href }
    : null
}

const gitHubMarkdownPath = (url: URL): { repository: string; segments: string[] } | null => {
  if (url.origin !== 'https://github.com') return null
  const match = /^\/([\da-z][\da-z-]*\/[\da-z_.-]+)\/blob\/(.+)$/i.exec(url.pathname)
  if (!match) return null
  try {
    const segments = match[2].split('/').map(part => decodeURIComponent(part))
    if (segments.length < 2 || !hasMarkdownExtension(segments[segments.length - 1]) ||
      segments.some(part => !part || part === '.' || part === '..' || part.includes('\\'))) return null
    return { repository: match[1], segments }
  } catch {
    return null
  }
}

const fetchGitHubMarkdown = async(
  { repository, segments }: NonNullable<ReturnType<typeof gitHubMarkdownPath>>, useCli: boolean
): Promise<WebPreview | null> => {
  const prefix = `/${repository}/blob/`
  for (let index = 1; index < segments.length && index <= 5; index++) {
    const ref = segments.slice(0, index).join('/')
    const path = segments.slice(index)
    if (path.some(part => part.includes('/'))) continue
    const endpoint = `repos/${repository}/contents/${path.map(part => encodeURIComponent(part)).join('/')}?ref=${encodeURIComponent(ref)}`
    const result = await fetchGitHubJson(endpoint, useCli)
    if (!result || typeof result !== 'object') continue
    const file = result as Record<string, unknown>
    const canonical = typeof file.html_url === 'string' ? webPreviewUrl(file.html_url) : null
    if (!canonical || canonical.origin !== 'https://github.com' || file.type !== 'file' ||
      file.encoding !== 'base64' || typeof file.content !== 'string' || file.path !== path.join('/') ||
      canonical.pathname.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) continue
    try {
      if (decodeURIComponent(canonical.pathname.slice(prefix.length)) !== segments.join('/')) continue
      const markdown = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(file.content, 'base64'))
      if (markdown.includes('\0')) continue
      const rootPath = canonical.pathname.split('/').slice(0, -path.length).join('/') + '/'
      return { kind: 'markdown', markdown, url: canonical.href, repositoryRoot: new URL(rootPath, canonical).href }
    } catch {
      continue
    }
  }
  return null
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
      const isDirectory = type === 'dir'
      entries.push({
        name, isDirectory,
        href: `https://github.com/${repository}/${isDirectory ? 'tree' : 'blob'}/${commit}/${[...segments, name].map(part => encodeURIComponent(part)).join('/')}`
      })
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
    const issue = gitHubIssuePath(url)
    const file = gitHubMarkdownPath(url)
    const useCli = useGitHubCli()
    if (issue || file) {
      const markdown = issue ? await fetchGitHubIssue(issue, useCli) : file && await fetchGitHubMarkdown(file, useCli)
      if (!isAllowed(url) || (useCli && !useGitHubCli())) return null
      if (markdown) return markdown
    }
    const web = await fetchWebContent(url, isAllowed, previewSession(url.origin))
    if (!isAllowed(url)) return null
    if (web) return web
    const folder = gitHubFolderPath(url)
    if (!issue && !file && !folder) return canSignInForPreview(url) ? { kind: 'site-sign-in' } : null
    const enabled = useGitHubCli()
    if (!enabled || !folder) return { kind: 'github-cli', enabled }
    const preview = await fetchGitHubFolder(folder)
    return useGitHubCli() && isAllowed(url)
      ? preview ?? { kind: 'github-cli', enabled }
      : null
  })
}
