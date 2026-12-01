import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { launchElectron } from './helpers'

test('document statistics estimate the tokens of every Markdown file in the active folder', async() => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-folder-tokens-'))
  const folder = path.join(fixture, 'notes')
  fs.mkdirSync(path.join(folder, 'nested'), { recursive: true })
  // 40 Latin characters ≈ 10 tokens, two Chinese characters = 2, 8 characters = 2; the JSON file is ignored.
  fs.writeFileSync(path.join(folder, 'a.md'), 'x'.repeat(40))
  fs.writeFileSync(path.join(folder, 'b.md'), '你好')
  fs.writeFileSync(path.join(folder, 'nested', 'c.md'), 'y'.repeat(8))
  fs.writeFileSync(path.join(folder, 'ignored.json'), `"${'z'.repeat(400)}"`)
  const { app, page } = await launchElectron([folder, path.join(folder, 'a.md')], {
    windowLayout: { showSideBar: true },
    preferences: { language: 'en' }
  })
  try {
    await expect(page.locator('.folder-rail__item')).toHaveCount(1)
    const panel = page.locator('.document-statistics-popover')
    const rows = panel.locator('.document-statistics__folder-row')
    const openStatistics = async(): Promise<void> => {
      await page.mouse.move(700, 500)
      await expect(panel).toBeHidden({ timeout: 3000 }).catch(() => {})
      await page.locator('.document-statistics-trigger').hover()
      await expect(panel).toBeVisible()
    }

    // The current document sits at the top level, so only the folder itself is listed.
    await openStatistics()
    await expect(rows).toHaveCount(1)
    await expect(rows.nth(0).locator('.document-statistics__label')).toHaveText('notes')
    await expect(rows.nth(0).locator('.document-statistics__value')).toHaveText('14')
    await expect(rows.nth(0).locator('.document-statistics__folder-files')).toHaveText('Markdown files: 3')
    await expect(panel.getByRole('switch')).toHaveCount(0)

    // Selecting a subfolder in the file pane lists it under its parent with its own totals.
    await page.locator('.side-bar-folder').filter({ hasText: 'nested' }).click()
    await openStatistics()
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(1).locator('.document-statistics__label')).toHaveText('nested')
    await expect(rows.nth(1).locator('.document-statistics__value')).toHaveText('2')
    await expect(rows.nth(1).locator('.document-statistics__folder-files')).toHaveText('Markdown files: 1')
    await expect(rows.nth(0).locator('.document-statistics__value')).toHaveText('14')
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})
