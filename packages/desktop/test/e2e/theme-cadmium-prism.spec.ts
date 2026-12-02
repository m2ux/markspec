import { expect, test } from '@playwright/test'
import { clickMenuById, launchWithMarkdown } from './helpers'

const markdown = ['# One', '## Two', '### Three', '#### Four', '##### Five', '###### Six', '- Item\n\n1. Step', ''].join('\n\n')

test('Cadmium Prism is Cadmium Dark with a grey gradient across heading levels and muted list markers', async() => {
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
      'rgb(235, 235, 235)',
      'rgb(222, 222, 222)',
      'rgb(209, 209, 209)',
      'rgb(196, 196, 196)',
      'rgb(187, 187, 187)',
      'rgb(179, 179, 179)'
    ])
    const markerColors = (): Promise<string[]> =>
      page.evaluate(() =>
        [...document.querySelectorAll('.editor-component li')].map((item) => getComputedStyle(item, '::marker').color)
      )
    expect(await markerColors()).toEqual(['rgba(255, 255, 255, 0.5)', 'rgba(255, 255, 255, 0.5)'])
    // Everything else, including dark-mode handling, matches Cadmium Dark.
    expect(await page.evaluate(() => document.body.classList.contains('dark'))).toBe(true)
    const background = await page.evaluate(() => getComputedStyle(document.querySelector('.editor-component') as Element).backgroundColor)
    await clickMenuById(app, 'dark')
    await expect.poll(headingColors).not.toContain('rgb(235, 235, 235)')
    // Cadmium Dark draws list markers in its first-level heading colour.
    const h1 = (await headingColors())[0]
    await expect.poll(markerColors).toEqual([h1, h1])
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.editor-component') as Element).backgroundColor)).toBe(background)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
