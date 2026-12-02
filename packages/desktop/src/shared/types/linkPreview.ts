/**
 * What a hovered link points at, resolved as clicking it would resolve it.
 * `anchor` is the link's fragment without `#`, still URL-encoded.
 */
export type LinkPreviewTarget =
  | { kind: 'markdown'; pathname: string; anchor: string; markdown: string }
  | { kind: 'missing'; pathname: string; anchor: string }
  // External URLs, non-Markdown files and links clicking would refuse.
  | { kind: 'unsupported' }
