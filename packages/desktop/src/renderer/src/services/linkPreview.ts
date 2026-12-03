import { reactive } from 'vue'
import type { ILinkHover } from '@muyajs/core'
import { hasMarkdownExtension } from '@shared/markdownExtensions'
import { isConfigFilePath, localLinkDestination, type LinkPreviewDestination } from '@shared/types/linkPreview'

/** How long the pointer rests on a link before its preview opens. */
export const OPEN_DELAY_MS = 1000
/** How long panes stay after the pointer leaves them, so it can move between link and pane. */
export const CLOSE_DELAY_MS = 400

/** The document a hovered link sits in. */
export interface LinkPreviewSource {
  /** -1 for a document view, otherwise the index of the preview pane holding the link. */
  level: number
  pathname: string | null
  /** The source document's Markdown, for links to a fragment of it. */
  markdown?: () => string
}

export interface LinkPreviewPane {
  id: number
  href: string
  title: string
  /** Where the link that opened the pane sits on screen, in viewport pixels. */
  anchorRect: { top: number; bottom: number; left: number; right: number }
  /** The page of the document holding the link, which the pane matches in width. */
  pageRect: { left: number; width: number }
  link: Element
  status: 'markdown' | 'text' | 'missing' | 'external'
  pathname: string | null
  /** The fragment to show, without `#` and still URL-encoded; empty for the start of the file. */
  anchor: string
  content: string
  truncated?: boolean
}

export const linkPreviewState = reactive({ panes: [] as LinkPreviewPane[] })

/** Whether a link points at a web page, which gets a card instead of a document preview. */
export const isExternalHref = (href: string): boolean => /^https?:\/\/[^/\s]/i.test(href.replace(/^<(.+)>$/, '$1'))

/**
 * Whether the href alone is enough to replace the native target tooltip.
 * Other local destinations need a file read to determine if they can be previewed.
 */
export const replacesLinkTooltip = (href: string): boolean => {
  const target = href.replace(/^<(.+)>$/, '$1')
  if (/^#./.test(target) || isExternalHref(target)) return true
  if (!localLinkDestination(href)) return false
  const path = target.split('#')[0]
  let decoded = path
  try {
    decoded = decodeURIComponent(path)
  } catch {
    // Not valid percent-encoding: `%` is a legal filename character.
  }
  return hasMarkdownExtension(decoded)
}

let nextId = 0
let openTimer: ReturnType<typeof setTimeout> | undefined
let trimTimer: ReturnType<typeof setTimeout> | undefined
let pendingLink: Element | null = null
// Where the pointer is: over a link in a source, and in which pane (-1 for none).
let hoveredLink: { level: number; link: Element } | null = null
let pointerPane = -1

const panesToKeep = (): number => {
  let keep = pointerPane + 1
  // The link that opened the next pane keeps it open while the pointer rests on it.
  const opened = hoveredLink ? linkPreviewState.panes[hoveredLink.level + 1] : undefined
  if (hoveredLink && opened?.link === hoveredLink.link) keep = Math.max(keep, hoveredLink.level + 2)
  return keep
}

const scheduleTrim = (): void => {
  clearTimeout(trimTimer)
  if (panesToKeep() >= linkPreviewState.panes.length) return
  trimTimer = setTimeout(() => {
    linkPreviewState.panes.splice(panesToKeep())
  }, CLOSE_DELAY_MS)
}

const dirnameOf = (pathname: string | null): string => (pathname ? window.path.dirname(pathname) : '')

const open = async(source: LinkPreviewSource, link: ILinkHover, kind: LinkPreviewDestination): Promise<void> => {
  const rect = link.element.getBoundingClientRect()
  const page = (link.element.closest('.mu-container, .link-preview') ?? link.element).getBoundingClientRect()
  const pane: LinkPreviewPane = {
    id: ++nextId,
    href: link.href,
    title: link.title,
    anchorRect: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
    pageRect: { left: page.left, width: page.width },
    link: link.element,
    status: 'markdown',
    pathname: null,
    anchor: '',
    content: ''
  }
  const target = link.href.replace(/^<(.+)>$/, '$1')
  if (kind === 'link' && isExternalHref(target)) {
    pane.status = 'external'
    pane.href = target
  } else if (kind === 'link' && target.startsWith('#')) {
    Object.assign(pane, {
      pathname: source.pathname,
      anchor: target.slice(1),
      content: source.markdown?.() ?? ''
    })
  } else {
    const resolved = await window.electron.ipcRenderer.invoke(
      'mt::link-preview::resolve',
      link.href,
      dirnameOf(source.pathname),
      kind
    )
    // The pointer may have moved on while the file was read.
    if (hoveredLink?.link !== link.element || resolved.kind === 'unsupported') return
    pane.status = resolved.kind
    pane.pathname = resolved.pathname
    if (resolved.kind === 'text') {
      pane.content = resolved.content
      pane.truncated = resolved.truncated
    } else {
      pane.anchor = resolved.anchor
      if (resolved.kind === 'markdown') pane.content = resolved.content
    }
  }
  linkPreviewState.panes.splice(source.level + 1, Infinity, pane)
  scheduleTrim()
}

/** The pointer moved onto a link; its preview opens once the pointer has rested there. */
export function hoverLink(source: LinkPreviewSource, link: ILinkHover, kind: LinkPreviewDestination = 'link'): void {
  hoveredLink = { level: source.level, link: link.element }
  clearTimeout(openTimer)
  pendingLink = null
  scheduleTrim()
  if (kind === 'path') {
    if (!source.pathname || !isConfigFilePath(link.href)) return
  } else {
    if (!replacesLinkTooltip(link.href) && !localLinkDestination(link.href)) return
    if (!source.pathname && !link.href.replace(/^<(.+)>$/, '$1').startsWith('#')) return
  }
  if (linkPreviewState.panes[source.level + 1]?.link === link.element) return
  pendingLink = link.element
  openTimer = setTimeout(() => {
    pendingLink = null
    void open(source, link, kind)
  }, OPEN_DELAY_MS)
}

/** The pointer left a link. */
export function leaveLink(element: Element): void {
  if (pendingLink === element) {
    clearTimeout(openTimer)
    pendingLink = null
  }
  if (hoveredLink?.link === element) hoveredLink = null
  scheduleTrim()
}

/** The pointer moved into preview pane `index`; panes opened from deeper links close. */
export function enterPane(index: number): void {
  pointerPane = index
  scheduleTrim()
}

/** The pointer left preview pane `index`. */
export function leavePane(index: number): void {
  if (pointerPane === index) pointerPane = -1
  scheduleTrim()
}

export function closeLinkPreviews(): void {
  clearTimeout(openTimer)
  clearTimeout(trimTimer)
  pendingLink = null
  hoveredLink = null
  pointerPane = -1
  linkPreviewState.panes.splice(0)
}
