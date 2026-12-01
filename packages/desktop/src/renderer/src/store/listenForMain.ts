import { defineStore } from 'pinia'
import bus from '../bus'
import { zoomInFactor, zoomOutFactor } from 'common/zoom'
import { useEditorStore } from './editor'
import { useLayoutStore } from './layout'
import { usePreferencesStore } from './preferences'
import { isMac } from '../util'

// Heading levels cannot change while reading, so their shortcuts (Ctrl+= / Ctrl+-) zoom instead.
const READING_ZOOM: Record<string, ((zoom: number) => number) | undefined> = {
  'upgrade heading': zoomInFactor,
  'degrade heading': zoomOutFactor
}

// Zoom keys no desktop shortcut claims reach the page, e.g. Ctrl+= while the heading
// shortcut is Ctrl+Plus (Ctrl+Shift+=); claimed ones arrive as heading actions above.
const READING_ZOOM_KEYS: Record<string, ((zoom: number) => number) | undefined> = {
  '=': zoomInFactor,
  '+': zoomInFactor,
  '-': zoomOutFactor
}

const readingZoomForKey = (event: KeyboardEvent): ((zoom: number) => number) | undefined => {
  const commandKey = isMac ? event.metaKey : event.ctrlKey
  return commandKey && !event.altKey ? READING_ZOOM_KEYS[event.key] : undefined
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
      const readingZoom = useEditorStore().currentFile?.readOnly ? READING_ZOOM[type as string] : undefined
      if (readingZoom) {
        bus.emit('mt::window-zoom', readingZoom(usePreferencesStore().zoom))
      } else {
        bus.emit('paragraph', type)
      }
    })
    window.electron.ipcRenderer.on('mt::editor-format-action', (_e, { type }) => {
      bus.emit('format', type)
    })
  }

  function LISTEN_FOR_READING_ZOOM_KEYS(): void {
    window.addEventListener('keydown', (event) => {
      const zoom = useEditorStore().currentFile?.readOnly ? readingZoomForKey(event) : undefined
      if (zoom) {
        event.preventDefault()
        bus.emit('mt::window-zoom', zoom(usePreferencesStore().zoom))
      }
    })
  }

  return {
    EDITOR_EDIT_ACTION,
    LISTEN_FOR_EDIT,
    LISTEN_FOR_SHOW_DIALOG,
    LISTEN_FOR_PANDOC_EXPORT,
    LISTEN_FOR_PARAGRAPH_INLINE_STYLE,
    LISTEN_FOR_READING_ZOOM_KEYS
  }
})
