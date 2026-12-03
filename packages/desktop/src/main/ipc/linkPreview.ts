import { constants } from 'node:fs'
import { open, opendir, stat, type FileHandle } from 'node:fs/promises'
import path from 'node:path'
import { buffer } from 'node:stream/consumers'
import { ipcMain } from 'electron'
import { isMarkdownFile } from 'common/filesystem/paths'
import {
  isConfigFilePath,
  localLinkDestination,
  type FolderPreviewEntry,
  type LinkPreviewDestination,
  type LinkPreviewTarget
} from '@shared/types/linkPreview'
import { resolveLocalLinkTarget } from '../filesystem'

const TEXT_PREVIEW_BYTES = 256 * 1024
const FOLDER_PREVIEW_ENTRIES = 200

const readFolderPreview = async(pathname: string): Promise<LinkPreviewTarget> => {
  const entries: FolderPreviewEntry[] = []
  let truncated = false
  try {
    const directory = await opendir(pathname)
    for await (const entry of directory) {
      if (entries.length === FOLDER_PREVIEW_ENTRIES) {
        truncated = true
        break
      }
      entries.push({ name: entry.name, isDirectory: entry.isDirectory() })
    }
  } catch {
    return { kind: 'unsupported' }
  }
  entries.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name))
  return { kind: 'folder', pathname, entries, truncated }
}

const decodeText = (bytes: Buffer, truncated: boolean): string => {
  const bom = bytes.length >= 2 ? bytes.readUInt16BE(0) : 0
  const encoding = bom === 0xfffe ? 'utf-16le' : bom === 0xfeff ? 'utf-16be' : 'utf-8'
  // Streaming decode drops an incomplete character at the byte limit.
  return new TextDecoder(encoding, { fatal: true }).decode(bytes, { stream: truncated })
}

/** Resolves a document link or a literal config path relative to `dirname`. */
export const resolveLinkPreview = async(
  href: string, dirname: string, kind: LinkPreviewDestination = 'link'
): Promise<LinkPreviewTarget> => {
  const target = kind === 'path' ? (isConfigFilePath(href) ? href : null) : localLinkDestination(href)
  if (!target) return { kind: 'unsupported' }
  const { pathname, anchor } = kind === 'path'
    ? { pathname: path.resolve(dirname, target), anchor: '' }
    : resolveLocalLinkTarget(target, dirname)
  let file: FileHandle | undefined
  try {
    const targetStat = await stat(pathname)
    if (targetStat.isDirectory()) return readFolderPreview(path.resolve(pathname))
    if (!targetStat.isFile()) return { kind: 'unsupported' }
    // A FIFO may be the target, so opening it must never wait for a writer.
    file = await open(pathname, constants.O_RDONLY | constants.O_NONBLOCK)
    const openStat = await file.stat()
    if (!openStat.isFile()) return { kind: 'unsupported' }
    const markdown = isMarkdownFile(pathname)
    const bytes = markdown
      ? await file.readFile()
      : await buffer(file.createReadStream({ end: TEXT_PREVIEW_BYTES, autoClose: false }))
    const truncated = !markdown && bytes.length > TEXT_PREVIEW_BYTES
    try {
      const content = decodeText(truncated ? bytes.subarray(0, TEXT_PREVIEW_BYTES) : bytes, truncated)
      // eslint-disable-next-line no-control-regex
      if (/[\x00-\x08\x0B\x0E-\x1A\x1C-\x1F\x7F]/.test(content)) return { kind: 'unsupported' }
      if (markdown) return { kind: 'markdown', pathname, anchor, content }
      return { kind: 'text', pathname, content, truncated }
    } catch {
      return { kind: 'unsupported' }
    }
  } catch {
    return kind === 'path' ? { kind: 'unsupported' } : { kind: 'missing', pathname, anchor }
  } finally {
    await file?.close()
  }
}

export const registerLinkPreviewHandlers = (): void => {
  ipcMain.handle('mt::link-preview::resolve', (_event, href: string, dirname: string, kind: LinkPreviewDestination) =>
    resolveLinkPreview(href, dirname, kind)
  )
}
