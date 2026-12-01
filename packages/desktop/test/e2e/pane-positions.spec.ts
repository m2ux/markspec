import { expect, test, type Page } from '@playwright/test'
import { clickMenuById, launchWithMarkdown } from './helpers'

// Left-to-right order of the file pane, contents pane and document on screen.
const order = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const panes = [
      ['files', '.side-bar'],
      ['contents', '.document-outline'],
      ['document', '.document-body']
    ] as const
    return panes
      .map(([name, selector]) => [name, (document.querySelector(selector) as HTMLElement).getBoundingClientRect().left] as const)
      .sort((a, b) => a[1] - b[1])
      .map(([name]) => name)
  })

test('View > Pane Positions moves the file and contents panes; contents stays inner', async() => {
  const { app, page } = await launchWithMarkdown('# Title\n\nBody\n', { windowLayout: { showSideBar: true } })
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1400, 800))
    await expect.poll(() => order(page)).toEqual(['files', 'contents', 'document'])

    await clickMenuById(app, 'filePaneRight')
    await expect.poll(() => order(page)).toEqual(['contents', 'document', 'files'])

    await clickMenuById(app, 'contentsPaneRight')
    await expect.poll(() => order(page)).toEqual(['document', 'contents', 'files'])

    await clickMenuById(app, 'filePaneLeft')
    await expect.poll(() => order(page)).toEqual(['files', 'document', 'contents'])

    const checked = await app.evaluate(({ Menu }) =>
      Menu.getApplicationMenu()?.getMenuItemById('panePositionsMenu')?.submenu?.items
        .filter((item) => item.checked).map((item) => item.id))
    expect(checked).toEqual(['filePaneLeft', 'contentsPaneRight'])
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
