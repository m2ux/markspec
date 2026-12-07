export interface ContextMenuTrigger {
  clientX: number
  clientY: number
  buttons?: number
}

export function afterContextMenuRelease(trigger: ContextMenuTrigger, open: (position: ContextMenuTrigger) => void): void {
  const { buttons } = trigger
  if (!buttons) {
    open(trigger)
    return
  }

  // A native menu can treat release of the opening press as an item choice.
  const pending = new AbortController()
  const capture = { capture: true, signal: pending.signal }
  const cancel = (): void => pending.abort()
  window.addEventListener('mouseup', (release) => {
    if (release.buttons & buttons) return
    cancel()
    open(release)
  }, capture)
  window.addEventListener('mousedown', cancel, capture)
  window.addEventListener('blur', cancel, { signal: pending.signal })
}
