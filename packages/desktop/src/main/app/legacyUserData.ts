import fs from 'fs'
import path from 'path'

// Chromium rebuilds these on demand, so copying them only costs time and disk space.
const REBUILT_ENTRIES = new Set([
  'Cache',
  'Code Cache',
  'GPUCache',
  'DawnGraphiteCache',
  'DawnWebGPUCache',
  'Crashpad',
  'blob_storage',
  'Service Worker',
  'Shared Dictionary',
  'logs'
])

/**
 * Copies a MarkText profile to `target` the first time MarkSpec starts with it, so preferences,
 * sessions and keybindings carry over. The MarkText profile is left untouched for MarkText.
 * A failed copy is removed so the next start tries again instead of using a partial profile.
 */
export const importLegacyUserData = (target: string, legacy: string): void => {
  if (fs.existsSync(target) || !fs.existsSync(legacy)) return
  try {
    fs.cpSync(legacy, target, {
      recursive: true,
      filter: (source) => !REBUILT_ENTRIES.has(path.relative(legacy, source).split(path.sep)[0] ?? '')
    })
  } catch (error) {
    // The logger is not configured yet: it writes into the profile being created.
    console.error('Could not import the MarkText profile:', error)
    fs.rmSync(target, { recursive: true, force: true })
  }
}
