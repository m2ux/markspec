import bus from '../../bus'
import { t } from '../../i18n'
import notice from '../../services/notification'

type MenuItemArg = unknown
type BrowserWindowArg = unknown

export const newFile = (_menuItem?: MenuItemArg, _browserWindow?: BrowserWindowArg): void => {
  bus.emit('SIDEBAR::new', 'file')
}

export const newDirectory = (_menuItem?: MenuItemArg, _browserWindow?: BrowserWindowArg): void => {
  bus.emit('SIDEBAR::new', 'directory')
}

export const setHome = async(pathname: string | null): Promise<void> => {
  const saved = await window.electron.ipcRenderer.invoke('mt::preferences::set-home', pathname).catch(() => false)
  if (!saved) await notice.notify({ title: t('sideBar.folders.setHomeFailed'), type: 'error' })
}

export const copy = (_menuItem?: MenuItemArg, _browserWindow?: BrowserWindowArg): void => {
  bus.emit('SIDEBAR::copy-cut', 'copy')
}

export const cut = (_menuItem?: MenuItemArg, _browserWindow?: BrowserWindowArg): void => {
  bus.emit('SIDEBAR::copy-cut', 'cut')
}

export const paste = (_menuItem?: MenuItemArg, _browserWindow?: BrowserWindowArg): void => {
  bus.emit('SIDEBAR::paste')
}

export const rename = (_menuItem?: MenuItemArg, _browserWindow?: BrowserWindowArg): void => {
  bus.emit('SIDEBAR::rename')
}

export const remove = (_menuItem?: MenuItemArg, _browserWindow?: BrowserWindowArg): void => {
  bus.emit('SIDEBAR::remove')
}

export const copyPath = (_menuItem?: MenuItemArg, _browserWindow?: BrowserWindowArg): void => {
  bus.emit('SIDEBAR::copy-path')
}

export const showInFolder = (_menuItem?: MenuItemArg, _browserWindow?: BrowserWindowArg): void => {
  bus.emit('SIDEBAR::show-in-folder')
}
