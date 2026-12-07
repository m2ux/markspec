<template>
  <section
    class="bundle-output"
    :style="{ height: height + 'px' }"
    :aria-label="t('bundles.outputPanel')"
  >
    <div
      class="bundle-output-resizer"
      :class="{ 'is-resizing': dragStart }"
      role="separator"
      aria-orientation="horizontal"
      aria-controls="bundle-output-log"
      :aria-label="t('bundles.resizeOutput')"
      :aria-valuemin="MIN_HEIGHT"
      :aria-valuemax="maximumHeight"
      :aria-valuenow="height"
      tabindex="0"
      @pointerdown.prevent="startResize"
      @pointermove="resize"
      @lostpointercapture="dragStart = undefined"
      @keydown="resizeWithKeyboard"
    />
    <span
      v-if="transcript"
      class="bundle-output-status"
      role="status"
    >{{ t('bundles.' + transcript.status) }}</span>
    <div
      id="bundle-output-log"
      ref="log"
      class="bundle-output-log"
      role="log"
      aria-live="off"
      :aria-label="t('bundles.outputPanel')"
      tabindex="0"
      @scroll="onScroll"
    >
      <template
        v-for="({ command, exitLabel, severity, commandTooltip }, index) in commands"
        :key="index"
      >
        <icon-tooltip
          :content="commandTooltip"
          :disabled="!commandTooltip"
          placement="top-start"
        >
          <div
            class="bundle-command"
            :class="commandTooltip && severity"
            role="group"
            :aria-label="commandTooltip || undefined"
          >
            <div class="bundle-output-meta">
              {{ t('bundles.workingDirectory') }} · {{ command.cwd }}
            </div>
            <pre>{{ formatCommand(command.executable, command.args) }}</pre>
          </div>
        </icon-tooltip>
        <icon-tooltip
          v-for="(response, responseIndex) in command.responses"
          :key="responseIndex"
          :content="response.kind === 'stderr' ? exitLabel : 'pf stdout'"
          placement="top-start"
        >
          <div
            class="bundle-response"
            :class="[response.kind, response.kind === 'stderr' && severity]"
            role="group"
            :aria-label="response.kind === 'stderr' ? exitLabel : 'pf stdout'"
          >
            <pre>{{ response.text }}</pre>
          </div>
        </icon-tooltip>
      </template>
      <pre
        v-if="transcript?.detail"
        class="bundle-output-detail"
      >{{ transcript.detail }}</pre>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import IconTooltip from '@/components/iconTooltip/index.vue'
import { t } from '@/i18n'
import { useLayoutStore } from '@/store/layout'
import type { BundleTranscript } from '@/services/bundlePreview'

const props = defineProps<{ transcript: BundleTranscript | null }>()
const commands = computed(() => props.transcript?.commands.map(command => {
  const { exit } = command
  const hasDiagnostics = command.responses.some(response => response.kind === 'stderr')
  let exitLabel = t('bundles.generating')
  let severity: 'is-warning' | 'is-error' | undefined
  if (exit) {
    if (exit.signal) exitLabel = t('bundles.exitSignal', { signal: exit.signal })
    else if (exit.code === null) exitLabel = t('bundles.exitUnavailable')
    else exitLabel = t('bundles.exitCode', { code: exit.code })

    if (exit.code !== 0 || exit.signal) severity = 'is-error'
    else if (hasDiagnostics) severity = 'is-warning'
  }
  return { command, exitLabel, severity, commandTooltip: exit && !hasDiagnostics ? exitLabel : '' }
}))
const layout = useLayoutStore()
const MIN_HEIGHT = 64
const maximumHeight = computed(() => Math.max(MIN_HEIGHT, Math.floor(layout.viewportHeight * 0.75)))
const clampHeight = (value: number): number => Math.max(MIN_HEIGHT, Math.min(maximumHeight.value, Math.round(value)))
const height = computed(() => clampHeight(layout.bundleOutputHeightPx ?? Math.min(208, layout.viewportHeight * 0.28)))
const log = ref<HTMLElement | null>(null)
const dragStart = ref<{ pointerId: number; y: number; height: number }>()
let follow = true

