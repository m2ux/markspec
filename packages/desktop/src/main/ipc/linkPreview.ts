import fs from 'fs-extra'
import { ipcMain } from 'electron'
import { hasMarkdownExtension, isMarkdownFile } from 'common/filesystem/paths'
import type { LinkPreviewTarget } from '@shared/types/linkPreview'
import { resolveLocalLinkTarget } from '../filesystem'

/**
 * Resolves `href`, written in a document in `dirname`, to the Markdown file clicking it would
 * open. Links clicking hands to the system or refuses are not previewed.
 */
export const resolveLinkPreview = async(href: string, dirname: string): Promise<LinkPreviewTarget> => {
  const target = href.replace(/^<(.+)>$/, '$1')
  // A URL scheme has two or more letters; a Windows drive letter has one.
  if (/^[a-z][a-z0-9+.-]+:/i.test(target) || (target === href && /\s/.test(href))) {
    return { kind: 'unsupported' }
  }
  const { pathname, anchor } = resolveLocalLinkTarget(target, dirname)
  if (!pathname || !hasMarkdownExtension(pathname)) return { kind: 'unsupported' }
  if (!isMarkdownFile(pathname)) return { kind: 'missing', pathname, anchor }
  try {
    return { kind: 'markdown', pathname, anchor, markdown: await fs.readFile(pathname, 'utf8') }
  } catch {
    return { kind: 'missing', pathname, anchor }
  }
}

export const registerLinkPreviewHandlers = (): void => {
  ipcMain.handle('mt::link-preview::resolve', (_event, href: string, dirname: string) =>
    resolveLinkPreview(href, dirname)
  )
}
