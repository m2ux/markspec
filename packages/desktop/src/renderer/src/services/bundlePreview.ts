import { reactive, shallowRef } from 'vue'
import { renderedLinkAt } from '@muyajs/core'
import type { BundleChoice, BundleLink, BundleProcessEvent } from '@shared/types/bundles'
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
export type BundleCommand = Extract<BundleProcessEvent, { kind: 'command' }> & {
  responses: Extract<BundleProcessEvent, { text: string }>[]
  collapsed: boolean
  exit?: Extract<BundleProcessEvent, { kind: 'exit' }>
  choiceRequired?: boolean
  detail?: string
}
export interface BundleTranscript {
  commands: BundleCommand[]
  pretty: boolean
  fontSize: number
  status?: 'generating' | 'waitingForChoices' | 'published' | 'cancelled' | 'failed'
  detail: string
}

export const bundleTranscripts = reactive(new Map<string | null, BundleTranscript>())
export const bundleReadyFolder = shallowRef<{ folder: string; startedAt: number }>()
let generatingBundle = false

async function generateBundle(link: BundleLink): Promise<void> {
  if (generatingBundle) return
  generatingBundle = true
  const layout = useLayoutStore()
  const project = useProjectStore()
  const startedAt = Date.now()
  const root = link.projectRoot
  layout.SHOW_BUNDLE_OUTPUT_ON_FIRST_RUN(root)
  const transcript = bundleTranscripts.get(root) ?? reactive<BundleTranscript>({
    commands: [], detail: '', pretty: false, fontSize: 11
  })
  transcript.status = 'generating'
  transcript.detail = ''
  bundleTranscripts.set(root, transcript)
  let command: BundleCommand | undefined
  let reported: string[] | undefined
  let finishOutput: (() => void) | undefined
  const ipc = window.electron.ipcRenderer
  const stopOutput = ipc.on('mt::bundle::output', (_event, runStartedAt, output) => {
    if (runStartedAt !== startedAt) return
    if (output.kind === 'complete') {
      finishOutput?.()
      return
    }
    if (output.kind === 'command') {
      for (const previous of transcript.commands) previous.collapsed = true
      command = reactive({ ...output, responses: [], collapsed: false })
      transcript.commands.push(command)
      return
    }
    if (!command) return
    if (output.kind === 'exit') {
      command.exit = output
    } else {
      if (transcript.commands.at(-1) !== command) {
        command.responses.length = 0
        command.collapsed = false
        transcript.commands.push(command)
      }
      const last = command.responses.at(-1)
      if (last?.kind === output.kind) last.text += output.text
      else command.responses.push(output)
    }
  })
  const showDetail = (detail: string): void => {
    if (command && transcript.commands.at(-1) === command) command.detail = detail
    else transcript.detail = detail
  }
  const picks: string[] = []
  try {
    for (;;) {
      const outputComplete = new Promise<void>(finish => { finishOutput = finish })
      const result = await ipc.invoke('mt::bundle::generate', {
        ...link, startedAt, picks
      })
      // The invoke response and the streamed output arrive on separate IPC channels.
      await outputComplete
      if (result.status === 'published') {
        transcript.status = 'published'
        bundleReadyFolder.value = { folder: result.folder, startedAt }
        return
      }
      if (result.status === 'failed') {
        reported = result.reported
        throw new Error(result.message)
      }
      if (command) command.choiceRequired = true
      transcript.status = 'waitingForChoices'
      const answers = await new Promise<string[] | null>(finish => {
        bundleChoicePrompt.value = { groups: result.groups, finish }
      })
      bundleChoicePrompt.value = null
      if (!answers) {
        transcript.status = 'cancelled'
        return
      }
      if (answers.some(answer => picks.includes(answer))) throw new Error(t('bundles.repeatedChoice'))
      picks.push(...answers)
      transcript.status = 'generating'
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    const responses = command === transcript.commands.at(-1) ? command?.responses ?? [] : []
    const stderr = responses.filter(response => response.kind === 'stderr').map(response => response.text).join('').trim()
    const stderrLines = new Set(stderr.split(/\r?\n/).map(line => line.trim()))
    if (!reported?.every(line => stderrLines.has(line)) && stderr !== detail
      && !responses.some(response => response.text.trim() === detail)) showDetail(detail)
    transcript.status = 'failed'
    if (!layout.showBundleOutput || bundleTranscripts.get(project.activeRoot?.key ?? null) !== transcript) {
      void notice.notify({
        title: t('bundles.failed'),
        type: 'error',
        message: detail
      })
    }
  } finally {
    stopOutput()
    bundleChoicePrompt.value = null
    generatingBundle = false
  }
}

export function bundleMenuItem(target: TargetLink | null, source?: string): ContextMenuItem | null {
  if (!target) return null
  const { href, title, label } = target
  const project = useProjectStore()
  const request: BundleLink = {
    href, title, label,
    source: source || null,
    projectRoot: project.activeRoot?.key ?? null
  }
  return {
    label: t('bundles.generate'), enabled: !generatingBundle,
    click: () => void generateBundle(request)
  }
}

export function showBundleMenu(event: MouseEvent, source?: string, target: TargetLink | null = renderedLinkAt(event.target)): void {
  const item = bundleMenuItem(target, source)
  if (!item) return
  event.preventDefault()
  event.stopPropagation()
  const editable = event.target instanceof HTMLElement && event.target.isContentEditable
  const editorSelection = editable ? document.getSelection()?.toString() ?? '' : undefined
  afterContextMenuRelease(event, ({ clientX, clientY }) => {
    popupContextMenu([item], { x: clientX, y: clientY, editorSelection })
  })
}
