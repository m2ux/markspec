import { expect, test } from '@playwright/test'
import { getMarkdownContent, launchWithMarkdown } from './helpers'

const markdown = '---\ntitle: first.md  # kept\nstatus: draft\ntags:\n  - one\n---\n\n# Heading\n\nBody text.\n'

test('WYSIWYG editing shows front matter as tables whose values are edited in place', async() => {
  const { app, page } = await launchWithMarkdown(markdown, { preferences: { language: 'en' } })
  const frontmatter = page.locator('.editor-component pre.mu-frontmatter')
  const cell = (text: string) => frontmatter.locator('td[data-path]', { hasText: text })
  try {
    await expect(frontmatter.locator('.mu-frontmatter-preview table').first()).toBeVisible()
    await expect(frontmatter.locator('.mu-code')).toBeHidden()

    await cell('first.md').locator('.mu-frontmatter-link').click()
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A')
    await page.keyboard.type('Second draft')
    // Moving to another cell keeps the first edit and focuses the cell clicked.
    await cell('one').click()
    await expect(cell('Second draft')).toBeVisible()
    await expect(cell('one')).toBeFocused()
    await page.keyboard.press('End')
    await page.keyboard.type(' more')
    // Undo while typing in a cell undoes only that typing.
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Z' : 'Control+Z')
    await expect(cell('one')).toHaveText('one')
    await page.keyboard.type(' more')
    await page.keyboard.press('Enter')
    await expect(cell('one more')).toBeVisible()
    await expect(frontmatter.locator('.mu-code')).toBeHidden()
    const saved = await getMarkdownContent(page, app)
    expect(saved).toContain('title: Second draft  # kept\n')
    expect(saved).toContain('  - one more\n')

    // The source opens on request and the tables come back once the cursor leaves it.
    await frontmatter.locator('.mu-frontmatter-preview').hover()
    await frontmatter.getByRole('button', { name: 'Edit source' }).click()
    await expect(frontmatter.locator('.mu-code')).toBeVisible()
    await page.locator('.editor-component h1').click()
    await expect(frontmatter.locator('.mu-code')).toBeHidden()
    await expect(cell('Second draft')).toBeVisible()
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
