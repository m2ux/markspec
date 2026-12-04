import { net, type Session } from 'electron'
import { webPreviewUrl, type WebPreview } from '@shared/types/linkPreview'
import { hasMarkdownExtension } from '@shared/markdownExtensions'

const TIMEOUT_MS = 3000
const MAX_BYTES = 1024 * 1024
const MAX_REDIRECTS = 5

const previewKind = (mediaType: string, url: URL): 'html' | 'markdown' | 'text' | 'image' | null => {
  if (mediaType === 'text/html' || mediaType === 'application/xhtml+xml') return 'html'
  if (mediaType === 'text/markdown' || mediaType === 'text/x-markdown' ||
    (mediaType === 'text/plain' || mediaType === 'application/octet-stream') && hasMarkdownExtension(url.pathname)) return 'markdown'
  if (/^(?:text\/|application\/(?:[\w.-]+\+)?(?:json|xml)$)/.test(mediaType)) return 'text'
  if (/^image\/(?:png|jpeg|gif|webp|avif|bmp)$/.test(mediaType)) return 'image'
  return null
}

export function fetchWebContent(
  url: URL, isAllowed: (url: URL) => boolean, session?: Session
): Promise<WebPreview | null> {
  return new Promise<WebPreview | null>(resolve => {
    const request = net.request({
      url: url.href, method: 'GET', redirect: 'manual',
      credentials: session ? 'include' : 'omit', session
    })
    let destination = url
    let redirects = 0
    const finish = (preview: WebPreview | null): void => {
      clearTimeout(timeout)
      resolve(preview && isAllowed(destination) ? preview : null)
    }
    const stop = (preview: WebPreview | null = null): void => {
      finish(preview)
      request.abort()
    }
    const timeout = setTimeout(stop, TIMEOUT_MS)
    request.on('redirect', (_status, _method, href) => {
      const next = webPreviewUrl(href)
      if (!next || (session && next.origin !== url.origin) ||
        !isAllowed(destination) || !isAllowed(next) || redirects >= MAX_REDIRECTS) {
        stop()
        return
      }
      redirects++
      destination = next
      request.followRedirect()
    })
    request.on('response', response => {
      const header = response.headers['content-type']
      const mediaType = String(header ?? '').split(';', 1)[0].trim().toLowerCase()
      const kind = previewKind(mediaType, destination)
      if (response.statusCode !== 200 || !kind) {
        stop()
        return
      }
      const chunks: Buffer[] = []
      let bytes = 0
      const assemble = (truncated: boolean): WebPreview | null => {
        if (!bytes) return null
        const data = Buffer.concat(chunks, bytes)
        if (kind === 'image') {
          return truncated ? null : { kind, src: `data:${mediaType};base64,${data.toString('base64')}` }
        }
        const text = data.toString('utf8')
        if (kind === 'html') return { kind, html: text, url: destination.href, truncated }
        if (kind === 'markdown') {
          return text.includes('\0') ? null : { kind, markdown: text, url: destination.href, truncated }
        }
        return { kind, text, truncated }
      }
      response.on('data', (chunk: Buffer) => {
        const remaining = MAX_BYTES - bytes
        chunks.push(chunk.subarray(0, remaining))
        bytes += Math.min(chunk.length, remaining)
        if (chunk.length > remaining) stop(assemble(true))
      })
      response.on('end', () => finish(assemble(false)))
      response.on('error', () => finish(null))
    })
    request.on('error', () => finish(null))
    request.on('login', (_challenge, callback) => callback())
    request.end()
  }).catch(() => null)
}
