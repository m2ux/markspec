import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launchElectron, waitForEditor, waitForMenuReady } from './helpers'

const writeDocs = (): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markspec-panes-'))
  const files: Record<string, string> = {
    'index.md': '# Index\n\n[Bee](b.md) [Cee](c.md) [Dee](d.md) [Eee](e.md)\n',
    'b.md': '# B doc\n\n[On to Cee](c.md)\n',
    'c.md': '# C doc\n\n[On to Dee](d.md)\n',
    'd.md': '# D doc\n\nSome text.\n\n[On to Eee](e.md)\n',
    'e.md': '# E doc\n'
  }
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content)
  return dir
}

// The name of the document a pane shows, from the active tab of its own tab bar.
const ACTIVE_TAB = '.tabs-container > li.active > span:not(.unsaved-dot)'
const pane = (page: Page, index: number) => page.locator(`.document-pane[data-pane="${index}"]`)
const paneTitles = (page: Page) =>
  page.locator('.document-pane').evaluateAll((panes, selector) =>
    panes
      .map((el) => [Number(el.getAttribute('data-pane')), el.querySelector(selector)?.textContent?.trim() ?? ''] as const)
      .sort((a, b) => a[0] - b[0])
      .map(([, title]) => title), ACTIVE_TAB)
const followLink = async(page: Page, name: string): Promise<void> => {
  await pane(page, 0).locator('.mu-editor').getByRole('link', { name, exact: true }).click()
}

