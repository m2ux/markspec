import { expect, test } from '@playwright/test'
import { launchWithMarkdown } from './helpers'

const markdown = [
  'Body text with a [plain link](#target) and a [**bold link**](#target).',
  '',
  '<big><pre>cd \'[**&lt;project folder&gt;**](#target "○")\' && run --root \'[**&lt;root&gt;**](other.md#root "○")\'</pre></big>',
  '',
  '```sh',
  'cd fenced',
  '```',
  '',
  '## Target',
  ''
].join('\n')

test('an inline pre takes the fenced code font and size and its links look like links', async() => {
  const { app, page } = await launchWithMarkdown(markdown, { preferences: { defaultOpenMode: 'read', theme: 'dark', followSystemTheme: false } })
  try {
    const styles = () => page.evaluate(() => {
      const style = (selector: string, pseudo?: string) => {
        const element = document.querySelector(`.editor-component ${selector}`)
        return element ? getComputedStyle(element, pseudo) : null
      }
      return {
        fencedSize: style('.mu-code-block code.mu-code .mu-content')?.fontSize,
        fencedFont: style('.mu-code-block code.mu-code .mu-content')?.fontFamily,
        preSize: style('pre.mu-raw-html')?.fontSize,
        preFont: style('pre.mu-raw-html')?.fontFamily,
        preLinkFont: style('pre .mu-link')?.fontFamily,
        preWrap: style('pre.mu-raw-html')?.whiteSpace,
        linkColor: style('p .mu-link')?.color,
        boldLinkColor: style('p .mu-link strong')?.color,
        preBoldLinkColor: style('pre .mu-link strong')?.color,
        preEscapeColor: style('pre .mu-link .mu-html-escape', '::before')?.color
      }
    })
    await expect.poll(async() => (await styles()).fencedSize).toBeTruthy()
    const result = await styles()
    expect(result.preSize).toBe(result.fencedSize)
    expect(result.preFont).toBe(result.fencedFont)
    expect(result.preLinkFont).toBe(result.fencedFont)
    expect(result.preWrap).toBe('pre-wrap')
    expect(result.boldLinkColor).toBe(result.linkColor)
    expect(result.preBoldLinkColor).toBe(result.linkColor)
    expect(result.preEscapeColor).toBe(result.linkColor)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
