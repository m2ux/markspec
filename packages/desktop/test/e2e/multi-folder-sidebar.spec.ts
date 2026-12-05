import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { _electron, type ElectronApplication, type Page } from 'playwright'
import type { ApplicationState } from '../../src/shared/types/applicationState'
import {
  expectNoRendererErrors,
  getElectronPath,
  launchElectron,
  sendIpcToRenderer
} from './helpers'

test('multi-folder sidebar completes add, search, remove and restore (#2222)', async() => {
  test.setTimeout(90000)
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-multi-folder-'))
  const directories = ['work/notes', 'personal/notes', 'third'].map((name) =>
    path.join(fixture, name)
  )
  for (const directory of directories) {
    fs.mkdirSync(path.join(directory, 'nested'), { recursive: true })
    fs.writeFileSync(path.join(directory, 'common.md'), '# Notes\n\nneedle2222\n')
    fs.writeFileSync(path.join(directory, 'nested', 'deep.md'), '# Deep\n')
  }
  let app: ElectronApplication | undefined
  let page: Page
  try {
    const launched = await launchElectron([directories[0]], { windowLayout: { showSideBar: true },
      suppressErrorDialog: true,
      preferences: {
        language: 'en',
        startUpAction: 'restoreAll',
        autoRevealInSidebar: false,
        openFolderInNewWindow: true
      }
    })
    app = launched.app
    page = launched.page
    const roots = () => page.locator('.folder-rail__item')
    const activeRoot = () => page.locator('.folder-rail__item[aria-current="true"]')
    await expect(roots()).toHaveCount(1)
    await expect(page.locator('.root-status')).toHaveCount(0)

    const nested = page.locator('.project-tree .folder-name').filter({ hasText: 'nested' })
    const treeFile = (name: string) =>
      page.locator('.project-tree .side-bar-file').filter({ hasText: name })
    await nested.click()
    await expect(treeFile('deep.md')).toBeVisible()
    await nested.click()
    await expect(treeFile('deep.md')).toBeHidden()
    fs.renameSync(path.join(directories[0], 'nested', 'deep.md'), path.join(directories[0], 'nested', 'renamed.md'))
    await nested.click()
    await expect(treeFile('renamed.md')).toBeVisible()
    await expect(treeFile('deep.md')).toHaveCount(0)

    const choose = async(directory: string) => {
      await app!.evaluate(({ dialog }, selected) => {
        dialog.showOpenDialog = async() => ({ canceled: false, filePaths: [selected] })
      }, directory)
    }
    await choose(directories[1])
    const plus = page.locator('.add-folder-button')
    await plus.click()
    await expect(roots()).toHaveCount(2)
    await expect(page.locator('.root-status')).toHaveCount(0)
    await expectNoRendererErrors(app)
    fs.writeFileSync(path.join(directories[0], 'while-inactive.md'), '# Added while inactive')
    await roots().nth(0).click()
    await expect(treeFile('while-inactive.md')).toBeVisible()
    await expect(treeFile('renamed.md')).toBeVisible()
    await roots().nth(1).click()
    expect(app.windows().filter((window) => window.url() === page.url())).toHaveLength(1)
    await expect(roots().nth(0)).toHaveAttribute('aria-label', 'notes — ' + path.dirname(directories[0]))
    await expect(roots().nth(1)).toHaveAttribute('aria-label', 'notes — ' + path.dirname(directories[1]))
    await expect(activeRoot()).toHaveAttribute('data-folder-key', fs.realpathSync(directories[1]))
    const railBox = await page.locator('.folder-rail').boundingBox()
    const plusBox = await plus.boundingBox()
    expect(plusBox!.y).toBeGreaterThan(railBox!.y + railBox!.height - 90)
    expect(plusBox!.x).toBeLessThan(railBox!.x + railBox!.width)

    await plus.click()
    await expect(roots()).toHaveCount(2)
    await choose(directories[2])
    await sendIpcToRenderer(app, 'mt::show-command-palette')
    const commandInput = page.locator('input.search:visible').first()
    await commandInput.pressSequentially('Add Folder')
    const command = page.locator('.commands li').filter({ hasText: 'Add Folder' })
    await expect(command).toHaveCount(1)
    await command.click()
    await expect(roots()).toHaveCount(3)
    await expect(page.locator('.root-status')).toHaveCount(0)

    await sendIpcToRenderer(app, 'mt::execute-command-by-id', 'file.quick-open')
    const quickInput = page.locator('input.search:visible').first()
    await expect(quickInput).toHaveAttribute('placeholder', 'Search file to open')
    await expect(quickInput).toHaveValue('')
    await quickInput.pressSequentially('common')
    await expect(page.locator('.commands li.command-item:visible')).toHaveCount(3)
    await quickInput.press('Escape')

    await page.locator('.side-bar .search-button').click()
    const search = page.locator('.side-bar-search .search-input')
    await search.fill('needle2222')
    await search.press('Enter')
    await expect(page.locator('.search-result-item')).toHaveCount(3)
    await expect(page.locator('.source-path').first()).toContainText('common.md')
    await page.locator('.back-button').click()

    await expect(activeRoot()).toHaveText('T')
    await roots().nth(1).click()
    await expect(page.locator('.project-tree')).toHaveCount(1)
    const secondFile = page.locator('.project-tree .side-bar-file').filter({ hasText: 'common.md' })
    await secondFile.dblclick()
    await expect(page.locator('.tabs-container > li.active')).toHaveAttribute('title', path.join(directories[1], 'common.md'))
    await expect(page.locator('.mu-editor')).toBeVisible()
    await page.locator('.mu-editor').click()
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+End' : 'Control+End')
    await page.keyboard.type('unsaved2222')
    const canonicalB = fs.realpathSync(directories[1])
    await page.evaluate(
      (key) => window.electron.ipcRenderer.invoke('mt::project-remove-root', key),
      canonicalB
    )
    await expect(roots()).toHaveCount(2)
    // The removed folder's tabs join the folder that takes its place in the rail.
    await expect(activeRoot()).toHaveText('T')
    await expect(page.locator('.mu-editor')).toContainText('unsaved2222')
    expect(fs.readFileSync(path.join(directories[1], 'common.md'), 'utf8')).not.toContain(
      'unsaved2222'
    )
    expect(fs.existsSync(directories[1])).toBe(true)

    const userData = await app.evaluate(({ app: electronApp }) => electronApp.getPath('userData'))
    await expectNoRendererErrors(app)
    const destination = fs.realpathSync(directories[2])
    const checkpoint = path.join(userData, 'state', 'application-state.json')
    // The recovery body and the destination folder must both be on disk before the crash.
    await expect.poll(() => {
      if (!fs.existsSync(checkpoint)) return false
      const state: ApplicationState = JSON.parse(fs.readFileSync(checkpoint, 'utf8'))
      const [window] = state.session.windows
      if (!window?.activeDocumentId) return false
      const root = window.workspace?.roots.find(({ location }) => location.canonicalPath === destination)
      if (!root || window.projectView.activeRootId !== root.id) return false
      const documentId = window.activeDocumentId
      const assignment = window.projectView.documentRoots?.find((entry) => entry.documentId === documentId)
      if (assignment?.rootId !== root.id) return false
      const record = path.join(userData, 'recovery', window.id, `${documentId}.json`)
      return fs.existsSync(record) && fs.readFileSync(record, 'utf8').includes('unsaved2222')
    }).toBe(true)
    const closed = app.waitForEvent('close')
    app.process().kill('SIGKILL')
    await closed
    app = await _electron.launch({
      executablePath: getElectronPath(),
      args: [path.resolve(__dirname, '../..'), '--user-data-dir', userData],
      cwd: path.resolve(__dirname, '../..'),
      env: { ...process.env, MARKTEXT_ERROR_INTERACTION: '1' }
    })
    page = await app.firstWindow()
    await expect(roots()).toHaveCount(2)
    await expect(page.locator('.root-status')).toHaveCount(0)
    await expect(page.locator('.mu-editor')).toContainText('unsaved2222')
    await expect(roots().nth(1)).toHaveText('T')
    await expect(activeRoot()).toHaveText('T')
  } finally {
    if (app) {
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
      await app.close().catch(() => {})
    }
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})
