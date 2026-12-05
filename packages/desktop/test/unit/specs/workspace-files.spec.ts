import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import { createDefaultLayout } from '../../../src/shared/applicationState/defaults'
import { createStateId } from '../../../src/main/applicationState/identity'
import { UnsupportedStateVersion } from '../../../src/main/applicationState/codec'
import { readWorkspaceFile, workspacePreferences, writeWorkspaceFile } from '../../../src/main/applicationState/workspaces'

it('stores one versioned workspace with portable preferences and validates its format on open', async() => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'markspec-workspace-file-'))
  const pathname = path.join(directory, 'Notes.workspace')
  const snapshot = {
    window: {
      id: createStateId(),
      workspaceFilePath: path.join(directory, 'Old.workspace'),
      updatedAtMs: 1,
      lastActivatedAtMs: 1,
      workspace: null,
      geometry: { normalBounds: { x: 0, y: 0, width: 1200, height: 800 }, maximized: false, displayId: null },
      layout: createDefaultLayout(),
      projectView: { roots: [] },
      documents: [],
      activeDocumentId: null
    },
    preferences: workspacePreferences({ theme: 'dark', customCss: 'body {}', useGitHubCliForPreviews: true })
  }
  try {
    await writeWorkspaceFile(pathname, snapshot)
    const file = JSON.parse(await readFile(pathname, 'utf8'))
    expect(file).toMatchObject({ kind: 'markspec-workspace', schemaVersion: 1, preferences: { theme: 'dark' } })
    expect(file.preferences).toEqual({ theme: 'dark' })
    expect(file.window).not.toHaveProperty('workspaceFilePath')
    file.window.workspaceFilePath = snapshot.window.workspaceFilePath
    file.preferences.customCss = 'html {}'
    file.preferences.useGitHubCliForPreviews = true
    await writeFile(pathname, JSON.stringify(file))
    const imported = await readWorkspaceFile(pathname)
    expect(imported.window).not.toHaveProperty('workspaceFilePath')
    expect(imported.preferences).toEqual({ theme: 'dark' })
    await writeFile(pathname, JSON.stringify({ ...file, schemaVersion: 2 }))
    await expect(readWorkspaceFile(pathname)).rejects.toBeInstanceOf(UnsupportedStateVersion)
    await writeFile(pathname, JSON.stringify({ ...file, window: { ...file.window, documents: [{}] } }))
    await expect(readWorkspaceFile(pathname)).rejects.toThrow('Invalid workspace snapshot')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
