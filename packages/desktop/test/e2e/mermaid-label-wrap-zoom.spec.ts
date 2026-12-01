import { expect, test } from '@playwright/test'
import { launchWithMarkdown } from './helpers'

const markdown = [
  'Intro.',
  '',
  '```mermaid',
  'flowchart TD',
  '    Prepare(↳ Prepare Classification) --> Review(↳ Review Classifications)',
  '```',
  ''
].join('\n')

// Mermaid wraps a label only when it measures exactly its maximum width, which a
// zoomed page reports with a sub-pixel error; the label then stayed on one line
// and was clipped by its box.
test('long Mermaid labels wrap instead of being clipped when the window is zoomed', async() => {
  test.setTimeout(90000)
  const { app, page } = await launchWithMarkdown(markdown, { preferences: { zoom: 0.875 } })
  try {
    const labels = page.locator('.editor-component .mu-diagram-preview foreignObject > div')
    await expect(labels).toHaveCount(2, { timeout: 20000 })
    const overflow = await labels.evaluateAll((elements) => elements.map((element) => ({
      whiteSpace: getComputedStyle(element).whiteSpace,
      clipped: element.scrollWidth > element.clientWidth
    })))
    expect(overflow).toEqual([
      { whiteSpace: 'break-spaces', clipped: false },
      { whiteSpace: 'break-spaces', clipped: false }
    ])
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
