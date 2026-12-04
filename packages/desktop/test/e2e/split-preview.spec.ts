import path from 'node:path'
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { launchWithMarkdown } from './helpers'

test('split view shows the source beside a live, read-only preview', async() => {
  const { app, page } = await launchWithMarkdown('# Split title\n\nFirst paragraph.\n', {
    preferences: { language: 'en' }
  })
  const split = page.getByRole('button', { name: 'Source and Preview' })
  const source = page.getByRole('button', { name: /^Source Code Mode/ })
  const wysiwyg = page.getByRole('button', { name: 'WYSIWYG Editing' })
  const code = page.locator('.source-code .CodeMirror')
  const preview = page.locator('.split-preview')
  try {
    await split.click()
    await expect(code).toBeVisible()
    await expect(preview).toBeVisible()
    await expect(split).toHaveAttribute('aria-pressed', 'true')
    await expect(source).toHaveAttribute('aria-pressed', 'false')
    await expect(preview.locator('h1')).toContainText('Split title')

    // Side by side, sharing the document width.
    const codeBox = await page.locator('.source-code').boundingBox()
    const previewBox = await preview.boundingBox()
    expect(previewBox!.x).toBeGreaterThanOrEqual(codeBox!.x + codeBox!.width - 1)
    expect(Math.abs(previewBox!.width - codeBox!.width)).toBeLessThanOrEqual(2)

    // Edits in the source reach the preview, which cannot be edited itself.
    await code.click()
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+End' : 'Control+End')
    await page.keyboard.type('\n## Added live')
    await expect(preview.locator('h2')).toContainText('Added live')
    await expect(preview.locator('[contenteditable="true"]')).toHaveCount(0)

    // The mode is saved with the window like source mode.
    const userData = await app.evaluate(({ app }) => app.getPath('userData'))
    await expect.poll(() => JSON.parse(readFileSync(path.join(userData, 'state', 'application-state.json'), 'utf8'))
      .session.windows[0].layout.modes.splitPreview).toBe(true)

    await split.click()
    await expect(preview).toHaveCount(0)
    await expect(wysiwyg).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.mu-editor h2')).toContainText('Added live')

    // Selecting Source closes the preview and keeps the source editor.
    await split.click()
    await expect(preview).toBeVisible()
    await source.click()
    await expect(preview).toHaveCount(0)
    await expect(code).toBeVisible()
    await expect(source).toHaveAttribute('aria-pressed', 'true')

    await split.click()
    await expect(preview).toBeVisible()
    await split.click()
    await expect(preview).toHaveCount(0)
    await expect(source).toHaveAttribute('aria-pressed', 'true')
    await expect(code).toBeVisible()
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
