<template>
  <div
    ref="hostRef"
    class="side-bar-host"
    :class="{
      'is-expanded': docked,
      'is-floating': !docked,
      'is-visible': visible,
      'is-right': onRight
    }"
    :style="{ '--side-bar-width': `${paneWidth}px` }"
    @focusin="enter"
    @focusout="handleFocusOut"
    @keydown.esc="dismissFlyout"
  >
    <div
      id="side-bar-panel"
      class="side-bar"
      :class="{ 'is-right': onRight }"
      :aria-hidden="!visible"
      :inert="!visible"
      @mouseenter="enter"
      @mouseleave="leave"
    >
      <div
        v-if="rightColumn === 'files'"
        class="sidebar-header"
      >
        <span
          class="sidebar-title"
          :title="activeRoot?.pathname"
        >{{ activeRoot ? projectStore.ROOT_LABEL(activeRoot) : t('sideBar.icons.files') }}</span>
        <icon-tooltip :content="t('sideBar.icons.search')">
          <button
            ref="searchButton"
            type="button"
            class="plain-button search-button"
            :aria-label="t('sideBar.icons.search')"
            @click="openSearch"
          >
            <Search aria-hidden="true" />
          </button>
        </icon-tooltip>
      </div>
      <div class="sidebar-content">
        <tree v-if="rightColumn === 'files'" />
        <side-bar-search
          v-else-if="rightColumn === 'search'"
          @back="returnToFiles"
        />
      </div>
      <div
        v-show="docked"
        ref="dragBar"
        class="drag-bar"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useLayoutStore } from '@/store/layout'
import { useProjectStore } from '@/store/project'
import { usePreferencesStore } from '@/store/preferences'

import { Search } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import Tree from './tree.vue'
import SideBarSearch from './search.vue'
import IconTooltip from '@/components/iconTooltip/index.vue'
import { storeToRefs } from 'pinia'
import bus from '@/bus'

const { t } = useI18n()
const searchButton = ref<HTMLButtonElement | null>(null)
const layoutStore = useLayoutStore()
const projectStore = useProjectStore()

const dragBar = ref<HTMLDivElement | null>(null)

const sideBarViewWidth = ref(280)

const { rightColumn, showSideBar, sideBarWidth } = storeToRefs(layoutStore)

const { activeRoot } = storeToRefs(projectStore)
const { sideBarPosition } = storeToRefs(usePreferencesStore())
const onRight = computed(() => sideBarPosition.value === 'right')

// Collapsed, the pane behaves like the table of contents: hovering or focusing the selected
// folder's rail icon reveals it as a flyout, and clicking that icon docks it.
const hostRef = ref<HTMLElement | null>(null)
const docked = showSideBar
const hovering = ref(false)
const visible = computed(() => docked.value || hovering.value)
let closeTimer: ReturnType<typeof setTimeout> | undefined

const enter = (): void => {
  clearTimeout(closeTimer)
  hovering.value = true
}
const leave = (): void => {
  clearTimeout(closeTimer)
  closeTimer = setTimeout(() => {
    hovering.value = false
  }, 150)
}
const dismiss = (): void => {
  clearTimeout(closeTimer)
  if (!docked.value) document.querySelector<HTMLButtonElement>('.folder-rail__item[aria-current="true"]')?.focus()
  hovering.value = false
}
// Escape belongs to the docked pane's own controls (e.g. search) unless the flyout is open.
const dismissFlyout = (event: KeyboardEvent): void => {
  if (docked.value) return
  event.stopPropagation()
  dismiss()
}
const handleFocusOut = (event: FocusEvent): void => {
  if (!hostRef.value?.contains(event.relatedTarget as Node | null)) leave()
}
const handleFlyoutRequest = (open: unknown): void => {
  if (docked.value) return
  if (open === 'dismiss') dismiss()
  else if (open) enter()
  else leave()
}
watch(showSideBar, () => {
  clearTimeout(closeTimer)
  hovering.value = false
})

watch(sideBarWidth, (width) => {
  sideBarViewWidth.value = Number(width)
})

// The flyout keeps the docked width, so revealing it never reflows the tree.
const paneWidth = computed<number>(() =>
  Math.min(layoutStore.sideBarMaximumWidth, Math.max(220, sideBarViewWidth.value))
)

let stopDragging: (() => void) | undefined

onUnmounted(() => {
  stopDragging?.()
  clearTimeout(closeTimer)
  bus.off('SIDEBAR::flyout', handleFlyoutRequest)
})

