<template>
  <section
    class="bundle-output"
    :style="{ height: height + 'px', '--bundle-output-font-size': fontSize + 'px' }"
    :aria-label="t('bundles.outputPanel')"
  >
    <div class="bundle-output-controls">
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
      <div class="bundle-output-actions">
        <icon-tooltip
          v-for="action in fontActions"
          :key="action.label"
          :content="t(action.label)"
          placement="top-end"
        >
          <button
            type="button"
            class="plain-button bundle-output-action"
            :aria-label="t(action.label)"
            :disabled="!transcript || fontSize + action.step < MIN_FONT_SIZE || fontSize + action.step > MAX_FONT_SIZE"
            @click="resizeOutputText(action.step)"
          >
            <el-icon
              :size="14"
              aria-hidden="true"
            >
              <component :is="action.icon" />
            </el-icon>
          </button>
        </icon-tooltip>
        <icon-tooltip
          :content="formatAction"
          placement="top-end"
        >
          <button
            type="button"
            class="plain-button bundle-output-action bundle-output-format"
            :aria-label="formatAction"
            :class="{ 'is-active': transcript?.pretty }"
            :disabled="!transcript"
            @click="togglePrettify"
          >
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <path d="M2.5 3.5h11M5.5 6.5h8M5.5 9.5h6M2.5 12.5h11" />
            </svg>
          </button>
        </icon-tooltip>
        <icon-tooltip
          :content="t('bundles.clearOutput')"
          placement="top-end"
        >
          <button
            type="button"
            class="plain-button bundle-output-action"
            :aria-label="t('bundles.clearOutput')"
            :disabled="!hasOutput"
            @click="clearOutput"
          >
            <el-icon
              :size="14"
              aria-hidden="true"
            >
              <Delete />
            </el-icon>
          </button>
        </icon-tooltip>
        <button
          type="button"
          class="plain-button bundle-output-action"
          :aria-label="t('dialog.close')"
          :title="t('dialog.close')"
          @click="layout.TOGGLE_LAYOUT_ENTRY('showBundleOutput')"
        >
          <el-icon
            :size="14"
            aria-hidden="true"
          >
            <Close />
          </el-icon>
        </button>
      </div>
    </div>
    <span
      v-if="transcript?.status"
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
      <details
        v-for="({ command, parts, exitLabel, severity, launchTime, launchDateTime }, index) in commands"
        :key="index"
        class="bundle-process"
        :class="severity"
        :open="!command.collapsed"
        @toggle="command.collapsed = !($event.currentTarget as HTMLDetailsElement).open"
      >
        <summary
          class="bundle-command"
          :aria-description="exitLabel"
        >
          <code><time
            class="bundle-command-time"
            :datetime="launchDateTime"
            dir="ltr"
          >{{ launchTime }}</time> › <icon-tooltip
            :content="command.executable"
            placement="top-start"
          ><span
            class="bundle-command-executable"
            role="code"
            :aria-description="command.executable"
          >pf</span></icon-tooltip><span
            v-for="(part, partIndex) in parts"
            :key="partIndex"
            :class="part.style"
          >{{ part.text }}</span><span
            v-if="command === runningCommand"
            class="bundle-command-progress"
            aria-hidden="true"
          ><span
            v-for="dot in 3"
            :key="dot"
          /></span></code>
        </summary>
        <icon-tooltip
          v-if="command.responses.length || command.detail"
          :content="exitLabel"
          placement="top-start"
        >
          <div
            class="bundle-command-output"
            role="group"
            :aria-description="exitLabel"
          >
            <bundle-response
              v-for="(response, responseIndex) in command.responses"
              :key="responseIndex"
              :pretty="transcript?.pretty"
              :content="response.text"
              class="bundle-response"
              :class="response.kind"
              role="group"
              :aria-label="'pf ' + response.kind"
            />
            <bundle-response
              v-if="command.detail"
              :content="command.detail"
              class="bundle-output-detail"
              plain
            />
          </div>
        </icon-tooltip>
      </details>
      <bundle-response
        v-if="transcript?.detail"
        :content="transcript.detail"
        class="bundle-output-detail"
        plain
      />
      <span
        v-if="transcript?.status === 'generating' && !runningCommand"
        class="bundle-command-progress bundle-output-progress"
        aria-hidden="true"
      ><span
        v-for="dot in 3"
        :key="dot"
      /></span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Close, Delete, Minus, Plus } from '@element-plus/icons-vue'
import IconTooltip from '@/components/iconTooltip/index.vue'
import { t } from '@/i18n'
import { useLayoutStore } from '@/store/layout'
import type { BundleCommand, BundleTranscript } from '@/services/bundlePreview'
import BundleResponse from './bundleResponse'

