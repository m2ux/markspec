import { defineStore } from 'pinia'
import bus from '../bus'
import { pageZoomAfter, sourceFontSizeAfter, type ZoomStep } from 'common/zoom'
import { useEditorStore } from './editor'
import { useLayoutStore } from './layout'
import { usePreferencesStore } from './preferences'
import { isMac } from '../util'

// Heading levels cannot change while reading or in source mode, so their
// shortcuts (Ctrl+= / Ctrl+-) zoom instead.
const HEADING_ZOOM: Record<string, ZoomStep | undefined> = {
  'upgrade heading': 'in',
  'degrade heading': 'out'
}

// Zoom keys no desktop shortcut claims reach the page, e.g. Ctrl+= while the heading
// shortcut is Ctrl+Plus (Ctrl+Shift+=); claimed ones arrive as heading actions above.
const ZOOM_KEYS: Record<string, ZoomStep | undefined> = {
  '=': 'in',
  '+': 'in',
  '-': 'out'
}

const zoomStepForKey = (event: KeyboardEvent): ZoomStep | undefined => {
  const commandKey = isMac ? event.metaKey : event.ctrlKey
  return commandKey && !event.altKey ? ZOOM_KEYS[event.key] : undefined
}

const isSourceMode = (): boolean =>
  usePreferencesStore().sourceCode && !useEditorStore().currentFile?.readOnly

const zoomKeysFree = (): boolean => !!useEditorStore().currentFile?.readOnly || isSourceMode()

/** Source mode zooms its font so wide Markdown keeps fitting; other views zoom the page. */
export const applyZoomStep = (step: ZoomStep): void => {
  const preferences = usePreferencesStore()
  if (isSourceMode()) {
    preferences.SET_SINGLE_PREFERENCE({
      type: 'sourceFontSize',
      value: sourceFontSizeAfter(step, preferences.sourceFontSize, Number(preferences.codeFontSize))
    })
  } else {
    bus.emit('mt::window-zoom', pageZoomAfter(step, preferences.zoom))
  }
}

export const useListenForMainStore = defineStore('listenForMain', () => {
  let stopEditListener: (() => void) | undefined
  function EDITOR_EDIT_ACTION(type: string): void {
    if (
      useEditorStore().currentFile?.readOnly &&
      !['copy', 'copyAsRich', 'copyAsHtml', 'selectAll', 'findInFolder'].includes(type)
    )
      return
    const layoutStore = useLayoutStore()
    if (type === 'findInFolder') {
      layoutStore.SET_LAYOUT({
        rightColumn: 'search',
        showSideBar: true
      })
    }
    bus.emit(type, type)
  }

  function LISTEN_FOR_EDIT(): () => void {
    // App remounts during HMR must not multiply commands from one IPC event.
    stopEditListener?.()
    const stopIpc = window.electron.ipcRenderer.on('mt::editor-edit-action', (_e, type) => {
      EDITOR_EDIT_ACTION(type as string)
    })
    const onEditAction = (type: unknown) => EDITOR_EDIT_ACTION(type as string)
    bus.on('mt::editor-edit-action', onEditAction)
    const stop = () => {
      stopIpc()
      bus.off('mt::editor-edit-action', onEditAction)
      if (stopEditListener === stop) stopEditListener = undefined
    }
    stopEditListener = stop
    return stop
  }

  function LISTEN_FOR_SHOW_DIALOG(): void {
    window.electron.ipcRenderer.on('mt::about-dialog', () => {
      bus.emit('aboutDialog')
    })
    window.electron.ipcRenderer.on('mt::show-export-dialog', (_e, type) => {
      bus.emit('showExportDialog', type)
    })
  }

  /** Main asked for the document to convert; reply from the editor store. */
  function LISTEN_FOR_PANDOC_EXPORT(): void {
    window.electron.ipcRenderer.on('mt::export-with-pandoc', (_e, target) => {
      useEditorStore().EXPORT_PANDOC(target as string)
    })
  }

  function LISTEN_FOR_PARAGRAPH_INLINE_STYLE(): void {
    window.electron.ipcRenderer.on('mt::editor-paragraph-action', (_e, { type }) => {
      const step = zoomKeysFree() ? HEADING_ZOOM[type as string] : undefined
      if (step) {
        applyZoomStep(step)
      } else {
        bus.emit('paragraph', type)
      }
    })
    window.electron.ipcRenderer.on('mt::editor-format-action', (_e, { type }) => {
      bus.emit('format', type)
    })
  }

  function LISTEN_FOR_ZOOM(): void {
    window.addEventListener('keydown', (event) => {
      const step = zoomKeysFree() ? zoomStepForKey(event) : undefined
      if (step) {
        event.preventDefault()
        applyZoomStep(step)
      }
    })
    // Window > Zoom In/Out/Reset and Ctrl+wheel.
    window.electron.ipcRenderer.on('mt::zoom-step', (_e, step) => {
      applyZoomStep(step)
    })
  }

  return {
    EDITOR_EDIT_ACTION,
    LISTEN_FOR_EDIT,
    LISTEN_FOR_SHOW_DIALOG,
    LISTEN_FOR_PANDOC_EXPORT,
    LISTEN_FOR_PARAGRAPH_INLINE_STYLE,
    LISTEN_FOR_ZOOM
  }
})
