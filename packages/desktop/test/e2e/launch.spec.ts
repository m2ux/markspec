import { expect, test } from '@playwright/test'
import path from 'node:path'
import type { ElectronApplication, Page } from 'playwright'
import { launchElectron, sendIpcToRenderer } from './helpers'

test.describe('Prosiform Studio startup', () => {
  let app: ElectronApplication
  let page: Page

  test.beforeAll(async() => {
    const { app: electronApp, page: firstPage } = await launchElectron()
    app = electronApp
    page = firstPage
  })

  test.afterAll(async() => {
    if (app) await app.close()
  })

  test('displays the default window title', async() => {
    const title = process.platform === 'darwin' ? 'Untitled-1' : 'Untitled-1 - Prosiform Studio'
    await expect(page).toHaveTitle(title)
  })

  test('stores native crash reports in the active profile', async() => {
    const { userData, crashDumps } = await app.evaluate(({ app }) => ({
      userData: app.getPath('userData'),
      crashDumps: app.getPath('crashDumps')
    }))
    expect(path.dirname(crashDumps)).toBe(userData)
  })

  test('renders the product logo in the About dialog', async() => {
    await sendIpcToRenderer(app, 'mt::about-dialog')
    const logo = page.locator('.about-dialog img.logo')
    await expect(logo).toBeVisible()
    await expect(logo).toHaveJSProperty('naturalWidth', 200)
  })
})
