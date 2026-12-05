import path from 'node:path'
import { containsPath } from 'common/filesystem/paths'
import type { DocumentSnapshot, PaneLayoutState, WindowSnapshot } from '@shared/types/applicationState'
import type { UserPreferences, UserPreferencesPatch } from '@shared/types/preferences'
import { AtomicJsonFile, type StorageHooks } from './atomicJsonFile'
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

export interface NamedWorkspace {
  name: string
  window: WindowSnapshot
  preferences: UserPreferencesPatch
}

export function remapWorkspaceDocuments(
  window: WindowSnapshot,
  documents: DocumentSnapshot[],
  ids: ReadonlyMap<string, string>
): void {
  const slots = (documentIds: Array<string | null>): Array<string | null> =>
    documentIds.map((id) => id ? ids.get(id) ?? null : null)
  const remapPanes = (panes: PaneLayoutState): void => {
    panes.documentIds = slots(panes.documentIds)
    panes.tabPanes = Object.fromEntries(Object.entries(panes.tabPanes).flatMap(([id, pane]) => {
      const target = ids.get(id)
      return target ? [[target, pane]] : []
    }))
    for (const layout of Object.values(panes.folderPanes))
      layout.documentIds = slots(layout.documentIds)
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
    return (owner ?? assigned?.rootId) === activeRoot
  }) : documents[0]
  window.activeDocumentId = fallback?.id ?? null
}

interface WorkspaceFile {
  schemaVersion: 1
  workspaces: NamedWorkspace[]
}

const workspaceName = (input: unknown): string => {
  if (typeof input !== 'string') throw new Error('Invalid workspace name')
  const name = input.trim()
  if (!name || name.length > 100 || name.split('').some((character) => character.charCodeAt(0) < 32))
    throw new Error('Invalid workspace name')
  return name
}

const parseWorkspaceFile = (value: unknown): WorkspaceFile => {
  if (!record(value) || !Array.isArray(value.workspaces)) throw new Error('Invalid workspaces file')
  if (value.schemaVersion !== 1) throw new UnsupportedStateVersion()
  const names = new Set<string>()
  const workspaces = value.workspaces.map((entry: unknown): NamedWorkspace => {
    if (!record(entry) || !record(entry.preferences)) throw new Error('Invalid workspace')
    const name = workspaceName(entry.name)
    const window = parseWindowSnapshot(entry.window)
    if (!window || names.has(name) || window.documents.some((document) => document.content.kind !== 'disk'))
      throw new Error('Invalid workspace snapshot')
    names.add(name)
    return { name, window, preferences: workspacePreferences(entry.preferences) }
  })
  return { schemaVersion: 1, workspaces }
}

export class NamedWorkspaceStore {
  private readonly _file: AtomicJsonFile<WorkspaceFile>
  private _writes = Promise.resolve<unknown>(undefined)

  constructor(directory: string, hooks?: StorageHooks) {
    this._file = new AtomicJsonFile(
      path.join(directory, 'named-workspaces.json'),
      parseWorkspaceFile,
      () => ({ schemaVersion: 1, workspaces: [] }),
      hooks
    )
  }

  async list(): Promise<NamedWorkspace[]> {
    const result = await this._file.load()
    if (result.status === 'read-only-defaulted') throw new Error('Saved workspaces are unavailable')
    return result.value.workspaces
  }

  save(workspace: NamedWorkspace, replace: boolean): Promise<'saved' | 'exists'> {
    const entry = { ...workspace, name: workspaceName(workspace.name) }
    const operation = this._writes.then(async() => {
      const workspaces = await this.list()
      const index = workspaces.findIndex((item) => item.name === entry.name)
      if (index >= 0 && !replace) return 'exists' as const
      if (index >= 0) workspaces[index] = entry
      else workspaces.push(entry)
      await this._file.write({ schemaVersion: 1, workspaces })
      return 'saved' as const
    })
    this._writes = operation.catch(() => {})
    return operation
  }
}