const props = defineProps<{ transcript?: BundleTranscript }>()
const commands = computed(() => props.transcript?.commands.map(describeCommand))
const commandTimeFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, hourCycle: 'h23'
})
const runningCommand = computed(() => {
  const command = props.transcript?.commands.at(-1)
  return props.transcript?.status === 'generating' && !command?.exit ? command : undefined
})
const formatAction = computed(() => t(props.transcript?.pretty ? 'bundles.showRawOutput' : 'bundles.prettifyJson'))
const hasOutput = computed(() => Boolean(props.transcript?.commands.length || props.transcript?.detail))
const MIN_FONT_SIZE = 8
const MAX_FONT_SIZE = 28
const fontSize = computed(() => props.transcript?.fontSize ?? 11)
const fontActions = [
  { label: 'bundles.decreaseFontSize', icon: Minus, step: -1 },
  { label: 'bundles.increaseFontSize', icon: Plus, step: 1 }
] as const

function resizeOutputText(step: number): void {
  const { transcript } = props
  if (transcript) transcript.fontSize = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, transcript.fontSize + step))
}

function clearOutput(): void {
  const { transcript } = props
  if (!transcript) return
  transcript.commands.length = 0
  transcript.detail = ''
  if (transcript.status !== 'generating' && transcript.status !== 'waitingForChoices') transcript.status = undefined
}

function togglePrettify(): void {
  const { transcript } = props
  if (transcript) transcript.pretty = !transcript.pretty
}

function describeCommand(command: BundleCommand) {
  const { exit } = command
  const launchDate = new Date(command.launchedAt)
  const hasDiagnostics = command.responses.some(response => response.kind === 'stderr')
  let exitLabel = t('bundles.generating')
  let severity: 'is-success' | 'is-warning' | 'is-error' | undefined
  if (exit) {
    if (exit.signal) exitLabel = t('bundles.exitSignal', { signal: exit.signal })
    else if (exit.code === null) exitLabel = t('bundles.exitUnavailable')
    else exitLabel = t('bundles.exitCode', { code: exit.code })

    if (exit.signal || (exit.code !== 0 && !command.choiceRequired)) severity = 'is-error'
    else if (exit.code === 0) severity = hasDiagnostics ? 'is-warning' : 'is-success'
  }
  return {
    command, parts: commandParts(command.args), exitLabel, severity,
    launchTime: commandTimeFormat.format(launchDate), launchDateTime: launchDate.toISOString()
  }
}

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

const formatCommandPart = (arg: string): string => /^[\w./:=+~-]+$/.test(arg) ? arg : JSON.stringify(arg)

function commandParts(args: string[]): Array<{ text: string; style?: string }> {
  const parts: Array<{ text: string; style?: string }> = []
  for (const arg of args) {
    const display = formatCommandPart(arg)
    parts.push({ text: ' ' })
    if (arg.startsWith('-')) {
      const equals = display.indexOf('=')
      const start = display.startsWith('"') ? 1 : 0
      if (start) parts.push({ text: display[0] })
      parts.push({ text: display.slice(start, equals < 0 ? display.length : equals), style: 'bundle-command-option' })
      if (equals >= 0) parts.push({ text: display.slice(equals) })
    } else {
      parts.push({ text: display, style: arg.startsWith('[') ? 'bundle-command-reference' : undefined })
    }
  }
  return parts
}

watch(() => {
  const last = props.transcript?.commands.at(-1)
  const responses = last?.responses
  return [log.value, height.value, last, responses?.length, responses?.at(-1)?.text, last?.detail, props.transcript?.detail, props.transcript?.status]
}, () => {
  if (follow && log.value) log.value.scrollTop = log.value.scrollHeight
}, { flush: 'post' })
</script>

<style scoped>
.bundle-output {
  --bundle-history-luminance: max(0, calc((y + 0.05) / 4.6 - 0.05));
  --bundle-command-time-color: #00675e;
  flex: none;
  display: flex;
  flex-direction: column;
  color: var(--editorColor);
  background: var(--floatBgColor);
}

:global(body.dark .bundle-output) {
  --bundle-history-luminance: min(1, calc((y + 0.05) * 4.6 - 0.05));
  --bundle-command-time-color: #80cfc3;
}

.bundle-output-controls {
  position: relative;
  flex: 0 0 8px;
  display: flex;
  border-top: 1px solid var(--editorColor30);
}

.bundle-output-actions {
  position: absolute;
  inset-block-start: 100%;
  inset-inline-end: 12px;
  z-index: 1;
  display: flex;
}

.bundle-output-action {
  display: grid;
  place-items: center;
  inline-size: 24px;
  block-size: 24px;
  border-radius: 4px;
}

.bundle-output-action:hover:not(:disabled),
.bundle-output-action.is-active {
  background: var(--editorColor10);
}

.bundle-output-action.is-active {
  color: var(--themeColor);
}

