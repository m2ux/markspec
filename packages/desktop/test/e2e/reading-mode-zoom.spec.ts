import { expect, test } from '@playwright/test'
import { launchWithMarkdown, toggleReadingMode } from './helpers'

const modifier = process.platform === 'darwin' ? 'meta' : 'control'

test('zoom shortcuts zoom the page in reading mode and leave headings to editing', async() => {
  const { app, page } = await launchWithMarkdown('## Title\n\nBody\n')
  const press = async(keyCode: string, shift = false): Promise<void> => {
    const window = await app.browserWindow(page)
    const modifiers = shift ? [modifier, 'shift'] : [modifier]
    await window.evaluate((win, chord) => {
      win.webContents.sendInputEvent({ type: 'keyDown', ...chord })
      win.webContents.sendInputEvent({ type: 'char', ...chord })
      win.webContents.sendInputEvent({ type: 'keyUp', ...chord })
    }, { keyCode, modifiers })
  }
  const zoomFactor = (): Promise<number> =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())
  try {
    await toggleReadingMode(page)

    // Ctrl+= reaches the page; Ctrl+Plus and Ctrl+- are the heading shortcuts on Linux/Windows.
    await press('=')
    await expect.poll(zoomFactor).toBeCloseTo(1.125)
    await press('Plus', true)
    await expect.poll(zoomFactor).toBeCloseTo(1.25)
    await press('-')
    await expect.poll(zoomFactor).toBeCloseTo(1.125)
    await expect(page.locator('.mu-container h2')).toHaveCount(1)

    await toggleReadingMode(page)
    await page.locator('.mu-container h2 .mu-content').click()
    await press('-')
    await expect(page.locator('.mu-container h3')).toHaveCount(1)
    await press('=')
    await page.waitForTimeout(300)
    expect(await zoomFactor()).toBeCloseTo(1.125)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
