import { h, ref } from 'vue'
import { ElMessageBox, ElOption, ElSelect } from 'element-plus'
import { t } from '@/i18n'
import notice from './notification'

export function listenForNamedWorkspaces(): () => void {
  const ipc = window.electron.ipcRenderer
  let busy = false
  return ipc.on('mt::workspace::show', async(_event, action) => {
    if (busy) return
    busy = true
    try {
      if (action === 'save') {
        const answer = await ElMessageBox.prompt(t('workspace.name'), t('menu.file.saveWorkspace'), {
          inputValidator: (value: string) => {
            const name = value?.trim()
            return !!name && name.length <= 100 || t('workspace.invalidName')
          }
        })
        const name = answer.value.trim()
        const result = await ipc.invoke('mt::workspace::save', name, false)
        if (result === 'exists') {
          await ElMessageBox.confirm(t('workspace.replace', { name }), t('menu.file.saveWorkspace'), {
            type: 'warning'
          })
          await ipc.invoke('mt::workspace::save', name, true)
        }
        void notice.notify({ title: name, message: t('workspace.saved') })
      } else {
        const names = await ipc.invoke('mt::workspace::list')
        if (!names.length) {
          await ElMessageBox.alert(t('workspace.empty'), t('menu.file.openWorkspace'))
          return
        }
        const selected = ref(names[0])
        await ElMessageBox({
          title: t('menu.file.openWorkspace'),
          message: () => h(ElSelect, {
            modelValue: selected.value,
            'onUpdate:modelValue': (name: string) => { selected.value = name },
            ariaLabel: t('workspace.name'),
            filterable: true,
            style: { width: '100%' }
          }, () => names.map((name) => h(ElOption, { label: name, value: name, key: name }))),
          showCancelButton: true
        })
        await ipc.invoke('mt::workspace::open', selected.value)
      }
    } catch (error) {
      if (error === 'cancel' || error === 'close') return
      void notice.notify({
        title: t(action === 'save' ? 'menu.file.saveWorkspace' : 'menu.file.openWorkspace'),
        type: 'error',
        message: t(action === 'save' ? 'workspace.saveFailed' : 'workspace.openFailed')
      })
    } finally {
      busy = false
    }
  })
}
