import { expect, test } from '@playwright/test'
import { clickMenuById, launchWithMarkdown } from './helpers'

const markdown = ['# One', '## Two', '### Three', '#### Four', '##### Five', '###### Six', ''].join('\n\n')

test('Cadmium Prism is Cadmium Dark with a color gradient across heading levels', async() => {
  const { app, page } = await launchWithMarkdown(markdown)
  const headingColors = (): Promise<string[]> =>
    page.evaluate(() =>
      ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((tag) =>
        getComputedStyle(document.querySelector(`.editor-component ${tag}`) as Element).color
      )
    )
  try {
    await clickMenuById(app, 'cadmium-prism')
    await expect.poll(headingColors).toEqual([
      'rgb(116, 179, 251)',
      'rgb(115, 197, 232)',
      'rgb(105, 201, 211)',
      'rgb(110, 196, 179)',
      'rgb(127, 189, 153)',
      'rgb(154, 185, 131)'
    ])
    // Everything else, including dark-mode handling, matches Cadmium Dark.
    expect(await page.evaluate(() => document.body.classList.contains('dark'))).toBe(true)
    const background = await page.evaluate(() => getComputedStyle(document.querySelector('.editor-component') as Element).backgroundColor)
    await clickMenuById(app, 'dark')
    await expect.poll(headingColors).not.toContain('rgb(116, 179, 251)')
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.editor-component') as Element).backgroundColor)).toBe(background)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
