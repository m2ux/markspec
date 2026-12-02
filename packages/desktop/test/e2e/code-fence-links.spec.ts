import { expect, test } from '@playwright/test'
import { getMarkdownContent, launchWithMarkdown } from './helpers'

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

const codeLink = '.editor-component .mu-code-block a.mu-code-link'

test('a link in a code fence reads and follows like a link while the fence keeps its code', async() => {
  const { app, page } = await launchWithMarkdown(markdown, { preferences: { defaultOpenMode: 'read' } })
  try {
    const link = page.locator(codeLink)
    await expect(link).toHaveText('run membership')
    // Only the link text shows; the code around it is unchanged.
    await expect(page.locator('.editor-component .mu-code-block code')).toContainText("python3 run.py --run 'run membership'", { useInnerText: true })
    const colors = await page.evaluate((selector) => {
      const anchor = document.querySelector(selector)
      const code = anchor?.closest('code')
      return {
        code: code ? getComputedStyle(code).color : '',
        link: anchor ? getComputedStyle(anchor).color : '',
        decoration: anchor ? getComputedStyle(anchor).textDecorationLine : ''
      }
    }, codeLink)
    expect(colors.link).not.toBe(colors.code)
    expect(colors.decoration).toBe('none')

    const heading = page.locator('.editor-component h2')
    await expect(heading).not.toBeInViewport()
    await link.click()
    await expect(heading).toBeInViewport()
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})

test('editing a code fence shows its raw text with the caret where it was clicked', async() => {
  const { app, page } = await launchWithMarkdown(markdown)
  try {
    const link = page.locator(codeLink)
    await expect(link).toHaveText('run membership')
    // Click just inside the start of "membership", after "run ".
    const box = (await link.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 }
    await page.mouse.click(box.x + box.width * 0.33, box.y + box.height / 2)
    await expect(link).toHaveCount(0)
    await expect(page.locator('.editor-component .mu-code-block code')).toContainText('[run membership](#run-membership "○")')
    await page.keyboard.type('X')
    const source = await getMarkdownContent(page, app)
    // The character lands inside the link text, where the click was, not at the start of the code.
    const linkText = /\[([^\]]*)\]\(#run-membership "○"\)/.exec(source)?.[1] ?? ''
    expect(linkText).toContain('X')
    expect(linkText.indexOf('X')).toBeGreaterThan(0)
    expect(linkText.replace('X', '')).toBe('run membership')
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
