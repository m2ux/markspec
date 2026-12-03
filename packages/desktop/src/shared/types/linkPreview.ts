export interface FolderPreviewEntry {
  name: string
  isDirectory: boolean
}

/**
 * What a hovered link points at, resolved as clicking it would resolve it.
 * `anchor` is the link's fragment without `#`, still URL-encoded.
 */
export type LinkPreviewTarget =
  | { kind: 'markdown'; pathname: string; anchor: string; content: string }
  | { kind: 'text'; pathname: string; content: string; truncated: boolean }
  | { kind: 'folder'; pathname: string; entries: FolderPreviewEntry[]; truncated: boolean }
  | { kind: 'missing'; pathname: string; anchor: string }
  | { kind: 'unsupported' }

export type LinkPreviewDestination = 'link' | 'path'

export const isConfigFilePath = (value: string): boolean =>
  !!value.trim() && !/[\r\n]/.test(value) && !/^(?![a-z]:[\\/])[a-z][a-z0-9+.-]*:/i.test(value)

/** Parsed Markdown destinations can contain spaces from angle-bracket links. */
export const localLinkDestination = (href: string): string | null => {
  const target = href.replace(/^<(.+)>$/, '$1')
  // A URL scheme has two or more letters; a Windows drive letter has one.
  if (!target || /[\r\n]/.test(target) || target.startsWith('#') || /^[a-z][a-z0-9+.-]+:/i.test(target)) return null
  return target
}
