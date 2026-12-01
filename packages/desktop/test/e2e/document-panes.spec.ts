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

const pane = (page: Page, index: number) => page.locator(`.document-pane[data-pane="${index}"]`)
const paneTitles = (page: Page) =>
  page.locator('.document-pane').evaluateAll((panes) =>
    panes
      .map((el) => [Number(el.getAttribute('data-pane')), el.querySelector('.pane-title')?.textContent?.trim() ?? ''] as const)
      .sort((a, b) => a[0] - b[0])
      .map(([, title]) => title)
  )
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
    await expect(pane(page, 1)).toContainText('Links open here')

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
    await expect(pane(page, 1).locator('.pane-title')).toHaveText('b.md')
    await pane(page, 1).getByRole('link', { name: 'On to Cee' }).click()
    await expect(pane(page, 2).locator('.pane-title')).toHaveText('c.md')
    await pane(page, 2).getByRole('link', { name: 'On to Dee' }).click()
    await expect(pane(page, 3).locator('h1')).toContainText('D doc')
    expect(await paneTitles(page)).toEqual(['index.md', 'b.md', 'c.md', 'd.md'])

    // Every link from the first pane keeps opening in the second.
    await followLink(page, 'Dee')
    await expect(pane(page, 1).locator('.pane-title')).toHaveText('d.md')

    // From the last pane the link wraps to the first, which holds the editable document.
    await pane(page, 3).getByRole('link', { name: 'On to Eee' }).click()
    await expect(pane(page, 0).locator('.pane-title')).toHaveText('e.md')
    await expect(page.locator('.document-pane.is-focused')).toHaveAttribute('data-pane', '0')
    await expect(pane(page, 0).locator('.mu-editor h1')).toContainText('E doc')

    // Clicking a preview's text makes that document editable in that pane, even when another
    // pane shows the same document.
    await pane(page, 3).getByText('Some text.').click()
    await expect(page.locator('.document-pane.is-focused')).toHaveAttribute('data-pane', '3')
    await expect(pane(page, 3).locator('.mu-editor h1')).toContainText('D doc')
    expect(await paneTitles(page)).toEqual(['e.md', 'd.md', 'c.md', 'd.md'])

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
