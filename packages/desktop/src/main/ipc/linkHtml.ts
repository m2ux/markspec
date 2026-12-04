import { ipcMain, net } from 'electron'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { matchesWebPreviewRule, webPreviewUrl, type WebPreview } from '@shared/types/linkPreview'
import { resolveCommand } from '../utils/resolveCommand'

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

const fetchGitHubIssue = async(issuePath: string): Promise<WebPreview | null> => {
  try {
    const cli = await resolveCommand('gh')
    if (!cli) return null
    const env: NodeJS.ProcessEnv = { ...process.env, GH_PROMPT_DISABLED: '1' }
    delete env.GH_TOKEN
    delete env.GITHUB_TOKEN
    delete env.GH_DEBUG
    const { stdout } = await run(cli, [
      'api', '--hostname', 'github.com', '--method', 'GET', `repos${issuePath}`
    ], { env, timeout: 5000, maxBuffer: MAX_BYTES, windowsHide: true })
    const { title, body, html_url } = JSON.parse(stdout)
    const canonicalUrl = typeof html_url === 'string' ? webPreviewUrl(html_url) : null
    if (!canonicalUrl || gitHubIssuePath(canonicalUrl)?.toLowerCase() !== issuePath.toLowerCase()) return null
    return typeof title === 'string' && title.trim()
      ? { kind: 'github-issue', title, body: typeof body === 'string' ? body : '' }
      : null
  } catch {
    return null
  }
}

export const registerLinkHtmlHandler = (
  readWhitelist: () => readonly string[], useGitHubCli: () => boolean
): void => {
  ipcMain.handle('mt::link::fetch-html', (_event, url: string) => fetchLinkHtml(url, net.fetch))
  ipcMain.handle('mt::link-preview::fetch-web', async(_event, href: string): Promise<WebPreview | null> => {
    const url = typeof href === 'string' ? webPreviewUrl(href) : null
    if (!url) return null
    const isAllowed = () => readWhitelist().some(entry => matchesWebPreviewRule(url, entry))
    if (!isAllowed()) return null
    const html = await fetchLinkHtml(url.href, net.fetch, 'error')
    if (!isAllowed()) return null
    if (html) return { kind: 'html', html }
    const issue = gitHubIssuePath(url)
    if (!issue) return null
    const enabled = useGitHubCli()
    if (!enabled) return { kind: 'github-cli', enabled }
    const preview = await fetchGitHubIssue(issue)
    return useGitHubCli() && isAllowed()
      ? preview ?? { kind: 'github-cli', enabled }
      : null
  })
}
