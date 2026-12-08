import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { ElectronApplication, Locator, Page } from 'playwright'
import { expectNoRendererErrors, launchElectron, sendIpcToRenderer } from './helpers'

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

const chooseSidebarMenuItem = async(app: ElectronApplication, label: string, checked?: boolean): Promise<void> => {
  await app.evaluate(({ ipcMain }, expected) => {
    ipcMain.removeAllListeners('mt::menu::popup')
    ipcMain.on('mt::menu::popup', (event, items: Array<{
      id?: string; label?: string; enabled?: boolean; type?: string; checked?: boolean
    }>) => {
      const item = items.find(item => item.label === expected.label)
      if (!item?.id || item.enabled === false) throw new Error(`Unavailable menu item: ${expected.label}`)
      if (expected.checked !== undefined && (item.type !== 'checkbox' || item.checked !== expected.checked)) {
        throw new Error(`Unexpected checkbox state: ${JSON.stringify(item)}`)
      }
      event.sender.send('mt::menu::click', { id: item.id })
      event.sender.send('mt::menu::closed')
    })
  }, { label, checked })
}

const openFromTree = async(page: Page, name: string): Promise<void> => {
  await page.locator('.project-tree .side-bar-file').filter({ hasText: name }).dblclick()
  await expect(page.locator('.tabs-container > li.active')).toContainText(name)
}

const dragTab = async(page: Page, tab: Locator, target: Locator, highlight = false): Promise<void> => {
  const start = await tab.boundingBox()
  const end = await target.boundingBox()
  if (!start || !end) throw new Error('Drag source and target must both be visible')
  await page.mouse.move(start.x + 20, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 15 })
  if (highlight) await expect(target).toHaveClass(/is-tab-drop-target/)
  await page.mouse.up()
  if (highlight) await expect(target).not.toHaveClass(/is-tab-drop-target/)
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

