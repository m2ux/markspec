import { ref, shallowRef } from 'vue'
import { renderedLinkAt } from '@muyajs/core'
import type { BundleChoice, BundleLink } from '@shared/types/bundles'
import { useLayoutStore } from '@/store/layout'
import { useProjectStore } from '@/store/project'
import { t } from '@/i18n'
import { popupContextMenu, type ContextMenuItem } from '@/contextMenu/popupMenu'
import { afterContextMenuRelease } from '@/contextMenu/afterRelease'
import notice from './notification'

type TargetLink = Pick<BundleLink, 'href' | 'title' | 'label'>

export const bundleChoicePrompt = shallowRef<{
  groups: BundleChoice[]
  finish: (picks: string[] | null) => void
} | null>(null)
export const generatingBundle = ref(false)

async function generateBundle(link: BundleLink): Promise<void> {
  if (generatingBundle.value) return
  generatingBundle.value = true
  const startedAt = Date.now()
  const picks: string[] = []
  try {
    for (;;) {
      const result = await window.electron.ipcRenderer.invoke('mt::bundle::generate', {
        ...link, startedAt, picks
      })
      if (result.status === 'published') return
      if (result.status === 'failed') throw new Error(result.message)
      const answers = await new Promise<string[] | null>(finish => {
        bundleChoicePrompt.value = { groups: result.groups, finish }
      })
      bundleChoicePrompt.value = null
      if (!answers) return
      if (answers.some(answer => picks.includes(answer))) throw new Error(t('bundles.repeatedChoice'))
      picks.push(...answers)
    }
  } catch (error) {
    void notice.notify({
      title: t('bundles.failed'),
      type: 'error',
      message: error instanceof Error ? error.message : String(error)
    })
  } finally {
    bundleChoicePrompt.value = null
    generatingBundle.value = false
  }
}

export function bundleMenuItem(target: TargetLink | null, source?: string, pane = useLayoutStore().focusedPane): ContextMenuItem | null {
  if (!target) return null
  const { href, title, label } = target
  const project = useProjectStore()
  const request: BundleLink = {
    href, title, label,
    source: source || null,
    origin: { pane, root: project.activeRoot?.key ?? null }
  }
  return {
    label: t('bundles.generate'), enabled: !generatingBundle.value,
    click: () => void generateBundle(request)
  }
}

export function showBundleMenu(event: MouseEvent, source?: string, pane?: number, target: TargetLink | null = renderedLinkAt(event.target)): void {
  const item = bundleMenuItem(target, source, pane)
  if (!item) return
  event.preventDefault()
  event.stopPropagation()
  const editable = event.target instanceof HTMLElement && event.target.isContentEditable
  const editorSelection = editable ? document.getSelection()?.toString() ?? '' : undefined
  afterContextMenuRelease(event, ({ clientX, clientY }) => {
    popupContextMenu([item], { x: clientX, y: clientY, editorSelection })
  })
}
