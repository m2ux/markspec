<template>
  <setting-row
    id="setting-bundleOutputRoot"
    :description="t('bundles.output')"
    :notes="t('bundles.pathNote')"
    wide
  >
    <template #default="{ descriptionId }">
      <form
        class="bundle-output"
        @submit.prevent="save(pathInput)"
      >
        <el-input
          v-model="pathInput"
          :placeholder="sample"
          :aria-label="t('bundles.output')"
          :aria-describedby="descriptionId"
          :disabled="saving"
          @input="error = ''"
        />
        <div class="bundle-output-actions">
          <el-button
            :disabled="saving"
            @click="choose"
          >
            {{ t('bundles.browse') }}
          </el-button>
          <el-button
            native-type="submit"
            :disabled="saving || pathInput === value"
          >
            {{ t('bundles.save') }}
          </el-button>
        </div>
        <div class="notes">
          <code
            v-for="token in BUNDLE_PATH_TOKENS"
            :key="token"
          >{{ '{' + token + '}' }}</code>
        </div>
        <div
          v-if="error"
          class="notes"
          role="alert"
        >
          {{ error }}
        </div>
      </form>
    </template>
  </setting-row>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { BUNDLE_PATH_TOKENS, expandBundlePath } from '@shared/types/bundles'
import SettingRow from '../common/settingRow.vue'

const props = defineProps<{ value: string }>()
const { t } = useI18n()
const pathInput = ref(props.value)
const error = ref('')
const saving = ref(false)
const sample = window.path.join(window.electron.paths.home ?? '/', 'MarkSpec Bundles', '{project}', '{link}', '{dateTime}')

watch(() => props.value, value => { pathInput.value = value })

const save = async(input: string): Promise<void> => {
  if (saving.value) return
  const value = input.trim()
  error.value = ''
  saving.value = true
  try {
    if (value) {
      const example = expandBundlePath(value, {
        project: 'project', sourceFolder: 'source', filename: 'file', link: 'link', date: '2026-12-07', dateTime: '2026-12-07_12-30-00'
      })
      if (!window.path.isAbsolute(example)) throw new Error(t('bundles.invalidPath'))
    }
    const result = await window.electron.ipcRenderer.invoke('mt::preferences::update', { bundleOutputRoot: value })
    if (result.status !== 'persisted') throw new Error(t('bundles.saveFailed'))
    pathInput.value = result.preferences.bundleOutputRoot
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason)
  } finally {
    saving.value = false
  }
}

const choose = async(): Promise<void> => {
  const folder = await window.electron.ipcRenderer.invoke('mt::preferences::choose-directory')
  if (folder !== null) await save(folder)
}
</script>

<style scoped>
.bundle-output {
  display: grid;
  gap: 0.4rem;
}

.bundle-output code {
  display: inline-block;
  margin-inline-end: 0.6rem;
}
</style>
