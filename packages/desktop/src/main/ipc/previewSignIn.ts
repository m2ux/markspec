import { BrowserWindow, session, type Session, type WebContents } from 'electron'
import { webPreviewUrl } from '@shared/types/linkPreview'

const sessions = new Map<string, Session>()
const signInWindows = new WeakSet<WebContents>()

export const isPreviewSignIn = (contents: WebContents): boolean => signInWindows.has(contents)
export const previewSession = (origin: string): Session | undefined => sessions.get(origin)
export const canSignInForPreview = (url: URL): boolean =>
  url.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)

export const openPreviewSignIn = (url: URL, parent: BrowserWindow): void => {
  let siteSession = sessions.get(url.origin)
  if (!siteSession) {
    siteSession = session.fromPartition(`web-preview:${url.origin}`, { cache: false })
    siteSession.setPermissionCheckHandler(() => false)
    siteSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
    siteSession.on('will-download', event => event.preventDefault())
    sessions.set(url.origin, siteSession)
  }
  const browser = new BrowserWindow({
    parent, width: 960, height: 720, title: url.origin,
    webPreferences: {
      session: siteSession, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, devTools: false
    }
  })
  signInWindows.add(browser.webContents)
  browser.setMenu(null)
  browser.on('page-title-updated', event => event.preventDefault())
  browser.webContents.on('did-navigate', (_event, href) => {
    const current = webPreviewUrl(href)
    if (current) browser.setTitle(current.origin)
  })
  const allowNavigation = (event: Electron.Event & { url: string }): void => {
    const target = webPreviewUrl(event.url)
    if (!target || !canSignInForPreview(target) ||
      (url.protocol === 'https:' && target.protocol !== 'https:')) event.preventDefault()
  }
  browser.webContents.on('will-frame-navigate', allowNavigation)
  browser.webContents.on('will-redirect', allowNavigation)
  void browser.loadURL(url.href).catch(() => {})
}
