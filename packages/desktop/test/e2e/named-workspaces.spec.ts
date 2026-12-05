import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import type { ElectronApplication } from 'playwright'
import { clickMenuById, expectNoRendererErrors, launchElectron, sendIpcToRenderer, waitForEditor, waitForMenuReady } from './helpers'

const box = (page: Page) => page.locator('.el-message-box').last()
const confirm = (page: Page) => box(page).locator('.el-message-box__btns button').last().click()
const cancel = (page: Page) => box(page).locator('.el-message-box__btns button').first().click()

async function nameWorkspace(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await expect(page.locator('.el-message-box')).toHaveCount(0)
  await clickMenuById(app, 'saveWorkspace')
  await box(page).getByRole('textbox').fill(name)
  await confirm(page)
}

async function saveWorkspace(app: ElectronApplication, page: Page, name: string): Promise<void> {
  await nameWorkspace(app, page, name)
  await expect(page.locator('.el-notification').filter({ hasText: name })).toContainText('Workspace saved')
}

async function openWorkspace(app: ElectronApplication, page: Page, name: string): Promise<Page> {
  await expect(page.locator('.el-message-box')).toHaveCount(0)
  await clickMenuById(app, 'openWorkspace')
  await box(page).getByRole('combobox').click()
  await page.getByRole('option', { name, exact: true }).click()
  const opened = app.waitForEvent('window')
  await confirm(page)
  return opened
}

test('restores named layouts, folder selection, tabs, modes and settings after restart', async() => {
  const info = test.info()
  const profile = info.outputPath('profile')
  const notes = info.outputPath('Notes')
  const drafts = info.outputPath('Drafts')
  fs.mkdirSync(notes, { recursive: true })
  fs.mkdirSync(drafts)
  const index = path.join(notes, 'index.md')
  fs.writeFileSync(index, '# Index\n\n[Review](review.md)\n')
  fs.writeFileSync(path.join(notes, 'review.md'), '# Review\n')
  let current = await launchElectron([notes, drafts, index], {
    userDataDir: profile,
    preferences: { language: 'en', defaultOpenMode: 'read', restoreEditors: false, restoreLayoutState: false },
    suppressErrorDialog: true
  })
  try {
    const { app, page } = current
    await waitForEditor(page)
    await waitForMenuReady(app)
    const icons = page.locator('.folder-rail__item')
    await expect(icons).toHaveCount(2)
    if (await icons.first().getAttribute('aria-current') !== 'true') await icons.first().click()
    const halves = page.getByRole('button', { name: 'Split into Halves' })
    await halves.click()
    await page.locator('.document-pane[data-pane="0"]').getByRole('link', { name: 'Review' }).click()
    await expect(page.locator('.document-pane[data-pane="1"] h1')).toContainText('Review')
    await page.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', {
      theme: 'dark', followSystemTheme: false, zoom: 1.2, fontSize: 19,
      sideBarPosition: 'right', tocPosition: 'left'
    }))
    await saveWorkspace(app, page, 'Reading')

    const split = page.getByRole('button', { name: 'Source and Preview' })
    await split.click()
    await expect(split).toHaveAttribute('aria-pressed', 'true')
    await saveWorkspace(app, page, 'Source')

    await nameWorkspace(app, page, 'Reading')
    await expect(box(page)).toContainText('Replace the saved workspace')
    await cancel(page)
    await split.click()
    await icons.nth(1).click()
    await expect(icons.nth(1)).toHaveAttribute('aria-current', 'true')
    await saveWorkspace(app, page, 'Empty folder')
    await app.close()

    current = await launchElectron([], { userDataDir: profile, suppressErrorDialog: true })
    const source = current.page
    await waitForEditor(source)
    await waitForMenuReady(current.app)
    await source.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', {
      theme: 'light', zoom: 1, fontSize: 15, urlPreviewWhitelist: ['https://example.com/*']
    }))
    const restored = await openWorkspace(current.app, source, 'Reading')
    await waitForEditor(restored)
    await expect(restored.locator('.document-pane[data-pane="0"] h1')).toContainText('Index')
    await expect(restored.locator('.document-pane[data-pane="1"] h1')).toContainText('Review')
    await expect(restored.locator('.document-pane.is-focused')).toHaveAttribute('data-pane', '0')
    await expect(restored.locator('.folder-rail.is-right')).toBeVisible()
    await expect(restored.locator('.folder-rail__item').first()).toHaveAttribute('aria-current', 'true')
    await expect(restored.getByRole('button', { name: /^Reading Mode/ })).toHaveAttribute('aria-pressed', 'true')
    const preferences = await restored.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::get'))
    expect(preferences).toMatchObject({
      theme: 'dark', zoom: 1.2, fontSize: 19, tocPosition: 'left',
      restoreLayoutState: false, restoreEditors: false, urlPreviewWhitelist: ['https://example.com/*']
    })

    const preview = await openWorkspace(current.app, restored, 'Source')
    const previewToggle = preview.getByRole('button', { name: 'Source and Preview' })
    await expect(previewToggle).toHaveAttribute('aria-pressed', 'true')
    await previewToggle.click()
    await expect(preview.locator('.document-pane[data-pane="1"] h1')).toContainText('Review')
    await expect(preview.getByRole('button', { name: /^Reading Mode/ })).toHaveAttribute('aria-pressed', 'true')

    const empty = await openWorkspace(current.app, preview, 'Empty folder')
    await expect(empty.locator('.folder-rail__item').nth(1)).toHaveAttribute('aria-current', 'true')
    await expect(empty.locator('.tabs-container > li')).toHaveCount(0)
    await empty.locator('.folder-rail__item').first().click()
    await expect(empty.locator('.document-pane[data-pane="0"] h1')).toContainText('Index')
    await expectNoRendererErrors(current.app)
  } finally {
    await current.app.close()
  }
})

