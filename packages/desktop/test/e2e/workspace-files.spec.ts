import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import type { ElectronApplication } from 'playwright'
import { clickMenuById, expectNoRendererErrors, launchElectron, sendIpcToRenderer, waitForEditor, waitForMenuReady } from './helpers'

const paneTabs = (page: Page, pane: number) => page.locator('.tabs-container[data-pane="' + pane + '"] > li')

async function saveWorkspace(app: ElectronApplication, page: Page, pathname: string, saveAs = false): Promise<void> {
  await app.evaluate(({ dialog }, destination) => {
    dialog.showSaveDialog = async(target: Electron.BaseWindow | Electron.SaveDialogOptions, options?: Electron.SaveDialogOptions) => {
      const settings = options ?? target as Electron.SaveDialogOptions
      Object.assign(globalThis, { workspaceSaveDefault: settings.defaultPath })
      return { canceled: false, filePath: destination }
    }
  }, pathname)
  await clickMenuById(app, saveAs ? 'saveWorkspaceAs' : 'saveWorkspace')
  const name = path.basename(pathname)
  await expect(page.locator('.el-notification').filter({ hasText: name })).toContainText('Workspace saved')
  if (!saveAs)
    expect(await app.evaluate(() => Reflect.get(globalThis, 'workspaceSaveDefault'))).toBe('markspec.workspace')
}

async function pickWorkspaceFile(app: ElectronApplication, pathname: string): Promise<void> {
  await app.evaluate(({ dialog }, source) => {
    dialog.showOpenDialog = async() => ({ canceled: false, filePaths: [source] })
  }, pathname)
}

async function openWorkspace(app: ElectronApplication, pathname: string): Promise<Page> {
  await pickWorkspaceFile(app, pathname)
  const opened = app.waitForEvent('window')
  await clickMenuById(app, 'openWorkspace')
  return opened
}

async function clickWorkspaceMenu(app: ElectronApplication, page: Page, id: string): Promise<void> {
  const window = await app.browserWindow(page)
  const windowId = await window.evaluate((native) => native.id)
  await app.evaluate(({ Menu, BrowserWindow }, request) => {
    const target = BrowserWindow.fromId(request.windowId)
    const item = Menu.getApplicationMenu()?.getMenuItemById('workspaceMenu')?.submenu?.getMenuItemById(request.id)
    if (!target || !item) throw new Error('Workspace menu or editor window is unavailable')
    item.click(undefined, target, target.webContents)
  }, { id, windowId })
}

