import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import { createDefaultLayout } from '../../../src/shared/applicationState/defaults'
import { createStateId } from '../../../src/main/applicationState/identity'
import { NamedWorkspaceStore, workspacePreferences } from '../../../src/main/applicationState/namedWorkspaces'

it('keeps the saved list intact after a failed replacement', async() => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'markspec-named-workspaces-'))
  let fail = false
  const store = new NamedWorkspaceStore(directory, {
    beforeReplace: async() => {
      if (fail) throw new Error('Storage unavailable')
    }
  })
  const entry = {
    name: 'Notes',
    window: {
      id: createStateId(),
      updatedAtMs: 1,
      lastActivatedAtMs: 1,
      workspace: null,
      geometry: { normalBounds: { x: 0, y: 0, width: 1200, height: 800 }, maximized: false, displayId: null },
      layout: createDefaultLayout(),
      projectView: { roots: [] },
      documents: [],
      activeDocumentId: null
    },
    preferences: workspacePreferences({ theme: 'dark', useGitHubCliForPreviews: true })
  }
  try {
    await expect(Promise.all([
      store.save(entry, false),
      store.save({ ...entry, name: 'Review' }, false)
    ])).resolves.toEqual(['saved', 'saved'])
    await expect(store.save(entry, false)).resolves.toBe('exists')
    fail = true
    await expect(store.save({ ...entry, preferences: { theme: 'light' } }, true))
      .rejects.toThrow('Storage unavailable')
    const restored = await new NamedWorkspaceStore(directory).list()
    expect(restored.map(({ name, preferences }) => [name, preferences])).toEqual([
      ['Notes', { theme: 'dark' }], ['Review', { theme: 'dark' }]
    ])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
