<template>
  <section
    class="bundle-output"
    aria-labelledby="bundle-output-title"
  >
    <header class="bundle-output-header">
      <h2 id="bundle-output-title">
        {{ t('bundles.outputPanel') }}
      </h2>
      <span
        v-if="transcript"
        role="status"
      >{{ t('bundles.' + transcript.status) }}</span>
      <button
        type="button"
        class="plain-button bundle-output-close"
        :aria-label="t('bundles.hideOutput')"
        @click="$emit('hide')"
      >
        <el-icon><Close /></el-icon>
      </button>
    </header>
    <div
      ref="log"
      class="bundle-output-log"
      role="log"
      aria-live="off"
      aria-labelledby="bundle-output-title"
      tabindex="0"
      @scroll="onScroll"
    >
      <div
        v-if="!transcript"
        class="bundle-output-meta"
      >
        {{ t('bundles.noOutput') }}
      </div>
      <template
        v-for="(entry, index) in transcript?.events"
        :key="index"
      >
        <div
          v-if="entry.kind === 'command'"
          class="bundle-command"
        >
          <div class="bundle-output-meta">
            {{ t('bundles.workingDirectory') }} · {{ entry.cwd }}
          </div>
          <pre>{{ formatCommand(entry.executable, entry.args) }}</pre>
        </div>
        <div
          v-else-if="entry.kind === 'stdout' || entry.kind === 'stderr'"
          class="bundle-response"
          :class="entry.kind"
        >
          <div class="bundle-output-meta">
            pf {{ entry.kind }}
          </div>
          <pre>{{ entry.text }}</pre>
        </div>
        <div
          v-else-if="entry.kind === 'exit'"
          class="bundle-output-meta bundle-exit"
        >
          {{ entry.signal ? t('bundles.exitSignal', { signal: entry.signal })
            : entry.code === null ? t('bundles.exitUnavailable')
              : t('bundles.exitCode', { code: entry.code }) }}
        </div>
      </template>
      <pre
        v-if="transcript?.detail"
        class="bundle-output-detail"
      >{{ transcript.detail }}</pre>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { Close } from '@element-plus/icons-vue'
import { t } from '@/i18n'
import type { BundleTranscript } from '@/services/bundlePreview'

const props = defineProps<{ transcript: BundleTranscript | null }>()
defineEmits<{ hide: [] }>()
const log = ref<HTMLElement | null>(null)
let follow = true

function onScroll(): void {
  const element = log.value
  if (element) follow = element.scrollTop + element.clientHeight >= element.scrollHeight - 4
}

function formatCommand(executable: string, args: string[]): string {
  return [executable, ...args].map(arg => /^[\w./:=+~-]+$/.test(arg) ? arg : JSON.stringify(arg)).join(' ')
}

watch(() => {
  const last = props.transcript?.events.at(-1)
  return [log.value, props.transcript?.events.length, last && 'text' in last ? last.text : '', props.transcript?.detail]
}, () => {
  if (follow && log.value) log.value.scrollTop = log.value.scrollHeight
}, { flush: 'post' })
</script>

<style scoped>
.bundle-output {
  flex: none;
  color: var(--editorColor);
  background: var(--floatBgColor);
  border-top: 1px solid var(--floatBorderColor);
}

.bundle-output-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 12px;
  font-size: 12px;
}

.bundle-output-header h2 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}

.bundle-output-header span,
.bundle-output-meta {
  color: var(--editorColor80);
}

.bundle-output-close {
  display: grid;
  min-width: 28px;
  min-height: 28px;
  margin-inline-start: auto;
  place-items: center;
}

.bundle-output-log {
  height: min(13rem, 28vh);
  overflow: auto;
  padding: 8px 12px;
  border-top: 1px solid var(--editorColor10);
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
  border-color: var(--notificationErrorBg);
}

.bundle-exit {
  padding: 4px 8px 8px;
}

.bundle-output-detail {
  padding: 6px 8px;
  border-top: 1px solid var(--editorColor10);
}
</style>
