import { expect, test } from '@playwright/test'
import { launchWithMarkdown } from './helpers'

const filler = Array.from({ length: 40 }, (_, i) => `Filler paragraph ${i + 1}.`).join('\n\n')
const markdown = [
  '# Commands',
  '',
  '```sh',
  "python3 run.py --run '[run membership](#run-membership \"○\")'",
  '```',
  '',
  filler,
  '',
  '## Run membership',
  '',
  'Membership details.',
  ''
].join('\n')

test('a link in a code fence stays raw text', async() => {
  const { app, page } = await launchWithMarkdown(markdown, { preferences: { defaultOpenMode: 'read' } })
  try {
    const code = page.locator('.editor-component .mu-code-block code')
    await expect(code).toContainText('[run membership](#run-membership "○")', { useInnerText: true })
    await expect(code.locator('a')).toHaveCount(0)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})

test('a link in inline code reads and follows like a link and edits as raw text', async() => {
  const inline = markdown.replace('# Commands\n', '# Commands\n\nApply it: `Test: [run membership](#run-membership)` and return.\n')
  const { app, page } = await launchWithMarkdown(inline, { preferences: { defaultOpenMode: 'read' } })
  const link = page.locator('.editor-component p code a.mu-code-link')
  try {
    await expect(link).toHaveText('run membership')
    await expect(page.locator('.editor-component p code')).toHaveText('Test: run membership', { useInnerText: true })
    await expect(link).toHaveCSS('text-decoration-line', 'none')
    const heading = page.locator('.editor-component h2')
    await expect(heading).not.toBeInViewport()
    await link.click()
    await expect(heading).toBeInViewport()
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
