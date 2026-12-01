import { expect, test } from '@playwright/test'
import { launchWithMarkdown } from './helpers'

test('the tab bar shows by default and the title bar button toggles it', async() => {
  const { app, page } = await launchWithMarkdown('# Title\n')
  const tabBar = page.locator('.editor-tabs')
  const button = page
    .getByRole('toolbar', { name: 'Navigation' })
    .getByRole('button', { name: 'Toggle Tab Bar' })
  const menuChecked = (): Promise<boolean | undefined> =>
    app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('tabBarMenuItem')?.checked)
  try {
    await expect(tabBar).toBeVisible()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(menuChecked).toBe(true)

    await button.click()
    await expect(tabBar).toBeHidden()
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(menuChecked).toBe(false)

    await button.click()
    await expect(tabBar).toBeVisible()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(menuChecked).toBe(true)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
