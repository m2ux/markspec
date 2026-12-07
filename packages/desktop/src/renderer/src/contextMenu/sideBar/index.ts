import {
  SEPARATOR,
  getNewFile,
  getNewDirectory,
  getCOPY,
  getCUT,
  getPASTE,
  getRENAME,
  getDELETE,
  getCopyPath,
  getShowInFolder
} from './menuItems'
import { t } from '../../i18n'
import { popupContextMenu, type ContextMenuItem } from '../popupMenu'
import { afterContextMenuRelease, type ContextMenuTrigger } from '../afterRelease'
import { setHome } from './actions'

export type SidebarMenuTrigger = ContextMenuTrigger

const popupSidebarMenu = (trigger: SidebarMenuTrigger, items: ContextMenuItem[]): void => {
  afterContextMenuRelease(trigger, ({ clientX, clientY }) => {
    const menuItems = items.map(item => {
      if (!item || item.type === 'separator') return item
      const click = item.click
      return { ...item, click: click ? () => click(null, null) : undefined }
    })
    popupContextMenu(menuItems, { x: clientX, y: clientY })
  })
}

export const showContextMenu = (
  event: SidebarMenuTrigger,
  hasPathCache: boolean,
  folderPath?: string
): void => {
  const items: ContextMenuItem[] = [getNewFile(), getNewDirectory()]
  if (folderPath) {
    items.push(
      {
        id: 'addFolderMenuItem',
        label: t('contextMenu.sideBar.addFolder'),
        click: () => window.electron.ipcRenderer.send('mt::project-add-root', folderPath)
      },
      {
        id: 'setHomeMenuItem',
        label: t('contextMenu.sideBar.setAsHome'),
        click: () => { void setHome(folderPath) }
      }
    )
  }
  items.push(
    SEPARATOR,
    getCOPY(),
    getCUT(),
    { ...getPASTE(), enabled: hasPathCache },
    SEPARATOR,
    getRENAME(),
    getDELETE(),
    SEPARATOR,
    getCopyPath(),
    getShowInFolder()
  )

  popupSidebarMenu(event, items)
}

export const showRootContextMenu = (
  event: SidebarMenuTrigger,
  hasClipboard: boolean,
  ready: boolean,
  remove: () => void,
  retry: () => void
): void => {
  const paste = getPASTE()
  const items: ContextMenuItem[] = ready
    ? [getNewFile(), getNewDirectory(), { ...paste, enabled: hasClipboard }, SEPARATOR]
    : [{ label: t('sideBar.tree.retryFolder'), click: retry }, SEPARATOR]
  items.push(getCopyPath(), getShowInFolder(), SEPARATOR, { label: t('sideBar.tree.removeFolder'), click: remove })
  popupSidebarMenu(event, items)
}
