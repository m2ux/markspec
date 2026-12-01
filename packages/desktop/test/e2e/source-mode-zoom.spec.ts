import { expect, test } from '@playwright/test'
import { launchWithMarkdown, sendIpcToRenderer } from './helpers'

const modifier = process.platform === 'darwin' ? 'meta' : 'control'

test('zooming in source code mode changes the source font size, not the page zoom', async() => {
  const { app, page } = await launchWithMarkdown('# Title\n\nBody\n')
  const press = async(keyCode: string, shift = false): Promise<void> => {
    const window = await app.browserWindow(page)
    const modifiers = shift ? [modifier, 'shift'] : [modifier]
    await window.evaluate((win, chord) => {
      win.webContents.sendInputEvent({ type: 'keyDown', ...chord })
      win.webContents.sendInputEvent({ type: 'char', ...chord })
      win.webContents.sendInputEvent({ type: 'keyUp', ...chord })
    }, { keyCode, modifiers })
  }
  const fontSize = (): Promise<string> =>
    page.locator('.source-code .CodeMirror').evaluate((el) => getComputedStyle(el).fontSize)
  const zoomFactor = (): Promise<number> =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())
  try {
    await page.getByRole('button', { name: 'Source Code Mode' }).click()
    await expect(page.locator('.source-code .CodeMirror')).toBeVisible()
    await expect.poll(fontSize).toBe('14px')

    await press('=')
    await expect.poll(fontSize).toBe('15px')
    await press('Plus', true)
    await expect.poll(fontSize).toBe('16px')
    await press('-')
    await expect.poll(fontSize).toBe('15px')

    // Window > Zoom In / Reset Zoom and Ctrl+wheel send the same steps.
    await sendIpcToRenderer(app, 'mt::zoom-step', 'in')
    await expect.poll(fontSize).toBe('16px')
    await sendIpcToRenderer(app, 'mt::zoom-step', 'reset')
    await expect.poll(fontSize).toBe('14px')
    expect(await zoomFactor()).toBeCloseTo(1)

    // Outside source mode the same step zooms the page.
    await page.getByRole('button', { name: 'Source Code Mode' }).click()
    await sendIpcToRenderer(app, 'mt::zoom-step', 'in')
    await expect.poll(zoomFactor).toBeCloseTo(1.125)
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})
