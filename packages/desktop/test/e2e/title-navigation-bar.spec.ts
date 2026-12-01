import { expect, test } from '@playwright/test'
import { launchWithMarkdown } from './helpers'

test('the title bar navigation bar toggles the sidebar, reading mode and source mode', async() => {
  const { app, page } = await launchWithMarkdown('# Title\n\nBody\n', { windowLayout: { showSideBar: true } })
  const bar = page.getByRole('toolbar', { name: 'Navigation' })
  const sidebarButton = bar.getByRole('button', { name: 'Toggle Sidebar' })
  const readingButton = bar.getByRole('button', { name: 'Reading Mode' })
  const sourceButton = bar.getByRole('button', { name: 'Source Code Mode' })
  const sideBar = page.locator('.side-bar')
  const sidebarMenuChecked = (): Promise<boolean | undefined> =>
    app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('sideBarMenuItem')?.checked)
  try {
    await expect(sideBar).toBeVisible()
    await expect(sidebarButton).toHaveAttribute('aria-pressed', 'true')

    await sidebarButton.click()
    await expect(sideBar).toBeHidden()
    await expect(sidebarButton).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(sidebarMenuChecked).toBe(false)

    await sidebarButton.click()
    await expect(sideBar).toBeVisible()
    await sideBar.getByRole('button', { name: 'Toggle Sidebar' }).click()
    await expect(sideBar).toBeHidden()

    await readingButton.click()
    await expect(page.locator('.mu-read-only')).toBeVisible()
    await expect(readingButton).toHaveAttribute('aria-pressed', 'true')
    await expect(bar.getByRole('button', { name: /^Back/ })).toBeVisible()

    // Source mode straight from reading mode leaves reading mode on the way.
    await sourceButton.click()
    await expect(page.locator('.source-code .CodeMirror')).toBeVisible()
    await expect(sourceButton).toHaveAttribute('aria-pressed', 'true')
    await expect(readingButton).toHaveAttribute('aria-pressed', 'false')

    await sourceButton.click()
    await expect(page.locator('.source-code .CodeMirror')).toHaveCount(0)
    await expect(sourceButton).toHaveAttribute('aria-pressed', 'false')
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
