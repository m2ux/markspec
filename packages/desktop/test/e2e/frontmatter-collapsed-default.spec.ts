import { expect, test } from '@playwright/test'
import { clickMenuById, launchWithMarkdown, toggleReadingMode } from './helpers'

const markdown = '---\ntitle: One\nauthor:\n  name: Ada\n  role: writer\n---\n\n# Body\n'

test('View > Collapse Metadata by Default collapses front matter tables', async() => {
  const { app, page } = await launchWithMarkdown(markdown)
  const toggle = page.locator('.mu-frontmatter-preview th[aria-expanded]', { hasText: /author$/ })
  const checked = (): Promise<boolean | undefined> =>
    app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('frontmatterCollapsedMenuItem')?.checked)
  try {
    await toggleReadingMode(page)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await clickMenuById(app, 'frontmatterCollapsedMenuItem')
    await expect.poll(checked).toBe(true)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    // A document drawn after the change starts collapsed.
    await toggleReadingMode(page)
    await page.locator('.editor-component h1 .mu-content').click()
    await page.keyboard.type('!')
    await toggleReadingMode(page)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await clickMenuById(app, 'frontmatterCollapsedMenuItem')
    await expect.poll(checked).toBe(false)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