function startResize(event: PointerEvent): void {
  if (event.button !== 0 || !event.isPrimary) return
  const handle = event.currentTarget as HTMLElement
  dragStart.value = { pointerId: event.pointerId, y: event.clientY, height: height.value }
  handle.setPointerCapture(event.pointerId)
}

function resize(event: PointerEvent): void {
  const start = dragStart.value
  if (start?.pointerId !== event.pointerId) return
  layout.bundleOutputHeightPx = clampHeight(start.height + start.y - event.clientY)
}

function resizeWithKeyboard(event: KeyboardEvent): void {
  let requested = height.value
  if (event.key === 'ArrowUp') requested += 10
  else if (event.key === 'ArrowDown') requested -= 10
  else if (event.key === 'Home') requested = MIN_HEIGHT
  else if (event.key === 'End') requested = maximumHeight.value
  else return
  event.preventDefault()
  layout.bundleOutputHeightPx = clampHeight(requested)
}

function onScroll(): void {
  const element = log.value
  if (element) follow = element.scrollTop + element.clientHeight >= element.scrollHeight - 4
}

function formatCommand(executable: string, args: string[]): string {
  return [executable, ...args].map(arg => /^[\w./:=+~-]+$/.test(arg) ? arg : JSON.stringify(arg)).join(' ')
}

watch(() => {
  const commands = props.transcript?.commands
  const responses = commands?.at(-1)?.responses
  return [log.value, height.value, commands?.length, responses?.length, responses?.at(-1)?.text, props.transcript?.detail]
}, () => {
  if (follow && log.value) log.value.scrollTop = log.value.scrollHeight
}, { flush: 'post' })
</script>

<style scoped>
.bundle-output {
  flex: none;
  display: flex;
  flex-direction: column;
  color: var(--editorColor);
  background: var(--floatBgColor);
}

.bundle-output-resizer {
  flex: 0 0 7px;
  position: relative;
  border-top: 1px solid var(--editorColor30);
  cursor: ns-resize;
  touch-action: none;
}

.bundle-output-resizer::after {
  position: absolute;
  inset: 2px auto auto 50%;
  width: 28px;
  height: 2px;
  border-radius: 1px;
  transform: translateX(-50%);
  background: var(--editorColor50);
  content: '';
}

.bundle-output-resizer:hover::after,
.bundle-output-resizer.is-resizing::after {
  background: var(--themeColor);
}

.bundle-output-resizer:focus-visible {
  outline: 1px solid var(--themeColor);
  outline-offset: -1px;
}

.bundle-output-status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.bundle-output-meta {
  color: color-mix(in srgb, var(--editorColor), var(--editorBgColor) 15%);
  font-style: italic;
}

.bundle-output-log {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 8px 12px;
  background: var(--editorBgColor);
  font: 12px/1.5 ui-monospace, monospace;
  user-select: text;
}

.bundle-output-log pre {
  --codeBlockBgColor: transparent;
  margin: 0;
  background: transparent;
  font: inherit;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.bundle-command {
  padding: 4px 8px;
  background: var(--inputBgColor);
  border-inline-start: 2px solid var(--themeColor);
  overflow-wrap: anywhere;
}

.bundle-command pre {
  font-weight: 600;
}

.bundle-response {
  margin-top: 4px;
  padding-inline-start: 8px;
  border-inline-start: 2px solid var(--editorColor30);
}

.bundle-response.stderr {
  border-inline-start-color: var(--editorColor60);
}

.bundle-response.stderr pre {
  color: color-mix(in srgb, var(--editorColor), var(--bundle-diagnostic-tint, var(--editorBgColor)) 20%);
  font-style: italic;
}

.bundle-response.stderr.is-warning {
  --bundle-diagnostic-tint: var(--notificationWarningBg);
  border-inline-start-color: var(--bundle-diagnostic-tint);
}

.bundle-response.stderr.is-error,
.bundle-command.is-error {
  --bundle-diagnostic-tint: var(--notificationErrorBg);
  border-inline-start-color: var(--bundle-diagnostic-tint);
}

.bundle-output-detail {
  padding: 6px 8px;
  border-top: 1px solid var(--editorColor10);
}
</style>
