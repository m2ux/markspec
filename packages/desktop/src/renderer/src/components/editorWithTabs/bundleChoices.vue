<template>
  <el-dialog
    class="bundle-choice-dialog"
    :model-value="true"
    :title="t('bundles.choose')"
    width="min(32rem, 95vw)"
    :close-on-click-modal="false"
    @update:model-value="close"
  >
    <form @submit.prevent="submit">
      <div class="bundle-fields">
        <div
          v-for="(group, index) in groups"
          :key="index"
          class="bundle-field"
        >
          <span class="bundle-label">{{ group.name || t('bundles.alternative') }}</span>
          <el-select
            v-model="answers[index]"
            :aria-label="group.name || t('bundles.alternative')"
            :placeholder="t('bundles.select')"
            :show-arrow="false"
            fit-input-width
            popper-class="pref-dropdown bundle-choice-options"
          >
            <el-option
              v-for="option in group.alternatives"
              :key="option.name"
              :label="option.name"
              :value="option.name"
            >
              <span class="bundle-option-name">{{ option.name }}</span>
              <span class="bundle-option-description">{{ option.description }}</span>
            </el-option>
          </el-select>
        </div>
      </div>
      <div class="bundle-actions">
        <button
          class="button"
          type="button"
          @click="finish(null)"
        >
          {{ t('common.cancel') }}
        </button>
        <button
          class="button-primary"
          type="submit"
          :disabled="answers.some(answer => !answer)"
        >
          {{ t('bundles.generate') }}
        </button>
      </div>
    </form>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { BundleChoice } from '@shared/types/bundles'
import '@/prefComponents/common/dropdownAppearance.css'

const props = defineProps<{ groups: BundleChoice[]; finish: (picks: string[] | null) => void }>()
const { t } = useI18n()
const answers = ref(props.groups.map(() => ''))
const close = (open: boolean): void => { if (!open) props.finish(null) }
const submit = (): void => { if (answers.value.every(Boolean)) props.finish([...answers.value]) }
</script>

<style>
.bundle-choice-dialog {
  color: var(--editorColor);
  --el-dialog-title-font-size: 16px;
  --el-text-color-primary: var(--editorColor);
  --el-text-color-regular: var(--editorColor);
  --el-text-color-placeholder: var(--editorColor80);
  --el-fill-color-blank: var(--inputBgColor);
  --el-border-color: var(--editorColor30);
  --el-border-color-hover: var(--editorColor50);
  --el-color-primary: var(--themeColor);
}

.bundle-choice-dialog .el-dialog__header {
  padding: 0 32px 12px 0;
}

.bundle-choice-dialog .el-dialog__title {
  font-weight: 600;
}

.bundle-choice-dialog .el-dialog__headerbtn {
  width: 32px;
  height: 28px;
}

.bundle-choice-options {
  --el-color-primary: var(--themeColor);
}

.bundle-choice-options li.el-select-dropdown__item {
  height: auto;
  padding: 6px 12px;
  line-height: 1.4;
  white-space: normal;
  overflow-wrap: anywhere;
}
</style>

<style scoped>
.bundle-fields {
  display: grid;
  gap: 14px;
  max-height: 50vh;
  overflow: auto;
  padding: 1px;
}

.bundle-field {
  display: grid;
  gap: 6px;
  min-width: 0;
}

.bundle-label {
  color: var(--editorColor);
  font-size: 13px;
}

.bundle-option-name,
.bundle-option-description {
  display: block;
}

.bundle-option-name {
  font-weight: 500;
}

.bundle-option-description {
  color: var(--editorColor80);
  font-size: 12px;
}

.bundle-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--editorColor10);
}
</style>
