import { watch, type Ref } from 'vue'
import dragula from 'dragula'
import autoScroll from 'dom-autoscroller'
import { useEditorStore } from '@/store/editor'
import { usePaneStore } from '@/store/panes'
import '@/assets/styles/tabDrag.css'

interface AutoScroller {
  readonly down: boolean
  destroy(forceCleanAnimation?: boolean): void
}

// CSS pixels; tolerate pointer drift so a click is not swallowed as a drag (#4895).
const DRAG_THRESHOLD_PX = 5

type Drake = ReturnType<typeof dragula>

/**
 * Tab bars that trade tabs share one drake, so a tab dragged out of one bar can drop into another.
 * Each list carries the pane it belongs to in `data-pane`.
 */
const sharedDrakes = new Map<string, Drake>()

export const useTabReorder = (
  container: Ref<HTMLElement | null>,
  scrollContainer: Ref<HTMLElement | null>,
  direction: 'horizontal' | 'vertical',
  // Bars in the same group accept each other's tabs.
  group?: string
): void => {
  const editorStore = useEditorStore()
  const paneStore = usePaneStore()

  watch([container, scrollContainer], ([list, scroller], _previous, onCleanup) => {
    if (!list || !scroller) return

    const shared = group ? sharedDrakes.get(group) : undefined
    if (shared) {
      shared.containers.push(list)
      const autoScroller: AutoScroller = autoScroll([scroller], {
        margin: 20,
        maxSpeed: 6,
        scrollWhenOutside: false,
        autoScroll: () => autoScroller.down && shared.dragging
      })
      onCleanup(() => {
        autoScroller.destroy(true)
        shared.containers.splice(shared.containers.indexOf(list), 1)
        if (shared.containers.length > 0) return
        shared.cancel(true)
        shared.destroy()
        sharedDrakes.delete(group!)
      })
      return
    }

    let originalNext: ChildNode | null = null
    const positions = new Map<HTMLElement, { x: number; y: number }>()
    const animations = new Map<HTMLElement, Animation>()
    const stopAnimations = (): void => {
      for (const animation of animations.values()) animation.cancel()
      animations.clear()
    }
    const rememberPositions = (): void => {
      positions.clear()
      for (const bar of drake.containers) {
        for (const child of bar.children) {
          if (child instanceof HTMLElement && !child.classList.contains('gu-mirror')) {
            positions.set(child, { x: child.offsetLeft, y: child.offsetTop })
          }
        }
      }
    }
    const animateReorder = (dragged: Element): void => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      for (const [row, previous] of positions) {
        if (row === dragged) continue
        const dx = previous.x - row.offsetLeft
        const dy = previous.y - row.offsetTop
        if (dx === 0 && dy === 0) continue
        // Include unfinished motion so reversing a drag does not snap neighboring rows.
        const transform = new DOMMatrixReadOnly(getComputedStyle(row).transform)
        animations.get(row)?.cancel()
        animations.set(row, row.animate([
          { transform: `translate(${dx + transform.m41}px, ${dy + transform.m42}px)` },
          { transform: 'translate(0, 0)' }
        ], { duration: 150, easing: 'ease-out' }))
      }
      rememberPositions()
    }
    // Preserve Vue's fragment anchors as well as its element order before reconciliation.
    const restoreDomOrder = (element: Element, source: Element): void => {
      stopAnimations()
      source.insertBefore(element, originalNext?.parentNode === source ? originalNext : null)
    }
    const drake: Drake = dragula([list], {
      direction,
      revertOnSpill: true,
      isContainer: (element) => !!element?.hasAttribute('data-tab-drop-folder'),
      mirrorContainer: document.body,
      ignoreInputTextSelection: false,
      slideFactorX: DRAG_THRESHOLD_PX,
      slideFactorY: DRAG_THRESHOLD_PX,
      moves: (element, source, handle) =>
        !!source && drake.containers.includes(source) &&
        !!element?.hasAttribute('data-id') &&
        !element.classList.contains('list-leave-active') &&
        !handle?.closest('button')
    })
      .on('drag', (element) => {
        originalNext = element.nextSibling
        rememberPositions()
      })
      .on('shadow', animateReorder)
      .on('over', (_element, target) => {
        if (target.hasAttribute('data-tab-drop-folder')) target.classList.add('is-tab-drop-target')
      })
      .on('out', (_element, target) => target.classList.remove('is-tab-drop-target'))
      .on('cancel', (element, _container, source) => {
        restoreDomOrder(element, source)
      })
      .on('drop', (element, target, source, sibling) => {
        const fromId = element.getAttribute('data-id')
        const toId = sibling?.classList.contains('gu-mirror')
          ? null
          : sibling?.getAttribute('data-id') ?? null
        const fromPane = Number(source.getAttribute('data-pane'))
        const toPane = Number(target.getAttribute('data-pane'))

        restoreDomOrder(element, source)
        if (!fromId) return
        const folder = target.getAttribute('data-tab-drop-folder')
        if (folder) {
          paneStore.MOVE_TAB_TO_FOLDER(fromId, folder)
          return
        }
        if (!drake.containers.includes(target)) return
        if (group && target !== source && Number.isInteger(toPane) && toPane !== fromPane)
          paneStore.MOVE_TAB_TO_PANE(fromId, toPane)
        editorStore.EXCHANGE_TABS_BY_ID({ fromId, toId })
      })
      .on('dragend', () => {
        stopAnimations()
        positions.clear()
      })

    const autoScroller: AutoScroller = autoScroll([scroller], {
      margin: 20,
      maxSpeed: 6,
      scrollWhenOutside: false,
      autoScroll: () => autoScroller.down && drake.dragging
    })

    if (group) sharedDrakes.set(group, drake)

    onCleanup(() => {
      stopAnimations()
      autoScroller.destroy(true)
      if (group) {
        drake.containers.splice(drake.containers.indexOf(list), 1)
        if (drake.containers.length > 0) return
        sharedDrakes.delete(group)
      }
      drake.cancel(true)
      drake.destroy()
    })
  }, { flush: 'post' })
}