test('opens the surviving files and preserves dirty and untitled buffers in the source window', async() => {
  const profile = test.info().outputPath('profile')
  const root = test.info().outputPath('Files')
  const missingRoot = test.info().outputPath('Missing folder')
  fs.mkdirSync(root, { recursive: true })
  fs.mkdirSync(missingRoot)
  const existing = path.join(root, 'existing.md')
  const missing = path.join(root, 'missing.md')
  fs.writeFileSync(existing, '# Saved text\n')
  fs.writeFileSync(missing, '# File to remove\n')
  const { app, page } = await launchElectron([root, missingRoot, existing, missing], {
    userDataDir: profile,
    preferences: { language: 'en' },
    suppressErrorDialog: true
  })
  const editor = (target: Page) => target.getByRole('textbox', { name: 'Document', exact: true })
  try {
    await waitForEditor(page)
    await waitForMenuReady(app)
    await page.locator('.tabs-container > li').filter({ hasText: 'existing.md' }).click()
    await editor(page).fill('Dirty file text')
    await sendIpcToRenderer(app, 'mt::new-untitled-tab', true)
    await editor(page).fill('Untitled draft text')
    await saveWorkspace(app, page, 'Draft session')
    const recovery = path.join(profile, 'recovery')
    const records = () => fs.readdirSync(recovery, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile()).map(({ parentPath, name }) => path.join(parentPath, name)).sort()
    const before = records()
    expect(before).toHaveLength(2)
    fs.unlinkSync(missing)
    fs.rmdirSync(missingRoot)
    await app.evaluate(({ dialog }) => {
      const calls: string[] = []
      Object.assign(globalThis, { workspaceWarnings: calls })
      dialog.showMessageBox = async(target: Electron.BaseWindow | Electron.MessageBoxOptions, options?: Electron.MessageBoxOptions) => {
        const message = options ?? target as Electron.MessageBoxOptions
        calls.push(message.detail ?? '')
        return { response: 0, checkboxChecked: false }
      }
    })
    const restored = await openWorkspace(app, page, 'Draft session')
    await expect(editor(restored)).toContainText('Saved text')
    await expect(restored.locator('.tabs-container > li')).toHaveCount(1)
    await expect.poll(() => app.evaluate(() =>
      Reflect.get(globalThis, 'workspaceWarnings'))).toEqual([[missingRoot, missing].join('\n')])
    await expect(editor(page)).toContainText('Untitled draft text')
    await page.locator('.tabs-container > li').filter({ hasText: 'existing.md' }).click()
    await expect(editor(page)).toContainText('Dirty file text')
    expect(records()).toEqual(expect.arrayContaining(before))
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('restores a workspace with no folders or saved tabs', async() => {
  const { app, page } = await launchElectron([], {
    preferences: { language: 'en', fontSize: 21 },
    suppressErrorDialog: true
  })
  try {
    await waitForEditor(page)
    await waitForMenuReady(app)
    await clickMenuById(app, 'tabBarMenuItem')
    const tabBar = page.locator('.tabs-container')
    await expect(tabBar).toBeHidden()
    await saveWorkspace(app, page, 'Blank canvas')
    await page.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', { fontSize: 18 }))
    const restored = await openWorkspace(app, page, 'Blank canvas')
    await waitForEditor(restored)
    await expect(restored.locator('.folder-rail__item')).toHaveCount(0)
    await expect(restored.locator('.tabs-container')).toBeHidden()
    expect(await restored.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::get')))
      .toMatchObject({ fontSize: 21 })
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})
