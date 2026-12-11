<template>
  <setting-row
    id="setting-pfExecutablePath"
    :description="preferenceLabel('pfExecutablePath')"
    :notes="preferenceNotes('pfExecutablePath')"
    wide
  >
    <template #default="{ descriptionId }">
      <form
        class="pf-executable"
        @submit.prevent="save"
      >
        <el-input
          v-model="pathInput"
          :aria-label="preferenceLabel('pfExecutablePath')"
          :aria-describedby="descriptionId"
          :aria-invalid="!!error"
          :disabled="saving"
          @input="error = ''"
        />
        <el-button
          native-type="submit"
          :disabled="saving || pathInput === value"
        >
          {{ t('bundles.save') }}
        </el-button>
        <div
          v-if="error"
          class="notes"
          role="alert"
        >
          {{ t(error) }}
        </div>
      </form>
    </template>
  </setting-row>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { preferenceLabel, preferenceNotes } from '../registry'
import SettingRow from '../common/settingRow.vue'

const props = defineProps<{ value: string }>()
const { t } = useI18n()
const pathInput = ref(props.value)
const error = ref('')
const saving = ref(false)

watch(() => props.value, value => { pathInput.value = value })

const save = async(): Promise<void> => {
  if (saving.value) return
  const path = pathInput.value.trim()
  error.value = ''
  saving.value = true
  try {
    if (path) {
      const executable = window.path.isAbsolute(path) && await window.fileUtils.isExecutable(path)
      if (!executable) {
        error.value = 'bundles.invalidExecutable'
        return
      }
    }
    const result = await window.electron.ipcRenderer.invoke('mt::preferences::update', { pfExecutablePath: path })
    if (result.status === 'persisted') pathInput.value = result.preferences.pfExecutablePath
    else error.value = 'bundles.executableSaveFailed'
  } catch {
    error.value = 'bundles.executableSaveFailed'
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.pf-executable {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.4rem;
}

.pf-executable .notes {
  grid-column: 1 / -1;
}
</style>
