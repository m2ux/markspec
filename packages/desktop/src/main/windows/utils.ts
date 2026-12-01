import { screen } from 'electron'
import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron'
import { isLinux } from '../config'

// The window decides what a zoom step changes: page zoom, or the font size in source mode.
export const zoomIn = (win: BrowserWindow | null | undefined): void => {
  win?.webContents.send('mt::zoom-step', 'in')
}

export const zoomOut = (win: BrowserWindow | null | undefined): void => {
  win?.webContents.send('mt::zoom-step', 'out')
}

export const resetZoom = (win: BrowserWindow | null | undefined): void => {
  win?.webContents.send('mt::zoom-step', 'reset')
}

export const centerWindowOptions = (
  options: BrowserWindowConstructorOptions & {
    width: number
    height: number
    x?: number
    y?: number
  }
): void => {
  // "workArea" doesn't work on Linux
  const { bounds, workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const screenArea = isLinux ? bounds : workArea
  const { width, height } = options
  options.x = Math.ceil(screenArea.x + (screenArea.width - width) / 2)
  options.y = Math.ceil(screenArea.y + (screenArea.height - height) / 2)
}
