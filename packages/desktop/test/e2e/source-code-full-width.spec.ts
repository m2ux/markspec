import { expect, test } from '@playwright/test'
import { clickMenuById, launchWithMarkdown } from './helpers'

test('source code mode fills the page whatever the page width setting', async() => {
  const { app, page } = await launchWithMarkdown('# Title\n\nBody\n', { windowLayout: { showSideBar: false } })
  const widths = (): Promise<{ editor: number; pane: number }> =>
    page.evaluate(() => ({
      editor: (document.querySelector('.source-code .CodeMirror') as HTMLElement).getBoundingClientRect().width,
      pane: (document.querySelector('.source-code') as HTMLElement).clientWidth
    }))
  try {
    await clickMenuById(app, 'pageWidthNarrow')
    await page.getByRole('toolbar', { name: 'Navigation' }).getByRole('button', { name: 'Source Code Mode' }).click()
    await expect(page.locator('.source-code .CodeMirror')).toBeVisible()

    const { editor, pane } = await widths()
    expect(editor).toBe(pane - 100)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
