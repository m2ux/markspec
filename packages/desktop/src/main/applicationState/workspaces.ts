import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import writeFileAtomic from 'write-file-atomic'
import { containsPath } from 'common/filesystem/paths'
import type { DocumentSnapshot, HiddenPaneState, PaneLayoutState, WindowSnapshot } from '@shared/types/applicationState'
import type { UserPreferences, UserPreferencesPatch } from '@shared/types/preferences'
import { parseWindowSnapshot, UnsupportedStateVersion } from './codec'

const preferenceKeys = [
  'theme', 'followSystemTheme', 'lightModeTheme', 'darkModeTheme', 'customCss',
  'zoom', 'hideScrollbar', 'wordWrapInToc', 'tocPosition', 'sideBarPosition',
  'treePathExcludePatterns', 'fileSortBy', 'fileSortOrder', 'autoRevealInSidebar',
  'defaultOpenMode', 'editorFontFamily', 'fontSize', 'lineHeight', 'editorLineWidth',
  'wrapCodeBlocks', 'codeFontSize', 'sourceFontSize', 'codeFontFamily',
  'codeBlockLineNumbers', 'sourceCodeLineNumbers', 'trimUnnecessaryCodeBlockEmptyLines',
  'autoPairBracket', 'autoPairMarkdownSyntax', 'autoPairQuote', 'textDirection',
  'hideQuickInsertHint', 'hideLinkPopup', 'autoCheck', 'preferLooseListItem',
  'bulletListMarker', 'orderListDelimiter', 'preferHeadingStyle', 'tabSize', 'listIndentation',
  'frontmatterType', 'frontmatterCollapsed', 'cjkEmphasis', 'superSubScript',
  'footnote', 'texMathDollars', 'texMathGfm', 'texMathSingleBackslash',
  'texMathDoubleBackslash', 'fancyLists', 'highlightSyntax', 'inlineDiff',
  'githubAlerts', 'multilineBlockquote', 'softNewlineAsSpace', 'sequenceTheme',
  'mermaidLightTheme', 'mermaidDarkTheme', 'spellcheckerEnabled', 'spellcheckerNoUnderline',
  'spellcheckerLanguage', 'sourceCodeModeEnabled'
] as const satisfies readonly (keyof UserPreferences)[]

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

export const workspacePreferences = (preferences: object): UserPreferencesPatch =>
  Object.fromEntries(
    preferenceKeys.flatMap((key) =>
      Object.hasOwn(preferences, key) ? [[key, Reflect.get(preferences, key)]] : []
    )
  )

export const workspaceFileExtension = 'workspace'

export interface WorkspaceSnapshot {
  window: WindowSnapshot
  preferences: UserPreferencesPatch
}

export function remapWorkspaceDocuments(
  window: WindowSnapshot,
  documents: DocumentSnapshot[],
  ids: ReadonlyMap<string, string>
): void {
  const remapId = (id: string | null): string | null => id ? ids.get(id) ?? null : null
  const slots = (documentIds: Array<string | null>): Array<string | null> =>
    documentIds.map(remapId)
  const remapHidden = <T extends HiddenPaneState>(pane: T): T[] => {
    const tabIds = pane.tabIds.map(remapId).filter((id) => id !== null)
    if (!tabIds.length) return []
    return [{ ...pane, tabIds, documentId: remapId(pane.documentId) ?? tabIds[0] }]
  }
  const remapPanes = (panes: PaneLayoutState): void => {
    panes.documentIds = slots(panes.documentIds)
    panes.tabPanes = Object.fromEntries(Object.entries(panes.tabPanes).flatMap(([id, pane]) => {
      const target = ids.get(id)
      return target ? [[target, pane]] : []
    }))
    for (const layout of Object.values(panes.folderPanes))
      layout.documentIds = slots(layout.documentIds)
    if (panes.hiddenPanes)
      panes.hiddenPanes = Object.fromEntries(Object.entries(panes.hiddenPanes).flatMap(([key, states]) => {
        const retained = states.flatMap(remapHidden)
        return retained.length ? [[key, retained]] : []
      }))
    for (const layout of Object.values(panes.collapsedPanes ?? {}))
      layout.hidden = layout.hidden.flatMap(remapHidden)
  }
  remapPanes(window.layout.panes)
  const splitContext = window.layout.splitContext
  if (splitContext?.panes) remapPanes(splitContext.panes)
  const mode = splitContext?.mode
  if (mode?.readingTabId) mode.readingTabId = ids.get(mode.readingTabId)
  window.projectView.documentRoots = window.projectView.documentRoots?.flatMap((entry) => {
    const documentId = ids.get(entry.documentId)
    return documentId ? [{ ...entry, documentId }] : []
  })
  window.documents = documents
  const active = window.activeDocumentId
  const activeRoot = window.projectView.activeRootId
  window.activeDocumentId = active ? ids.get(active) ?? null : null
  if (window.activeDocumentId || (!active && activeRoot)) return
  const fallback = activeRoot ? documents.find((document) => {
    if (document.resource.kind !== 'file') return false
    const { path: pathname, canonicalPath } = document.resource.location
    const owner = (window.workspace?.roots ?? [])
      .filter(({ location }) => containsPath(location.path, pathname) || containsPath(location.canonicalPath, canonicalPath))
      .sort((a, b) => b.location.path.length - a.location.path.length)[0]?.id
    const assigned = window.projectView.documentRoots?.find(({ documentId }) => documentId === document.id)
    return (assigned?.explicit ? assigned.rootId : owner ?? assigned?.rootId) === activeRoot
  }) : documents[0]
  window.activeDocumentId = fallback?.id ?? null
}

