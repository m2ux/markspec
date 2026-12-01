export type ZoomStep = 'in' | 'out' | 'reset'

// Matches the 12.5% steps listed under the command palette's zoom presets.
const ZOOM_STEP = 0.125
const MIN_ZOOM = 0.5
const MAX_ZOOM = 2.0

export const pageZoomAfter = (step: ZoomStep, zoom: number): number =>
  step === 'reset'
    ? 1.0
    : step === 'in'
      ? Math.min(MAX_ZOOM, zoom + ZOOM_STEP)
      : Math.max(MIN_ZOOM, zoom - ZOOM_STEP)

const MIN_SOURCE_FONT_PX = 8
const MAX_SOURCE_FONT_PX = 48

/**
 * Source code font size after a zoom step, in px. `0` means the source editor
 * follows the code block font size, which is also where zooming starts from.
 */
export const sourceFontSizeAfter = (step: ZoomStep, size: number, codeFontSize: number): number =>
  step === 'reset'
    ? 0
    : step === 'in'
      ? Math.min(MAX_SOURCE_FONT_PX, (size || codeFontSize) + 1)
      : Math.max(MIN_SOURCE_FONT_PX, (size || codeFontSize) - 1)
