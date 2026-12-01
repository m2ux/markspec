import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import { launchElectron } from './helpers'

const PREFERENCES = {
  language: 'en',
  autoRevealInSidebar: false,
  openFolderInNewWindow: false,
  openFilesInPreviewMode: false
}

const makeFolders = (): { fixture: string; alpha: string; beta: string } => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-folder-rail-'))
  const alpha = path.join(fixture, 'alpha')
  const beta = path.join(fixture, 'beta')
  for (const [directory, name] of [[alpha, 'a.md'], [beta, 'b.md']] as const) {
    fs.mkdirSync(directory)
    fs.writeFileSync(path.join(directory, name), `# ${name}\n`)
  }
  return { fixture, alpha, beta }
}

const addFolder = async(app: ElectronApplication, page: Page, directory: string): Promise<void> => {
  await app.evaluate(({ dialog }, selected) => {
    dialog.showOpenDialog = async() => ({ canceled: false, filePaths: [selected] })
  }, directory)
  await page.locator('.folder-rail .add-folder-button').click()
}

const openFromTree = async(page: Page, name: string): Promise<void> => {
  await page.locator('.project-tree .side-bar-file').filter({ hasText: name }).dblclick()
  await expect(page.locator('.tabs-container > li.active')).toContainText(name)
}

test('each folder icon switches the file list and its own tab set', async() => {
  const { fixture, alpha, beta } = makeFolders()
  const { app, page } = await launchElectron([alpha], {
    windowLayout: { showSideBar: true, showTabBar: true },
    preferences: PREFERENCES
  })
  const icons = page.locator('.folder-rail__item')
  const active = page.locator('.folder-rail__item[aria-current="true"]')
  const tabs = page.locator('.tabs-container > li')
  try {
    await expect(icons).toHaveCount(1)
    await expect(icons.first()).toHaveText('A')
    await expect(page.locator('.sidebar-title')).toHaveText('alpha')
    await openFromTree(page, 'a.md')

    await addFolder(app, page, beta)
    await expect(icons).toHaveCount(2)
    await expect(active).toHaveText('B')
    await expect(page.locator('.sidebar-title')).toHaveText('beta')
    // A new folder starts with no tabs, and alpha's tab stays open in the background.
    await expect(page.locator('.editor-tabs')).toHaveCount(0)
    await expect(page.locator('.project-tree .side-bar-file')).toHaveText(['b.md'])

    await openFromTree(page, 'b.md')
    await expect(tabs).toHaveCount(1)

    await icons.first().click()
    await expect(active).toHaveText('A')
    await expect(tabs).toHaveCount(1)
    await expect(tabs.first()).toContainText('a.md')
    await expect(page.locator('.project-tree .side-bar-file')).toHaveText(['a.md'])

    const colours = await icons.evaluateAll((items) =>
      items.map((item) => getComputedStyle(item).backgroundColor)
    )
    expect(new Set(colours).size).toBe(2)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('the active folder icon collapses and expands the file pane', async() => {
  const { fixture, alpha } = makeFolders()
  const { app, page } = await launchElectron([alpha], {
    windowLayout: { showSideBar: true },
    preferences: PREFERENCES
  })
  const host = page.locator('.side-bar-host')
  const icon = page.locator('.folder-rail__item').first()
  try {
    await expect(host).toHaveClass(/is-expanded/)
    await icon.click()
    await expect(host).toHaveClass(/is-floating/)
    await icon.click()
    await expect(host).toHaveClass(/is-expanded/)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('the folder rail follows the file pane to the right edge', async() => {
  const { fixture, alpha } = makeFolders()
  const { app, page } = await launchElectron([alpha], {
    windowLayout: { showSideBar: true },
    preferences: { ...PREFERENCES, sideBarPosition: 'right' }
  })
  try {
    const rail = await page.locator('.folder-rail').boundingBox()
    const pane = await page.locator('.side-bar').boundingBox()
    const width = await page.evaluate(() => window.innerWidth)
    expect(Math.round(rail!.x + rail!.width)).toBe(width)
    expect(pane!.x + pane!.width).toBeLessThanOrEqual(rail!.x + 1)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})