test('opens moved workspace files with their layouts, folders, tabs, modes and settings', async() => {
  const info = test.info()
  const profile = info.outputPath('profile')
  const bundle = info.outputPath('bundle')
  const moved = info.outputPath('moved')
  const notes = path.join(bundle, 'Notes')
  const drafts = path.join(bundle, 'Drafts')
  fs.mkdirSync(notes, { recursive: true })
  fs.mkdirSync(drafts)
  const index = path.join(notes, 'index.md')
  fs.writeFileSync(index, '# Index\n\n[Review](review.md)\n\n[Appendix](appendix.md)\n\n[Glossary](glossary.md)\n')
  fs.writeFileSync(path.join(notes, 'review.md'), '# Review\n')
  fs.writeFileSync(path.join(notes, 'appendix.md'), '# Appendix\n')
  fs.writeFileSync(path.join(notes, 'glossary.md'), '# Glossary\n')
  let current = await launchElectron([notes, drafts, index], {
    userDataDir: profile,
    preferences: { language: 'en', defaultOpenMode: 'read', restoreEditors: false, restoreLayoutState: false },
    suppressErrorDialog: true
  })
  try {
    const { app, page } = current
    await waitForEditor(page)
    await waitForMenuReady(app)
    expect(await app.evaluate(({ Menu }) => {
      const menu = Menu.getApplicationMenu()?.items.find((item) => item.id === 'workspaceMenu')
      return { label: menu?.label, items: menu?.submenu?.items.map(({ id, label }) => ({ id, label })) }
    })).toEqual({
      label: 'Workspace',
      items: [
        { id: 'openWorkspace', label: 'Open...' },
        { id: 'saveWorkspace', label: 'Save' },
        { id: 'saveWorkspaceAs', label: 'Save As...' }
      ]
    })
    const icons = page.locator('.folder-rail__item')
    await expect(icons).toHaveCount(2)
    if (await icons.first().getAttribute('aria-current') !== 'true') await icons.first().click()
    const halves = page.getByRole('button', { name: 'Split into Halves' })
    await halves.click()
    await page.locator('.document-pane[data-pane="0"]').getByRole('link', { name: 'Review' }).click()
    await expect(page.locator('.document-pane[data-pane="1"] h1')).toContainText('Review')
    await page.locator('.document-pane[data-pane="0"]').getByRole('link', { name: 'Appendix' }).click()
    await expect(page.locator('.document-pane[data-pane="1"] h1')).toContainText('Appendix')
    await page.locator('.document-pane[data-pane="0"]').getByRole('link', { name: 'Glossary' }).click()
    await expect(page.locator('.document-pane[data-pane="1"] h1')).toContainText('Glossary')
    await paneTabs(page, 1).filter({ hasText: 'appendix.md' }).click()
    await expect(page.locator('.document-pane[data-pane="1"] h1')).toContainText('Appendix')
    await expect(page.locator('.document-pane.is-focused')).toHaveAttribute('data-pane', '1')
    await sendIpcToRenderer(app, 'mt::set-view-layout', { showSideBar: true, sideBarWidth: 320 })
    await clickMenuById(app, 'tocMenuItem')
    await page.evaluate(() => {
      const root = document.querySelector('#app') as Element & {
        __vue_app__: { config: { globalProperties: { $pinia: { _s: Map<string, { SET_OUTLINE_WIDTH(width: number): void }> } } } }
      }
      root.__vue_app__.config.globalProperties.$pinia._s.get('layout')?.SET_OUTLINE_WIDTH(300)
    })
    await page.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', {
      theme: 'dark', followSystemTheme: false, zoom: 1.2, fontSize: 19,
      sideBarPosition: 'right', tocPosition: 'right'
    }))
    const reading = path.join(bundle, 'Reading.workspace')
    await saveWorkspace(app, page, reading)
    const original = fs.readFileSync(reading, 'utf8')

    const split = page.getByRole('button', { name: 'Source and Preview' })
    await split.click()
    await expect(split).toHaveAttribute('aria-pressed', 'true')
    await saveWorkspace(app, page, path.join(bundle, 'Source.workspace'), true)
    expect(fs.readFileSync(reading, 'utf8')).toBe(original)
    await split.click()
    await icons.nth(1).click()
    await expect(icons.nth(1)).toHaveAttribute('aria-current', 'true')
    await saveWorkspace(app, page, path.join(bundle, 'Empty folder.workspace'), true)
    await app.close()
    fs.renameSync(bundle, moved)

    current = await launchElectron([], {
      userDataDir: info.outputPath('other-profile'),
      preferences: { language: 'en', restoreLayoutState: false, restoreEditors: false },
      suppressErrorDialog: true
    })
    const source = current.page
    await waitForEditor(source)
    await waitForMenuReady(current.app)
    await source.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', {
      theme: 'light', zoom: 1, fontSize: 15, urlPreviewWhitelist: ['https://example.com/*']
    }))
    const restored = await openWorkspace(current.app, path.join(moved, 'Reading.workspace'))
    await waitForEditor(restored)
    await expect(restored.locator('.document-pane[data-pane="0"] h1')).toContainText('Index')
    await expect(restored.locator('.document-pane[data-pane="1"] h1')).toContainText('Appendix')
    await expect(restored.locator('.document-pane.is-focused')).toHaveAttribute('data-pane', '1')
    await expect(paneTabs(restored, 1)).toHaveText(['review.md', 'appendix.md', 'glossary.md'])
    await expect(restored.locator('.tabs-container[data-pane="1"] > li.active')).toHaveText('appendix.md')
    await expect(restored).toHaveTitle(/^appendix\.md/)
    await expect(restored.locator('.folder-rail.is-right')).toBeVisible()
    await expect(restored.locator('.folder-rail__item').first()).toHaveAttribute('aria-label', /Notes/)
    await expect(restored.locator('.folder-rail__item').nth(1)).toHaveAttribute('aria-label', /Drafts/)
    const sideBar = restored.locator('.side-bar-host')
    await expect(sideBar).toHaveClass(/is-expanded/)
    await expect(sideBar).toHaveAttribute('style', /--side-bar-width: 320px/)
    const outline = restored.locator('.document-outline')
    await expect(outline).not.toHaveClass(/is-expanded/)
    await expect(outline).toHaveClass(/is-right/)
    await expect(outline).toHaveAttribute('style', /--outline-width: 300px/)
    await expect(restored.locator('.folder-rail__item').first()).toHaveAttribute('aria-current', 'true')
    await expect(restored.getByRole('button', { name: /^Reading Mode/ })).toHaveAttribute('aria-pressed', 'true')
    const preferences = await restored.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::get'))
    expect(preferences).toMatchObject({
      theme: 'dark', zoom: 1.2, fontSize: 19, tocPosition: 'right',
      restoreLayoutState: false, restoreEditors: false, urlPreviewWhitelist: ['https://example.com/*']
    })

    const preview = await openWorkspace(current.app, path.join(moved, 'Source.workspace'))
    const previewToggle = preview.getByRole('button', { name: 'Source and Preview' })
    await expect(previewToggle).toHaveAttribute('aria-pressed', 'true')
    await previewToggle.click()
    await expect(preview.locator('.document-pane[data-pane="1"] h1')).toContainText('Appendix')
    await expect(preview.getByRole('button', { name: /^Reading Mode/ })).toHaveAttribute('aria-pressed', 'true')

    const empty = await openWorkspace(current.app, path.join(moved, 'Empty folder.workspace'))
    await expect(empty.locator('.folder-rail__item').nth(1)).toHaveAttribute('aria-current', 'true')
    await expect(empty.locator('.tabs-container > li')).toHaveCount(0)
    await empty.locator('.folder-rail__item').first().click()
    await expect(empty.locator('.document-pane[data-pane="0"] h1')).toContainText('Index')
    await expectNoRendererErrors(current.app)
  } finally {
    await current.app.close()
  }
})

