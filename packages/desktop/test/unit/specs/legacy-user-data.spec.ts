import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AppPaths from '../../../src/main/app/paths'
import { importLegacyUserData } from '../../../src/main/app/legacyUserData'

const { app } = vi.hoisted(() => ({
  app: { isPackaged: true, getPath: vi.fn(), setPath: vi.fn() }
}))

vi.mock('electron', () => ({ app }))

describe('desktop profile', () => {
  const roots: string[] = []
  const tempDir = (): string => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-profile-'))
    roots.push(dir)
    return dir
  }

  afterEach(() => {
    for (const dir of roots.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
  })

  it('copies a MarkText profile without Chromium caches and leaves it in place', () => {
    const base = tempDir()
    const legacy = path.join(base, 'marktext')
    const target = path.join(base, 'MarkSpec')
    fs.mkdirSync(path.join(legacy, 'state'), { recursive: true })
    fs.mkdirSync(path.join(legacy, 'GPUCache'))
    fs.writeFileSync(path.join(legacy, 'preferences.json'), '{"theme":"dark"}')
    fs.writeFileSync(path.join(legacy, 'state', 'application-state.json'), '{}')
    fs.writeFileSync(path.join(legacy, 'GPUCache', 'data_0'), 'cache')

    importLegacyUserData(target, legacy)

    expect(fs.readFileSync(path.join(target, 'preferences.json'), 'utf8')).toBe('{"theme":"dark"}')
    expect(fs.existsSync(path.join(target, 'state', 'application-state.json'))).toBe(true)
    expect(fs.existsSync(path.join(target, 'GPUCache'))).toBe(false)
    expect(fs.existsSync(path.join(legacy, 'preferences.json'))).toBe(true)
  })

  it('never overwrites an existing MarkSpec profile', () => {
    const base = tempDir()
    const legacy = path.join(base, 'marktext')
    const target = path.join(base, 'MarkSpec')
    fs.mkdirSync(legacy)
    fs.mkdirSync(target)
    fs.writeFileSync(path.join(legacy, 'preferences.json'), 'old')
    fs.writeFileSync(path.join(target, 'preferences.json'), 'new')

    importLegacyUserData(target, legacy)

    expect(fs.readFileSync(path.join(target, 'preferences.json'), 'utf8')).toBe('new')
  })

  it('does nothing without a MarkText profile', () => {
    const base = tempDir()
    const target = path.join(base, 'MarkSpec')
    importLegacyUserData(target, path.join(base, 'marktext'))
    expect(fs.existsSync(target)).toBe(false)
  })

  it('opens the existing installed profile when Electron uses the new product name', () => {
    const base = tempDir()
    const installedProfile = path.join(base, 'MarkSpec')
    fs.mkdirSync(installedProfile)
    fs.writeFileSync(path.join(installedProfile, 'preferences.json'), '{"theme":"dark"}')
    app.getPath.mockImplementation((name: string) =>
      name === 'appData' ? base : path.join(base, 'Prosiform Studio')
    )

    const paths = new AppPaths()

    expect(paths.userDataPath).toBe(installedProfile)
    expect(app.setPath).toHaveBeenLastCalledWith('userData', installedProfile)
    expect(fs.readFileSync(path.join(paths.preferencesPath, 'preferences.json'), 'utf8')).toBe(
      '{"theme":"dark"}'
    )
  })

  it('uses an explicit profile directory in a packaged app', () => {
    const isolatedProfile = tempDir()

    const paths = new AppPaths(isolatedProfile)

    expect(paths.userDataPath).toBe(isolatedProfile)
    expect(app.setPath).toHaveBeenLastCalledWith('userData', isolatedProfile)
  })
})
