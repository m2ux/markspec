import { expect, test } from '@playwright/test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { launchElectron, waitForEditor } from './helpers'

const filler = Array.from({ length: 60 }, (_, i) => `Paragraph ${i + 1}.`).join('\n\n')

test('reading mode navigates back and forward through followed links', async() => {
  const directory = mkdtempSync(path.join(tmpdir(), 'marktext-navigation-'))
  const first = path.join(directory, 'first.md')
  writeFileSync(first, `# First\n\n[jump down](#details) and [open second](./second.md)\n\n${filler}\n\n## Details\n\nEnd of first.\n`)
  writeFileSync(path.join(directory, 'second.md'), '# Second\n\nThe second document.\n')
  const { app, page } = await launchElectron(['--read-only', first], { windowLayout: { showTabBar: true } })
  const scrollTop = (): Promise<number> =>
    page.evaluate(() => (document.querySelector('.editor-component') as HTMLElement).scrollTop)
  // Link jumps animate; read the offset once two samples agree.
  const settledScrollTop = async(): Promise<number> => {
    let previous = -1
    let current = await scrollTop()
    while (current !== previous) {
      previous = current
      await page.waitForTimeout(100)
      current = await scrollTop()
    }
    return current
  }
  const back = page.getByRole('button', { name: /^Back/ })
  const forward = page.getByRole('button', { name: /^Forward/ })
  const activeTab = page.locator('.tabs-container > li.active')
  try {
    await waitForEditor(page)
    await expect(back).toBeDisabled()
    await expect(forward).toBeDisabled()

    await page.getByText('jump down').click()
    await expect.poll(scrollTop).toBeGreaterThan(200)
    const detailsScroll = await settledScrollTop()

    await back.click()
    await expect.poll(scrollTop).toBe(0)
    await forward.click()
    await expect.poll(scrollTop).toBe(detailsScroll)

    await back.click()
    await expect.poll(scrollTop).toBe(0)
    await page.getByText('open second').click()
    await expect(activeTab).toContainText('second.md')
    await expect(page.locator('.mu-read-only')).toContainText('The second document.')

    await page.keyboard.press('Alt+ArrowLeft')
    await expect(activeTab).toContainText('first.md')
    await expect.poll(scrollTop).toBe(0)

    await page.keyboard.press('Alt+ArrowRight')
    await expect(activeTab).toContainText('second.md')

    // Playwright cannot press the side buttons; this is the event the "back" button produces.
    await page.locator('.editor-component').dispatchEvent('mouseup', { button: 3 })
    await expect(activeTab).toContainText('first.md')
    await expect(forward).toBeEnabled()
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    rmSync(directory, { recursive: true, force: true })
  }
})