test('Home stays at the top and opens the OS home directory alongside pinned folders', async() => {
  const { fixture, alpha } = makeFolders()
  const { app, page } = await launchElectron([alpha], {
    windowLayout: { showSideBar: true },
    preferences: PREFERENCES,
    env: { HOME: fixture, USERPROFILE: fixture }
  })
  try {
    const homePath = fs.realpathSync(await app.evaluate(({ app }) => app.getPath('home')))
    const home = page.getByRole('button', { name: 'Home', exact: true })
    const first = page.locator('.folder-rail__list button').first()
    const pinned = page.getByRole('button', { name: 'alpha', exact: true })
    await expect(first).toHaveAccessibleName('Home')
    await expect(pinned).toHaveAttribute('aria-current', 'true')

    await home.click()
    await expect(home).toHaveAttribute('aria-current', 'true')
    await expect(home).toHaveAttribute('data-folder-key', homePath)
    await expect(page.locator('.project-tree')).toHaveAttribute('data-tree-root', homePath)
    await expect(pinned).toBeVisible()

    await pinned.click()
    await expect(page.locator('.project-tree .side-bar-file')).toHaveText(['a.md'])
    await home.click()
    await expect(first).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('.folder-rail__list button')).toHaveCount(2)
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('bundle views stay together at the bottom of the folder rail', async() => {
  const { fixture, alpha, beta } = makeFolders()
  const first = path.join(fixture, 'first.bundles')
  const second = path.join(fixture, 'second.bundles')
  fs.mkdirSync(first)
  fs.mkdirSync(second)
  const { app, page } = await launchElectron([alpha], { preferences: PREFERENCES })
  try {
    for (const directory of [first, second, beta]) {
      await addFolder(app, page, directory)
      await expect(page.getByRole('button', { name: path.basename(directory), exact: true }))
        .toHaveAttribute('aria-current', 'true')
    }

    const rail = page.getByRole('navigation', { name: 'Folders' })
    const folders = rail.locator('.folder-rail__button')
    await expect(folders).toHaveCount(5)
    expect(await folders.evaluateAll(items => items.map(item => item.getAttribute('aria-label'))))
      .toEqual(['Home', 'alpha', 'beta', 'first.bundles', 'second.bundles'])
    const [lastRegular, bundleList, footer] = await Promise.all([
      folders.nth(2).boundingBox(),
      rail.locator('.folder-rail__list--bundles').boundingBox(),
      rail.locator('.folder-rail__footer').boundingBox()
    ])
    if (!lastRegular || !bundleList || !footer) throw new Error('The folder rail sections must be visible')
    expect(bundleList.y - (lastRegular.y + lastRegular.height)).toBeGreaterThan(40)
    expect(bundleList.y + bundleList.height).toBe(footer.y)
    await folders.nth(2).press('ArrowDown')
    await expect(folders.nth(3)).toBeFocused()
  } finally {
    await app.close()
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

test('an OS open-file event points Home at the file’s folder', async() => {
  const { fixture, alpha, beta } = makeFolders()
  const { app, page } = await launchElectron([alpha], {
    windowLayout: { showSideBar: true },
    preferences: { ...PREFERENCES, folderRailHomeDirectory: alpha }
  })
  try {
    const home = page.getByRole('button', { name: 'Home', exact: true })
    await expect(home).toHaveAttribute('data-folder-key', fs.realpathSync(alpha))
    await app.evaluate(({ app }, pathname) => {
      app.emit('open-file', { preventDefault() {} }, pathname)
    }, path.join(beta, 'b.md'))
    await expect(page.locator('.tabs-container > li.active')).toContainText('b.md')
    await expect(home).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('.project-tree')).toHaveAttribute('data-tree-root', fs.realpathSync(beta))
    await expect(page.getByRole('button', { name: 'alpha', exact: true })).toBeVisible()
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('Add Folder pins a subfolder from the file tree and restores it after restart', async() => {
  const { fixture, alpha } = makeFolders()
  const userDataDir = path.join(fixture, 'profile')
  const nested = path.join(alpha, 'notes')
  fs.mkdirSync(nested)
  fs.writeFileSync(path.join(nested, 'note.md'), '# Notes')
  const { app, page } = await launchElectron([alpha], {
    userDataDir,
    windowLayout: { showSideBar: true },
    preferences: PREFERENCES
  })
  let running = app
  try {
    await chooseSidebarMenuItem(app, 'Add Folder')

    const folder = page.locator('.folder-name').filter({ hasText: /^notes$/ })
    await folder.click({ button: 'right' })
    await expect(page.locator('.folder-rail__item[aria-current="true"]')).toHaveAccessibleName('notes')
    await expect(page.locator('.project-tree .side-bar-file')).toHaveText(['note.md'])

    await page.getByRole('button', { name: 'alpha', exact: true }).click()
    await expect(folder).toBeVisible()
    await expect(page.locator('.project-tree .side-bar-file')).toHaveText(['a.md'])
    await expect.poll(() => {
      const statePath = path.join(userDataDir, 'state', 'application-state.json')
      const state = JSON.parse(fs.readFileSync(statePath, 'utf8'))
      return state.session.windows[0].workspace.roots.length
    }).toBe(2)

    await app.close()
    const restored = await launchElectron([], { userDataDir })
    running = restored.app
    await expect(restored.page.locator('.folder-rail__item')).toHaveCount(2)
    await restored.page.getByRole('button', { name: 'notes', exact: true }).click()
    await expect(restored.page.locator('.project-tree .side-bar-file')).toHaveText(['note.md'])
  } finally {
    await running.close().catch(() => {})
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('Home remembers the chosen folder and can be reset to the system default', async() => {
  const { fixture, alpha } = makeFolders()
  const userDataDir = path.join(fixture, 'profile')
  const nested = path.join(alpha, 'notes')
  fs.mkdirSync(nested)
  fs.writeFileSync(path.join(nested, 'note.md'), '# Notes')
  const destination = fs.realpathSync(nested)
  const { app, page } = await launchElectron([alpha], {
    userDataDir,
    windowLayout: { showSideBar: true },
    preferences: PREFERENCES
  })
  let running = app
  try {
    await chooseSidebarMenuItem(app, 'Set as Home')

    await page.locator('.folder-name').filter({ hasText: /^notes$/ }).click({ button: 'right' })
    await expect.poll(() => page.evaluate(async() => {
      const preferences = await window.electron.ipcRenderer.invoke('mt::preferences::get')
      return preferences.folderRailHomeDirectory
    })).toBe(destination)

    const home = page.getByRole('button', { name: 'Home', exact: true })
    await home.click()
    await expect(home).toHaveAttribute('data-folder-key', destination)
    await expect(home).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('.project-tree .side-bar-file')).toHaveText(['note.md'])

    const rejected = await page.evaluate(
      file => window.electron.ipcRenderer.invoke('mt::preferences::set-home', file),
      path.join(nested, 'note.md')
    )
    expect(rejected).toBe(false)
    await page.getByRole('button', { name: 'alpha', exact: true }).click()
    await app.close()

    const restored = await launchElectron([], {
      userDataDir,
      env: { HOME: fixture, USERPROFILE: fixture }
    })
    running = restored.app
    const restoredHome = restored.page.getByRole('button', { name: 'Home', exact: true })
    await expect(restoredHome).toHaveAttribute('data-folder-key', destination)
    await restoredHome.click()
    await expect(restored.page.locator('.project-tree .side-bar-file')).toHaveText(['note.md'])

    await chooseSidebarMenuItem(restored.app, 'Reset Home to Default')
    await restoredHome.click({ button: 'right' })
    await expect(restoredHome).not.toHaveAttribute('data-folder-key', destination)
    const preferences = JSON.parse(fs.readFileSync(path.join(userDataDir, 'preferences.json'), 'utf8'))
    expect(preferences.folderRailHomeDirectory).toBe('')

    const homePath = fs.realpathSync(await restored.app.evaluate(({ app }) => app.getPath('home')))
    await expect(restoredHome).toHaveAttribute('data-folder-key', homePath)
    await expect(restoredHome).toHaveAttribute('aria-current', 'true')

    await chooseSidebarMenuItem(restored.app, 'Previous Home')
    await restoredHome.click({ button: 'right' })
    await expect(restoredHome).toHaveAttribute('data-folder-key', destination)
    await expect(restored.page.locator('.project-tree .side-bar-file')).toHaveText(['note.md'])
    await chooseSidebarMenuItem(restored.app, 'Previous Home')
    await restoredHome.click({ button: 'right' })
    await expect(restoredHome).toHaveAttribute('data-folder-key', homePath)
    await expect(restored.page.locator('.folder-rail__list button')).toHaveCount(2)
  } finally {
    await running.close().catch(() => {})
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('changing Home keeps pins and documents and offers the previous location after restart', async() => {
  const { fixture, alpha, beta } = makeFolders()
  const userDataDir = path.join(fixture, 'profile')
  const notes = path.join(alpha, 'notes')
  const next = path.join(notes, 'next')
  fs.mkdirSync(next, { recursive: true })
  fs.writeFileSync(path.join(notes, 'note.md'), '# Note')
  fs.writeFileSync(path.join(next, 'next.md'), '# Next')
  const firstHome = fs.realpathSync(notes)
  const secondHome = fs.realpathSync(next)
  const { app, page } = await launchElectron([alpha], {
    userDataDir,
    windowLayout: { showSideBar: true, showTabBar: true },
    preferences: PREFERENCES
  })
  let running = app
  const location = (page: Page) => page.evaluate(async() =>
    (await window.electron.ipcRenderer.invoke('mt::preferences::get')).folderRailHomeDirectory
  )
  try {
    const home = page.getByRole('button', { name: 'Home', exact: true })
    await chooseSidebarMenuItem(app, 'Set as Home')
    await page.locator('.folder-name').filter({ hasText: /^notes$/ }).click({ button: 'right' })
    await expect.poll(() => location(page)).toBe(firstHome)
    await expect(page.getByRole('button', { name: 'alpha', exact: true })).toHaveAttribute('aria-current', 'true')
    await addFolder(app, page, beta)
    await expect(page.getByRole('button', { name: 'beta', exact: true })).toHaveAttribute('aria-current', 'true')
    await home.click()
    await expect(home).toHaveAttribute('data-folder-key', firstHome)
    await openFromTree(page, 'note.md')

    await page.locator('.folder-name').filter({ hasText: /^next$/ }).click({ button: 'right' })
    await expect(home).toHaveAttribute('data-folder-key', secondHome)
    await expect(home).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('.project-tree .side-bar-file')).toHaveText(['next.md'])
    await expect(page.locator('.folder-rail__list button')).toHaveCount(3)
    await expect(page.getByRole('button', { name: 'alpha', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'alpha', exact: true }).click()
    await expect(page.locator('.tabs-container > li.active')).toContainText('note.md')
    await app.close()

    const restored = await launchElectron([], { userDataDir })
    running = restored.app
    const restoredHome = restored.page.getByRole('button', { name: 'Home', exact: true })
    await expect(restoredHome).toHaveAttribute('data-folder-key', secondHome)
    const otherFolder = restored.page.getByRole('button', { name: 'beta', exact: true })
    await otherFolder.click()
    await chooseSidebarMenuItem(restored.app, 'Previous Home')
    await restoredHome.click({ button: 'right' })
    await expect.poll(() => location(restored.page)).toBe(firstHome)
    await expect(otherFolder).toHaveAttribute('aria-current', 'true')
    await expect(restored.page.locator('.project-tree .side-bar-file')).toHaveText(['b.md'])
    await expect(restored.page.locator('.folder-rail__list button')).toHaveCount(3)
    await restoredHome.click()
    await expect(restoredHome).toHaveAttribute('data-folder-key', firstHome)
    await expect(restored.page.locator('.project-tree .side-bar-file')).toHaveText(['note.md'])
  } finally {
    await running.close().catch(() => {})
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('a folder icon receives an edited tab in its last focused pane and restores it after restart', async() => {
  const { fixture, alpha, beta } = makeFolders()
  const userDataDir = path.join(fixture, 'profile')
  const source = path.join(alpha, 'a.md')
  const first = await launchElectron([alpha], {
    userDataDir,
    suppressErrorDialog: true,
    windowLayout: { showSideBar: true, showTabBar: true },
    preferences: PREFERENCES
  })
  const { app, page } = first
  let running = app
  const tabs = (page: Page) => page.locator('.tabs-container > li')
  const focused = (page: Page) => page.locator('.document-pane.is-focused')
  const activeFolder = (page: Page) => page.locator('.folder-rail__item[aria-current="true"]')
  const betaIcon = page.getByRole('button', { name: 'beta', exact: true })
  try {
    await openFromTree(page, 'a.md')
    await addFolder(app, page, beta)
    await openFromTree(page, 'b.md')
    await page.getByRole('button', { name: 'Split into Halves' }).click()
    await dragTab(page, page.locator('.document-pane[data-pane="0"] .tabs-container > li').filter({ hasText: 'b.md' }),
      page.locator('.document-pane[data-pane="1"] .editor-tabs'))
    await expect(focused(page)).toHaveAttribute('data-pane', '1')

    await page.getByRole('button', { name: 'alpha', exact: true }).click()
    const document = page.getByRole('textbox', { name: 'Document', exact: true })
    await document.click()
    await page.keyboard.press('End')
    await page.keyboard.type(' edited across folders')
    const editedTab = focused(page).getByRole('listitem', { name: 'a.md', exact: true })
    await expect(editedTab).toHaveClass(/unsaved/)
    await dragTab(page, editedTab, betaIcon, true)

    await expect(activeFolder(page)).toHaveAccessibleName('beta')
    await expect(focused(page)).toHaveAttribute('data-pane', '1')
    await expect(focused(page).locator('.tabs-container > li.active')).toContainText('a.md')
    await expect(document).toContainText('edited across folders')
    await expect(page.locator('.project-tree .side-bar-file')).toHaveText(['b.md'])
    await sendIpcToRenderer(app, 'mt::editor-ask-file-save')
    await expect.poll(() => fs.readFileSync(source, 'utf8')).toContain('edited across folders')
    expect(fs.existsSync(path.join(beta, 'a.md'))).toBe(false)
    await expect.poll(() => {
      const checkpoint = JSON.parse(fs.readFileSync(path.join(userDataDir, 'state', 'application-state.json'), 'utf8'))
      const snapshot = checkpoint.session.windows[0]
      return snapshot?.projectView.documentRoots?.some((entry: { explicit?: boolean }) => entry.explicit) &&
        snapshot.layout.panes.focused === 1
    }).toBe(true)
    await expectNoRendererErrors(app)
    await app.close()

    const restored = await launchElectron([], { userDataDir, suppressErrorDialog: true })
    running = restored.app
    await expect(activeFolder(restored.page)).toHaveAccessibleName('beta')
    await expect(focused(restored.page)).toHaveAttribute('data-pane', '1')
    await expect(focused(restored.page).locator('.tabs-container > li.active')).toContainText('a.md')
    await restored.page.getByRole('button', { name: 'alpha', exact: true }).click()
    await expect(tabs(restored.page).filter({ hasText: 'a.md' })).toHaveCount(0)
    await expect(restored.page.locator('.project-tree .side-bar-file')).toHaveText(['a.md'])
    await expectNoRendererErrors(restored.app)
  } finally {
    await running.close().catch(() => {})
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('a draft moves from the single tab bar after leaving invalid drop targets', async() => {
  const { fixture, alpha, beta } = makeFolders()
  const missing = path.join(fixture, 'missing')
  fs.mkdirSync(missing)
  const { app, page } = await launchElectron([alpha], {
    suppressErrorDialog: true,
    windowLayout: { showSideBar: true, showTabBar: true },
    preferences: PREFERENCES
  })
  const alphaIcon = page.getByRole('button', { name: 'alpha', exact: true })
  const betaIcon = page.getByRole('button', { name: 'beta', exact: true })
  const tabs = page.locator('.tabs-container > li')
  try {
    await addFolder(app, page, beta)
    await expect(betaIcon).toHaveAttribute('aria-current', 'true')
    await addFolder(app, page, missing)
    const missingIcon = page.getByRole('button', { name: /^missing/ })
    await expect(missingIcon).toHaveAttribute('aria-current', 'true')
    const missingKey = await missingIcon.getAttribute('data-folder-key')
    await alphaIcon.click()
    fs.rmdirSync(missing)
    if (!missingKey) throw new Error('The unavailable folder must still have a rail icon')
    await page.evaluate((key) => window.electron.ipcRenderer.invoke('mt::project-retry-root', key), missingKey)
    await expect(missingIcon).toHaveClass(/is-unavailable/)
    await openFromTree(page, 'a.md')
    await page.locator('.editor-tabs .new-file').click()
    const document = page.getByRole('textbox', { name: 'Document', exact: true })
    await document.click()
    await page.keyboard.type('Unsaved draft text')
    const draft = page.getByRole('listitem', { name: /^Untitled-/ })
    await expect(draft).toHaveClass(/unsaved/)

    await dragTab(page, draft, alphaIcon)
    await dragTab(page, draft, missingIcon)
    await dragTab(page, draft, page.locator('.folder-rail .add-folder-button'))
    await expect(alphaIcon).toHaveAttribute('aria-current', 'true')
    await expect(tabs).toHaveCount(2)
    await expect(document).toContainText('Unsaved draft text')

    await dragTab(page, draft, betaIcon, true)
    await expect(betaIcon).toHaveAttribute('aria-current', 'true')
    await expect(tabs).toHaveCount(1)
    await expect(tabs.locator('.unsaved-dot')).toBeVisible()
    await expect(document).toContainText('Unsaved draft text')
    await alphaIcon.click()
    await expect(tabs).toHaveCount(1)
    await expect(tabs).toContainText('a.md')
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('dragging panes grows the receiving layout and restores a displaced pane after restart', async() => {
  const { fixture, alpha, beta } = makeFolders()
  const userDataDir = path.join(fixture, 'profile')
  for (const name of ['second', 'third', 'fourth']) {
    fs.writeFileSync(path.join(alpha, name + '.md'), '# ' + name + '\n')
  }
  for (const name of ['spare', 'last']) {
    fs.writeFileSync(path.join(beta, name + '.md'), '# ' + name + '\n')
  }
  const first = await launchElectron([alpha], {
    userDataDir,
    suppressErrorDialog: true,
    windowLayout: { showSideBar: true, showTabBar: true },
    preferences: PREFERENCES
  })
  const { app, page } = first
  let running = app
  const folder = (view: Page, name: string) => view.getByRole('button', { name, exact: true })
  const bar = (view: Page, pane: number) => view.locator('.document-pane[data-pane="' + pane + '"] .editor-tabs')
  const paneGrip = (view: Page) => view.getByRole('button', { name: 'Drag pane' })
  const opened = (view: Page, pane: number) => bar(view, pane).locator('.tabs-container > li.active')
  const openFile = (view: Page, name: string) =>
    view.locator('.project-tree .side-bar-file').getByText(name, { exact: true }).dblclick()
  try {
    await openFromTree(page, 'a.md')
    await openFromTree(page, 'second.md')
    await addFolder(app, page, beta)
    await openFromTree(page, 'b.md')
    await folder(page, 'alpha').click()
    await paneGrip(page).dragTo(folder(page, 'beta'))

    await expect(page.locator('.document-pane')).toHaveCount(2)
    await expect(opened(page, 0)).toHaveAttribute('aria-label', 'b.md')
    await expect(opened(page, 1)).toHaveAttribute('aria-label', 'second.md')
    await expect(bar(page, 1).getByRole('listitem', { name: 'a.md', exact: true })).toBeVisible()

    await folder(page, 'alpha').click()
    await openFromTree(page, 'third.md')
    await paneGrip(page).dragTo(folder(page, 'beta'))
    await expect(page.locator('.document-pane')).toHaveCount(4)
    await expect(opened(page, 2)).toHaveAttribute('aria-label', 'third.md')
    await expect(opened(page, 3)).toHaveCount(0)

    await openFile(page, 'spare.md')
    await expect(opened(page, 3)).toHaveAttribute('aria-label', 'spare.md')
    await openFile(page, 'last.md')
    await expect(opened(page, 3)).toHaveAttribute('aria-label', 'last.md')

    await folder(page, 'alpha').click()
    await openFromTree(page, 'fourth.md')
    await paneGrip(page).dragTo(folder(page, 'beta'))
    for (const [pane, file] of ['fourth.md', 'b.md', 'second.md', 'third.md'].entries()) {
      await expect(opened(page, pane)).toHaveAttribute('aria-label', file)
    }
    await expect(page.getByRole('listitem', { name: 'last.md', exact: true })).toHaveCount(0)
    await expect.poll(() => {
      const checkpoint = JSON.parse(fs.readFileSync(path.join(userDataDir, 'state', 'application-state.json'), 'utf8'))
      return Object.values(checkpoint.session.windows[0]?.layout.panes.hiddenPanes ?? {}).some(
        (panes) => Array.isArray(panes) && panes.some((pane: { tabIds: string[] }) => pane.tabIds.length === 2)
      )
    }).toBe(true)
    await expectNoRendererErrors(app)
    await app.close()

    const restored = await launchElectron([], { userDataDir, suppressErrorDialog: true })
    running = restored.app
    await expect(opened(restored.page, 0)).toHaveAttribute('aria-label', 'fourth.md')
    await bar(restored.page, 0).getByRole('button', { name: 'Drag pane' })
      .dragTo(folder(restored.page, 'alpha'))
    await expect(folder(restored.page, 'alpha')).toHaveAttribute('aria-current', 'true')
    await folder(restored.page, 'beta').click()

    for (const [pane, file] of ['b.md', 'second.md', 'third.md', 'last.md'].entries()) {
      await expect(opened(restored.page, pane)).toHaveAttribute('aria-label', file)
    }
    await expect(bar(restored.page, 3).getByRole('listitem', { name: 'spare.md' })).toBeVisible()
    await expectNoRendererErrors(restored.app)
  } finally {
    await running.close().catch(() => {})
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('Show Hidden Files updates the tree and remembers its state after restart', async() => {
  const { fixture, alpha, beta } = makeFolders()
  const userDataDir = path.join(fixture, 'profile')
  const nested = path.join(alpha, 'notes')
  fs.mkdirSync(nested)
  fs.mkdirSync(path.join(alpha, '.private'))
  for (const folder of [alpha, beta, nested]) {
    fs.writeFileSync(path.join(folder, '.hidden.md'), '# Hidden')
  }
  const { app, page } = await launchElectron([alpha], {
    userDataDir,
    windowLayout: { showSideBar: true },
    preferences: PREFERENCES
  })
  let running = app
  const hiddenFiles = (page: Page) => page.locator('.side-bar-file[title$=".hidden.md"]')
  try {
    await addFolder(app, page, beta)
    const alphaIcon = page.getByRole('button', { name: 'alpha', exact: true })
    const betaIcon = page.getByRole('button', { name: 'beta', exact: true })
    await alphaIcon.click()
    await page.locator('.folder-name').filter({ hasText: /^notes$/ }).click()
    await expect(hiddenFiles(page)).toHaveCount(2)
    const hiddenFolder = page.locator('.folder-name').filter({ hasText: /^\.private$/ })
    await expect(hiddenFolder).toBeVisible()

    await chooseSidebarMenuItem(app, 'Show Hidden Files', true)
    await alphaIcon.click({ button: 'right' })
    await expect(hiddenFiles(page)).toHaveCount(0)
    await expect(hiddenFolder).toHaveCount(0)
    await expect(page.locator('.side-bar-file[title$="a.md"]')).toBeVisible()

    await betaIcon.click()
    await expect(page.locator('.side-bar-file[title$="b.md"]')).toBeVisible()
    await expect(hiddenFiles(page)).toHaveCount(0)
    await app.close()

    const restored = await launchElectron([], { userDataDir })
    running = restored.app
    await expect(restored.page.locator('.project-tree .side-bar-file').first()).toBeVisible()
    await expect(hiddenFiles(restored.page)).toHaveCount(0)
    await chooseSidebarMenuItem(restored.app, 'Show Hidden Files', false)
    await restored.page.getByRole('button', { name: 'Home', exact: true }).click({ button: 'right' })
    await expect(hiddenFiles(restored.page).first()).toBeVisible()
  } finally {
    await running.close().catch(() => {})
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