test('restores collapsed pane slots when expanding an opened workspace', async() => {
  const folder = test.info().outputPath('notes')
  fs.mkdirSync(folder, { recursive: true })
  const index = path.join(folder, 'index.md')
  const workspace = path.join(folder, 'Layout.workspace')
  fs.writeFileSync(index, '# Index\n\n[Second](second.md)\n')
  fs.writeFileSync(path.join(folder, 'second.md'), '# Second\n\n[Third](third.md)\n')
  fs.writeFileSync(path.join(folder, 'third.md'), '# Third\n')
  const { app, page } = await launchElectron([folder, index], {
    preferences: { language: 'en', defaultOpenMode: 'read' },
    suppressErrorDialog: true
  })
  const pane = (target: Page, slot: number) => target.locator('.document-pane[data-pane="' + slot + '"]')
  try {
    await waitForEditor(page)
    await waitForMenuReady(app)
    await page.getByRole('button', { name: 'Split into Quarters' }).click()
    await pane(page, 0).getByRole('link', { name: 'Second' }).click()
    await pane(page, 1).getByRole('link', { name: 'Third' }).click()
    await expect(pane(page, 2).locator('h1')).toContainText('Third')
    await page.getByRole('button', { name: 'Split into Halves' }).click()
    await expect(page.locator('.document-pane')).toHaveCount(2)
    await saveWorkspace(app, page, workspace)

    const restored = await openWorkspace(app, workspace)
    await expect(restored.locator('.document-pane')).toHaveCount(2)
    await restored.getByRole('button', { name: 'Split into Quarters' }).click()
    await expect(pane(restored, 2).locator('h1')).toContainText('Third')
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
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
    await expect(page.locator('.tabs-container > li.active')).toContainText('Untitled')
    await editor(page).fill('Untitled draft text')
    const workspace = test.info().outputPath('Draft session.workspace')
    await saveWorkspace(app, page, workspace.slice(0, -'.workspace'.length))
    expect(fs.existsSync(workspace)).toBe(true)
    expect(fs.readFileSync(workspace, 'utf8')).not.toMatch(/Dirty file text|Untitled draft text/)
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
    const restored = await openWorkspace(app, workspace)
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

test('saves back to the open workspace and preserves that destination after restart', async() => {
  const info = test.info()
  const workspace = info.outputPath('Blank canvas.workspace')
  const profile = info.outputPath('profile')
  let current = await launchElectron([], {
    userDataDir: profile,
    preferences: { language: 'en', fontSize: 21 },
    suppressErrorDialog: true
  })
  try {
    const { app, page } = current
    await waitForEditor(page)
    await waitForMenuReady(app)
    await clickMenuById(app, 'tabBarMenuItem')
    const tabBar = page.locator('.tabs-container')
    await expect(tabBar).toBeHidden()
    await saveWorkspace(app, page, workspace)
    await page.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', { fontSize: 18 }))
    const restored = await openWorkspace(app, workspace)
    await waitForEditor(restored)
    await expect(restored.locator('.folder-rail__item')).toHaveCount(0)
    await expect(restored.locator('.tabs-container')).toBeHidden()
    expect(await restored.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::get')))
      .toMatchObject({ fontSize: 21 })
    await expectNoRendererErrors(app)
    await app.close()

    current = await launchElectron([], { userDataDir: profile, suppressErrorDialog: true })
    await waitForEditor(current.page)
    await waitForMenuReady(current.app)
    await current.app.evaluate(({ dialog }) => {
      dialog.showSaveDialog = async() => ({ canceled: true, filePath: '' })
    })
    await current.page.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::update', { fontSize: 23 }))
    await expect(current.page.evaluate(() => window.electron.ipcRenderer.invoke('mt::workspace::save', true)))
      .resolves.toBeNull()
    await clickWorkspaceMenu(current.app, current.page, 'saveWorkspace')
    await expect.poll(() => JSON.parse(fs.readFileSync(workspace, 'utf8')).preferences.fontSize).toBe(23)
    await expect(current.page.locator('.el-notification').filter({ hasText: 'Workspace saved' })).toBeVisible()
    const invalid = info.outputPath('Invalid.workspace')
    fs.writeFileSync(invalid, JSON.stringify({ kind: 'markspec-workspace', schemaVersion: 99 }))
    await pickWorkspaceFile(current.app, invalid)
    const windows = current.app.windows().length
    await clickWorkspaceMenu(current.app, current.page, 'openWorkspace')
    await expect(current.page.locator('.el-notification').filter({ hasText: 'Prosiform Studio could not open this workspace.' }))
      .toBeVisible()
    expect(current.app.windows()).toHaveLength(windows)
    expect(await current.page.evaluate(() => window.electron.ipcRenderer.invoke('mt::preferences::get')))
      .toMatchObject({ fontSize: 23 })
  } finally {
    await current.app.close()
  }
})
