// Matches the 12.5% steps listed under the command palette's zoom presets.
const ZOOM_STEP = 0.125
const MIN_ZOOM = 0.5
const MAX_ZOOM = 2.0

export const zoomInFactor = (zoom: number): number => Math.min(MAX_ZOOM, zoom + ZOOM_STEP)

export const zoomOutFactor = (zoom: number): number => Math.max(MIN_ZOOM, zoom - ZOOM_STEP)