test('split panes open each followed link in the next pane', async() => {
  const dir = writeDocs()
  const { app, page } = await launchElectron([path.join(dir, 'index.md')], {
    preferences: { language: 'en', defaultOpenMode: 'read' }
  })
  const halves = page.getByRole('button', { name: 'Split into Halves' })
  const quarters = page.getByRole('button', { name: 'Split into Quarters' })
  try {
    await waitForEditor(page)
    await waitForMenuReady(app)

    await halves.click()
    await expect(halves).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.document-pane')).toHaveCount(2)
    await expect(pane(page, 1).locator(ACTIVE_TAB)).toHaveCount(0)
    await expect(pane(page, 1)).toHaveText('')

    // Halves: every link from the left opens in the right half; the index stays editable.
    await followLink(page, 'Bee')
    await expect(pane(page, 1).locator('h1')).toContainText('B doc')
    await followLink(page, 'Cee')
    await expect(pane(page, 1).locator('h1')).toContainText('C doc')
    await expect(page.locator('.document-pane.is-focused')).toHaveAttribute('data-pane', '0')
    expect(await paneTitles(page)).toEqual(['index.md', 'c.md'])

    // The two panes sit side by side, each half the width.
    const left = (await pane(page, 0).boundingBox())!
    const right = (await pane(page, 1).boundingBox())!
    expect(right.x).toBeGreaterThanOrEqual(left.x + left.width - 1)
    expect(Math.abs(left.width - right.width)).toBeLessThanOrEqual(2)

    // Quarters: a link opens in the pane after the one it is in, so a chain of links walks
    // through the panes in order and wraps from the last to the first.
    await quarters.click()
    await expect(page.locator('.document-pane')).toHaveCount(4)
    await followLink(page, 'Bee')
    await expect(pane(page, 1).locator(ACTIVE_TAB)).toHaveText('b.md')
    await pane(page, 1).getByRole('link', { name: 'On to Cee' }).click()
    await expect(pane(page, 2).locator(ACTIVE_TAB)).toHaveText('c.md')
    await pane(page, 2).getByRole('link', { name: 'On to Dee' }).click()
    await expect(pane(page, 3).locator('h1')).toContainText('D doc')
    expect(await paneTitles(page)).toEqual(['index.md', 'b.md', 'c.md', 'd.md'])

    // Every link from the first pane keeps opening in the second.
    await followLink(page, 'Dee')
    await expect(pane(page, 1).locator(ACTIVE_TAB)).toHaveText('d.md')

    // From the last pane the link wraps to the first, which holds the editable document.
    await pane(page, 3).getByRole('link', { name: 'On to Eee' }).click()
    await expect(pane(page, 0).locator(ACTIVE_TAB)).toHaveText('e.md')
    await expect(page.locator('.document-pane.is-focused')).toHaveAttribute('data-pane', '0')
    await expect(pane(page, 0).locator('.mu-editor h1')).toContainText('E doc')

    // Clicking a preview's text makes that document editable in that pane, even when another
    // pane shows the same document.
    await pane(page, 3).getByText('Some text.').click()
    await expect(page.locator('.document-pane.is-focused')).toHaveAttribute('data-pane', '3')
    await expect(pane(page, 3).locator('.mu-editor h1')).toContainText('D doc')
    // A document's tab sits in one bar, the pane last focused on it; the other pane still shows it.
    expect(await paneTitles(page)).toEqual(['e.md', '', 'c.md', 'd.md'])
    await expect(pane(page, 1).locator('h1')).toContainText('D doc')

    const userData = await app.evaluate(({ app }) => app.getPath('userData'))
    await expect.poll(() => JSON.parse(fs.readFileSync(path.join(userData, 'state', 'application-state.json'), 'utf8'))
      .session.windows[0].layout.panes.arrangement).toBe('quarters')

    // Choosing quarters again returns to one pane with the focused document.
    await quarters.click()
    await expect(page.locator('.document-pane')).toHaveCount(1)
    await expect(page.locator('.mu-editor h1')).toContainText('D doc')
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a document opened while a pane is empty fills that pane', async() => {
  const dir = writeDocs()
  const { app, page } = await launchElectron([path.join(dir, 'index.md')], { preferences: { language: 'en' } })
  const openFile = (name: string) =>
    app.evaluate(({ BrowserWindow, ipcMain }, pathname) => {
      ipcMain.emit('app-open-file-by-id', BrowserWindow.getAllWindows()[0].id, pathname, {})
    }, path.join(dir, name))
  try {
    await waitForEditor(page)
    await waitForMenuReady(app)
    await page.getByRole('button', { name: 'Split into Halves' }).click()

    await openFile('b.md')
    await expect(pane(page, 1).locator(ACTIVE_TAB)).toHaveText('b.md')
    await expect(page.locator('.document-pane.is-focused')).toHaveAttribute('data-pane', '1')
    await expect(pane(page, 1).locator('.mu-editor h1')).toContainText('B doc')
    expect(await paneTitles(page)).toEqual(['index.md', 'b.md'])

    // Both panes in use: the next document replaces the focused one.
    await openFile('c.md')
    await expect(pane(page, 1).locator(ACTIVE_TAB)).toHaveText('c.md')
    expect(await paneTitles(page)).toEqual(['index.md', 'c.md'])
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a file opened from the file pane fills the empty pane instead of replacing the preview', async() => {
  const dir = writeDocs()
  const { app, page } = await launchElectron([dir], {
    windowLayout: { showSideBar: true, showTabBar: true },
    preferences: { language: 'en', openFilesInPreviewMode: true, autoRevealInSidebar: false }
  })
  const fromTree = (name: string) => page.locator('.project-tree .side-bar-file').filter({ hasText: name })
  try {
    await fromTree('index.md').click()
    await expect(page.locator('.tabs-container > li')).toHaveText(['index.md'])
    await page.getByRole('button', { name: 'Split into Halves' }).click()

    await fromTree('b.md').click()
    await expect(pane(page, 1).locator(ACTIVE_TAB)).toHaveText('b.md')
    await expect(page.locator('.document-pane.is-focused')).toHaveAttribute('data-pane', '1')
    expect(await paneTitles(page)).toEqual(['index.md', 'b.md'])

    // With both panes in use, the next file replaces the preview in the focused pane as usual.
    await fromTree('c.md').click()
    await expect(pane(page, 1).locator(ACTIVE_TAB)).toHaveText('c.md')
    await expect(page.locator('.tabs-container > li:visible')).toHaveCount(2)
    expect(await paneTitles(page)).toEqual(['index.md', 'c.md'])

    // A file already open in a tab also fills an empty pane rather than replacing a document.
    await fromTree('d.md').dblclick()
    await page.locator('.tabs-container > li:visible').filter({ hasText: 'index.md' }).click()
    await page.getByRole('button', { name: 'Split into Halves' }).click()
    await page.getByRole('button', { name: 'Split into Halves' }).click()
    expect(await paneTitles(page)).toEqual(['index.md', ''])
    await fromTree('d.md').click()
    await expect(pane(page, 1).locator(ACTIVE_TAB)).toHaveText('d.md')
    expect(await paneTitles(page)).toEqual(['index.md', 'd.md'])
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('each pane has its own tab bar', async() => {
  const dir = writeDocs()
  const { app, page } = await launchElectron([path.join(dir, 'index.md'), path.join(dir, 'b.md')], {
    preferences: { language: 'en', defaultOpenMode: 'read' }
  })
  const bar = (index: number) => pane(page, index).locator('.tabs-container > li')
  try {
    await waitForEditor(page)
    await page.locator('.tabs-container > li').filter({ hasText: 'index.md' }).click()
    await page.getByRole('button', { name: 'Split into Halves' }).click()
    await expect(page.locator('.editor-tabs:visible')).toHaveCount(2)
    await expect(bar(0)).toHaveText(['index.md', 'b.md'])
    await expect(bar(1)).toHaveCount(0)

    // A followed link moves its document to the other pane's bar.
    await pane(page, 0).locator('.mu-editor').getByRole('link', { name: 'Cee', exact: true }).click()
    await expect(bar(1)).toHaveText(['c.md'])

    // Selecting a tab in the right bar shows it there and makes that pane editable.
    await pane(page, 0).locator('.mu-editor').getByRole('link', { name: 'Dee', exact: true }).click()
    await expect(bar(1)).toHaveText(['c.md', 'd.md'])
    await bar(1).filter({ hasText: 'c.md' }).click()
    await expect(page.locator('.document-pane.is-focused')).toHaveAttribute('data-pane', '1')
    await expect(pane(page, 1).locator('.mu-editor h1')).toContainText('C doc')
    await expect(bar(0)).toHaveText(['index.md', 'b.md'])

    // Closing the right pane's shown tab shows its next tab, leaving the left pane alone.
    await bar(1).filter({ hasText: 'c.md' }).locator('.close-icon').click()
    await expect(bar(1)).toHaveText(['d.md'])
    await expect(pane(page, 1).locator(ACTIVE_TAB)).toHaveText('d.md')
    expect(await paneTitles(page)).toEqual(['index.md', 'd.md'])
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('Source and Preview and the pane layouts replace each other', async() => {
  const dir = writeDocs()
  const { app, page } = await launchElectron([path.join(dir, 'index.md')], { preferences: { language: 'en' } })
  const halves = page.getByRole('button', { name: 'Split into Halves' })
  const split = page.getByRole('button', { name: 'Source and Preview' })
  try {
    await waitForEditor(page)
    await split.click()
    await expect(page.locator('.split-preview')).toBeVisible()

    await halves.click()
    await expect(page.locator('.split-preview')).toHaveCount(0)
    await expect(page.locator('.source-code')).toHaveCount(0)
    await expect(page.locator('.document-pane')).toHaveCount(2)

    await split.click()
    await expect(page.locator('.split-preview')).toBeVisible()
    await expect(page.locator('.document-pane')).toHaveCount(1)
    await expect(halves).toHaveAttribute('aria-pressed', 'false')
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