.bundle-output-action:disabled {
  opacity: 0.35;
  cursor: default;
}

.bundle-output-format svg {
  inline-size: 14px;
  block-size: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
}

.bundle-output-resizer {
  flex: 1;
  position: relative;
  cursor: ns-resize;
  touch-action: none;
}

.bundle-output-resizer::after {
  position: absolute;
  inset: 50% auto auto 50%;
  width: 28px;
  height: 2px;
  border-radius: 1px;
  transform: translate(-50%, -50%);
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

.bundle-output-log {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 8px 12px;
  padding-inline-end: 136px;
  background: var(--editorBgColor);
  font: 12px ui-monospace, monospace;
  user-select: text;
}

.bundle-output-log :deep(pre) {
  --codeBlockBgColor: transparent;
  flex: 1;
  min-width: 0;
  margin: 0;
  background: transparent;
  font: inherit;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.bundle-process {
  border-inline-start: 2px solid var(--notificationInfoBg);
}

.bundle-process + .bundle-process {
  margin-block-start: 4px;
}

.bundle-command-output {
  margin-inline-start: 13px;
  padding-block-start: 4px;
}

.bundle-command {
  display: flex;
  gap: 8px;
  padding-inline: 8px;
  cursor: pointer;
  overflow-wrap: anywhere;
}

.bundle-command::before {
  content: '';
  flex: none;
  width: 5px;
  height: 5px;
  margin-block-start: 4px;
  border-block-start: 1px solid currentColor;
  border-inline-end: 1px solid currentColor;
  transform: rotate(45deg);
}

.bundle-process[open] > .bundle-command::before {
  transform: rotate(135deg);
}

.bundle-command:focus-visible {
  outline: 1px solid var(--themeColor);
  outline-offset: -1px;
}

.bundle-command code {
  min-width: 0;
  padding-block: 0;
  color: inherit;
  font: inherit;
  white-space: pre-wrap;
}

.bundle-command-time {
  white-space: nowrap;
}

@media (prefers-contrast: no-preference) {
  .bundle-command-time {
    color: var(--bundle-command-time-color);
  }
}

.bundle-command-executable {
  font-weight: 500;
}

.bundle-command-option {
  color: color-mix(in srgb, var(--editorColor), var(--themeColor) 30%);
}

@media (prefers-contrast: no-preference) {
  .bundle-process:not(:last-of-type) > .bundle-command:not(:focus-visible) {
    /* XYZ Y is relative luminance. Use a neutral gray at 4.6:1 against the log background. */
    color: color(
      from var(--editorBgColor) xyz-d65
      calc(0.95047 * var(--bundle-history-luminance))
      var(--bundle-history-luminance)
      calc(1.08883 * var(--bundle-history-luminance))
    );

    & .bundle-command-option {
      color: inherit;
    }
  }
}

.bundle-command-reference {
  font-style: italic;
}

.bundle-command-progress {
  display: block;
}

.bundle-output-progress {
  padding-inline-start: 23px;
}

.bundle-command-progress > span::before {
  content: '.';
}

@media (prefers-reduced-motion: no-preference) {
  .bundle-command-progress > span {
    animation: bundle-command-pulse 1.2s ease-in-out infinite;
  }

  .bundle-command-progress > span:nth-child(2) {
    animation-delay: 160ms;
  }

  .bundle-command-progress > span:nth-child(3) {
    animation-delay: 320ms;
  }
}

@keyframes bundle-command-pulse {
  0%, 65%, 100% { opacity: 0.35; }
  30% { opacity: 1; }
}

.bundle-response {
  padding-inline: 8px;
}

.bundle-output-block {
  display: flex;
  align-items: flex-start;
  gap: 4px;
}

.bundle-output-block :deep(.bundle-output-copy) {
  flex: none;
  inline-size: 20px;
  block-size: 18px;
  border-radius: 3px;
}

.bundle-output-block :deep(.bundle-output-copy:hover) {
  background: var(--editorColor10);
}

.bundle-output-block :deep(.bundle-output-copy svg) {
  inline-size: 14px;
  block-size: 14px;
}

.bundle-response :deep(pre),
.bundle-output-log .bundle-output-detail {
  font-size: var(--bundle-output-font-size);
}

.bundle-response.stderr :deep(pre) {
  font-style: italic;
}

.bundle-process.is-success {
  border-inline-start-color: #2e9e58;
}

.bundle-process.is-warning {
  border-inline-start-color: var(--notificationWarningBg);
}

.bundle-process.is-error {
  border-inline-start-color: var(--notificationErrorBg);
}

.bundle-output-detail {
  padding: 6px 8px;
  border-top: 1px solid var(--editorColor10);
}

.bundle-command-output > .bundle-output-detail {
  padding-block: 0;
}
</style>