onMounted(() => {
  bus.on('SIDEBAR::flyout', handleFlyoutRequest)
  nextTick(() => {
    const dragBarEl = dragBar.value
    if (!dragBarEl) return
    let startX = 0
    let currentSideBarWidth = +sideBarWidth.value
    let startWidth = currentSideBarWidth

    sideBarViewWidth.value = currentSideBarWidth

    const mouseUpHandler = (): void => {
      document.removeEventListener('mousemove', mouseMoveHandler, false)
      document.removeEventListener('mouseup', mouseUpHandler, false)
      layoutStore.SET_SIDE_BAR_WIDTH(currentSideBarWidth)
    }

    const mouseMoveHandler = (event: MouseEvent): void => {
      // On the right the handle is the pane's left edge, so dragging left widens it.
      const offset = (event.clientX - startX) * (onRight.value ? -1 : 1)
      currentSideBarWidth = startWidth + offset
      sideBarViewWidth.value = currentSideBarWidth
    }

    const mouseDownHandler = (event: MouseEvent): void => {
      startX = event.clientX
      startWidth = +sideBarWidth.value
      document.addEventListener('mousemove', mouseMoveHandler, false)
      document.addEventListener('mouseup', mouseUpHandler, false)
    }

    dragBarEl.addEventListener('mousedown', mouseDownHandler, false)
    stopDragging = () => {
      dragBarEl.removeEventListener('mousedown', mouseDownHandler, false)
      document.removeEventListener('mousemove', mouseMoveHandler, false)
      document.removeEventListener('mouseup', mouseUpHandler, false)
    }
  })
})

const openSearch = (): void => {
  layoutStore.SET_LAYOUT({ rightColumn: 'search' })
}

const returnToFiles = (restoreFocus = true): void => {
  layoutStore.SET_LAYOUT({ rightColumn: 'files' })
  if (restoreFocus) nextTick(() => searchButton.value?.focus())
}
</script>

<style scoped>
/* The pane starts below the title bar, which spans the whole window. */
.side-bar-host {
  position: relative;
  flex-shrink: 0;
  width: var(--side-bar-width);
  height: calc(100vh - var(--titleBarHeight));
  margin-top: var(--titleBarHeight);
}

/* Collapsed: like the table of contents, the rail takes no space and the page runs
   underneath it. It is transparent and click-through; only the toggle and the open
   flyout take the pointer, so the title bar above stays usable. */
.side-bar-host.is-floating {
  position: absolute;
  top: 0;
  height: auto;
  bottom: 0;
  left: 0;
  z-index: 6;
  width: var(--folder-rail-width);
  pointer-events: none;
}

.side-bar-host.is-floating.is-right {
  left: auto;
  right: 0;
}

.side-bar {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  position: relative;
  color: var(--sideBarColor);
  user-select: none;
  background: var(--sideBarBgColor);
  border-right: 1px solid var(--itemBgColor);
}

.side-bar.is-right {
  border-right: 0;
  border-left: 1px solid var(--itemBgColor);
}

/* The flyout runs from just below the title bar to 16px clear of the bottom. The collapsed host
   overlays the folder rail, so the flyout opens beside the rail. */
.is-floating .side-bar {
  position: absolute;
  top: 0;
  bottom: 16px;
  left: var(--folder-rail-width);
  width: var(--side-bar-width);
  height: auto;
  padding-top: 40px;
  z-index: 6;
  border: 0;
  border-radius: 8px;
  opacity: 0;
  visibility: hidden;
  transform: translateX(-8px);
  transition:
    opacity 180ms ease,
    transform 180ms ease,
    visibility 180ms;
  pointer-events: none;
}

.is-floating.is-right .side-bar {
  left: auto;
  right: var(--folder-rail-width);
  transform: translateX(8px);
}

.is-floating.is-visible .side-bar {
  opacity: 1;
  visibility: visible;
  transform: translateX(0);
  pointer-events: auto;
  box-shadow: 3px 4px 16px rgb(0 0 0 / 10%);
}

@media (prefers-reduced-motion: reduce) {
  .is-floating .side-bar {
    transition: none;
  }
}

.sidebar-header {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  padding: 4px 8px;
  -webkit-app-region: no-drag;
}

.sidebar-title {
  flex: 1;
  min-width: 0;
  padding-left: 7px;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-header button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 4px;
  color: var(--sideBarIconColor);
}

.sidebar-header button:hover {
  background: var(--sideBarItemHoverBgColor);
}

.sidebar-header svg {
  width: 18px;
  height: 18px;
}

.sidebar-content {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.drag-bar {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  height: 100%;
  width: 3px;
  cursor: col-resize;
  -webkit-app-region: no-drag;
}

.drag-bar:hover {
  border-right: 2px solid var(--iconColor);
}

.is-right .drag-bar {
  right: auto;
  left: 0;
}

.is-right .drag-bar:hover {
  border-right: 0;
  border-left: 2px solid var(--iconColor);
}
</style>
