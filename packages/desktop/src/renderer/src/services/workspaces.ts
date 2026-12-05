import { t } from '@/i18n'
import notice from './notification'

export function listenForWorkspaces(): () => void {
  const ipc = window.electron.ipcRenderer
  const titles = {
    save: 'workspace.save',
    open: 'workspace.open',
    'save-as': 'workspace.saveAs'
  }
  let busy = false
  return ipc.on('mt::workspace::show', async(_event, action) => {
    if (busy) return
    busy = true
    try {
      if (action === 'open') {
        await ipc.invoke('mt::workspace::open')
      } else {
        const name = await ipc.invoke('mt::workspace::save', action === 'save-as')
        if (name) void notice.notify({ title: name, message: t('workspace.saved') })
      }
    } catch {
      void notice.notify({
        title: t(titles[action]),
        type: 'error',
        message: t(action === 'open' ? 'workspace.openFailed' : 'workspace.saveFailed')
      })
    } finally {
      busy = false
    }
  })
}
