<template>
  <el-dialog
    :model-value="true"
    :title="t('bundles.choose')"
    width="min(36rem, 95vw)"
    :close-on-click-modal="false"
    @update:model-value="close"
  >
    <form
      class="bundle-choices"
      @submit.prevent="submit"
    >
      <label
        v-for="(group, index) in groups"
        :key="index"
      >
        <span>{{ group.name || t('bundles.alternative') }}</span>
        <select
          v-model="answers[index]"
          required
        >
          <option
            disabled
            value=""
          >{{ t('bundles.select') }}</option>
          <option
            v-for="option in group.alternatives"
            :key="option.name"
            :value="option.name"
          >
            {{ option.name }} — {{ option.description }}
          </option>
        </select>
      </label>
      <div class="bundle-actions">
        <el-button @click="finish(null)">
          {{ t('common.cancel') }}
        </el-button>
        <el-button
          native-type="submit"
          type="primary"
          :disabled="answers.some(answer => !answer)"
        >
          {{ t('bundles.generate') }}
        </el-button>
      </div>
    </form>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { BundleChoice } from '@shared/types/bundles'

const props = defineProps<{ groups: BundleChoice[]; finish: (picks: string[] | null) => void }>()
const { t } = useI18n()
const answers = ref(props.groups.map(() => ''))
const close = (open: boolean): void => { if (!open) props.finish(null) }
const submit = (): void => { if (answers.value.every(Boolean)) props.finish([...answers.value]) }
</script>

<style scoped>
.bundle-choices, .bundle-choices label {
  display: grid;
  gap: 0.55rem;
}

.bundle-choices {
  gap: 1rem;
}

.bundle-choices select {
  width: 100%;
  padding: 0.45rem;
  color: inherit;
  background: var(--editorBgColor);
}

.bundle-actions {
  display: flex;
  justify-content: flex-end;
}
</style>