function parseWorkspaceSnapshot(value: unknown): WorkspaceSnapshot {
  if (!record(value) || !record(value.window) || !record(value.preferences))
    throw new Error('Invalid workspace')
  const window = parseWindowSnapshot(value.window)
  if (
    !window ||
    !Array.isArray(value.window.documents) ||
    window.documents.length !== value.window.documents.length ||
    (!window.workspace && value.window.workspace !== null) ||
    window.documents.some((document) => document.content.kind !== 'disk')
  ) throw new Error('Invalid workspace snapshot')
  delete window.workspaceFilePath
  return { window, preferences: workspacePreferences(value.preferences) }
}

function filePreferences({ customCss: _customCss, ...preferences }: UserPreferencesPatch): UserPreferencesPatch {
  return preferences
}

export async function writeWorkspaceFile(pathname: string, snapshot: WorkspaceSnapshot): Promise<void> {
  const window = structuredClone(snapshot.window)
  delete window.workspaceFilePath
  const directory = path.dirname(pathname)
  const locations = [
    ...(window.workspace?.roots ?? []).map((root) => root.location),
    ...window.documents.flatMap((document) => document.resource.kind === 'file' ? [document.resource.location] : [])
  ]
  for (const location of locations) {
    if (containsPath(directory, location.path))
      location.path = path.relative(directory, location.path).split(path.sep).join('/') || '.'
  }
  const file = {
    kind: 'markspec-workspace',
    schemaVersion: 1,
    window,
    preferences: filePreferences(snapshot.preferences)
  }
  await writeFileAtomic(pathname, JSON.stringify(file, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
}

export async function readWorkspaceFile(pathname: string): Promise<WorkspaceSnapshot> {
  if (!(await stat(pathname)).isFile()) throw new Error('Workspace path is not a file')
  const value: unknown = JSON.parse(await readFile(pathname, 'utf8'))
  if (!record(value) || value.kind !== 'markspec-workspace') throw new Error('Invalid workspace file')
  if (value.schemaVersion !== 1) throw new UnsupportedStateVersion()
  const directory = path.dirname(pathname)
  if (record(value.window)) {
    const { workspace, documents } = value.window
    const expandLocation = (location: unknown): void => {
      if (!record(location) || typeof location.path !== 'string' || !location.path || path.isAbsolute(location.path)) return
      if (location.path.split(/[\\/]/).includes('..')) throw new Error('Invalid relative workspace path')
      location.path = path.resolve(directory, location.path)
    }
    if (record(workspace) && Array.isArray(workspace.roots))
      for (const root of workspace.roots) if (record(root)) expandLocation(root.location)
    if (Array.isArray(documents))
      for (const document of documents)
        if (record(document) && record(document.resource)) expandLocation(document.resource.location)
  }
  const snapshot = parseWorkspaceSnapshot(value)
  return { ...snapshot, preferences: filePreferences(snapshot.preferences) }
}
