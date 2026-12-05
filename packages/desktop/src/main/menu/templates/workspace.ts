import type { BrowserWindow, MenuItemConstructorOptions } from 'electron'
import { t } from '../../i18n'

export default function workspace(): MenuItemConstructorOptions {
  return {
    id: 'workspaceMenu',
    label: t('workspace.menu'),
    submenu: [
      {
        id: 'openWorkspace',
        label: t('workspace.open'),
        click(_menuItem, browserWindow) {
          (browserWindow as BrowserWindow | undefined)?.webContents.send('mt::workspace::show', 'open')
        }
      },
      {
        id: 'saveWorkspace',
        label: t('workspace.save'),
        click(_menuItem, browserWindow) {
          (browserWindow as BrowserWindow | undefined)?.webContents.send('mt::workspace::show', 'save')
        }
      },
      {
        id: 'saveWorkspaceAs',
        label: t('workspace.saveAs'),
        click(_menuItem, browserWindow) {
          (browserWindow as BrowserWindow | undefined)?.webContents.send('mt::workspace::show', 'save-as')
        }
      }
    ]
  }
}
