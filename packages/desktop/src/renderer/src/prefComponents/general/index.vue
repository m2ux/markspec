<template>
  <div class="pref-general">
    <h4 v-if="!embedded">
      {{ t('preferences.general.title') }}
    </h4>
    <compound v-if="show('language')">
      <template #head>
        <h6 class="title">
          {{ t('preferences.general.language.title') }}
        </h6>
      </template>
      <template #children>
        <cur-select
          id="setting-language"
          :description="preferenceLabel('language')"
          :value="language"
          :options="getLanguageOptions()"
          :on-change="(value) => onSelectChange('language', value)"
        />
      </template>
    </compound>
    <compound v-if="show('opening')">
      <template #head>
        <h6 class="title">
          {{ t('preferences.general.openingMode') }}
        </h6>
      </template>
      <template #children>
        <cur-select
          id="setting-defaultOpenMode"
          :description="preferenceLabel('defaultOpenMode')"
          :notes="preferenceNotes('defaultOpenMode')"
          :value="defaultOpenMode"
          :options="[
            { label: t('readingMode.edit'), value: 'edit' },
            { label: t('readingMode.title'), value: 'read' }
          ]"
          :on-change="(value) => onSelectChange('defaultOpenMode', value)"
        />
      </template>
    </compound>
    <setting-row
      v-if="show('webPreviews') && persistedPreferences"
      id="setting-urlPreviewWhitelist"
      :description="preferenceLabel('urlPreviewWhitelist')"
      :notes="preferenceNotes('urlPreviewWhitelist')"
      wide
    >
      <template #default="{ descriptionId }">
        <el-input-tag
          ref="whitelistInput"
          :model-value="persistedPreferences.urlPreviewWhitelist"
          :aria-label="preferenceLabel('urlPreviewWhitelist')"
          :aria-describedby="descriptionId"
          :disabled="savingWhitelist"
          :readonly="whitelistEdit !== null"
          @update:model-value="saveWhitelist"
        >
          <template #tag="{ value, index }">
            <input
              v-if="whitelistEdit?.index === index"
              ref="whitelistEditInput"
              v-model="whitelistDraft"
              class="whitelist-entry-input"
              :aria-label="t('menu.edit.edit')"
              :aria-describedby="descriptionId"
              :disabled="savingWhitelist"
              @keydown.enter.stop="confirmWhitelistEdit"
              @keydown.esc.stop.prevent="closeWhitelistEdit"
            >
            <button
              v-else
              type="button"
              class="whitelist-entry-button"
              :title="t('menu.edit.edit')"
              :disabled="savingWhitelist"
              @click="startWhitelistEdit(index, value)"
            >
              {{ value }}
            </button>
          </template>
        </el-input-tag>
        <p
          v-if="whitelistError"
          class="notes"
          role="alert"
        >
          {{ t(whitelistError) }}
        </p>
      </template>
    </setting-row>
    <bool
      v-if="show('webPreviews') && persistedPreferences"
      id="setting-useGitHubCliForPreviews"
      :description="preferenceLabel('useGitHubCliForPreviews')"
      :notes="preferenceNotes('useGitHubCliForPreviews')"
      :bool="persistedPreferences.useGitHubCliForPreviews"
      :on-change="saveGitHubCli"
    />
    <bundle-output-setting
      v-if="show('bundles') && persistedPreferences"
      :value="persistedPreferences.bundleOutputRoot"
    />
    <pf-executable-setting
      v-if="show('bundles') && persistedPreferences"
      :value="persistedPreferences.pfExecutablePath"
    />
    <compound v-if="show('save')">
      <template #head>
        <h6 class="title">
          {{ t('preferences.general.autoSave.title') }}
        </h6>
      </template>
      <template #children>
        <bool
          id="setting-autoSave"
          :description="preferenceLabel('autoSave')"
          :bool="autoSave"
          :on-change="(value) => onSelectChange('autoSave', value)"
        />
        <range
          id="setting-autoSaveDelay"
          :description="preferenceLabel('autoSaveDelay')"
          :value="autoSaveDelay"
          :min="1000"
          :max="10000"
          unit="ms"
          :step="100"
          :on-change="(value) => onSelectChange('autoSaveDelay', value)"
        />
      </template>
    </compound>

    <compound v-if="show('windowAppearance') || show('windowOpening')">
      <template #head>
        <h6 class="title">
          {{ t('preferences.general.window.title') }}
        </h6>
      </template>
      <template #children>
        <cur-select
          v-if="!isMac && show('windowAppearance')"
          id="setting-titleBarStyle"
          :description="preferenceLabel('titleBarStyle')"
          :notes="preferenceNotes('titleBarStyle')"
          :value="titleBarStyle"
          :options="getTitleBarStyleOptions()"
          :on-change="(value) => onSelectChange('titleBarStyle', value)"
        />
        <bool
          v-if="show('windowAppearance')"
          id="setting-hideScrollbar"
          :description="preferenceLabel('hideScrollbar')"
          :bool="hideScrollbar"
          :on-change="(value) => onSelectChange('hideScrollbar', value)"
        />
        <bool
          v-if="show('windowOpening')"
          id="setting-openFilesInNewWindow"
          :description="preferenceLabel('openFilesInNewWindow')"
          :notes="preferenceNotes('openFilesInNewWindow')"
          :bool="openFilesInNewWindow"
          :on-change="(value) => onSelectChange('openFilesInNewWindow', value)"
        />
        <bool
          v-if="show('windowOpening')"
          id="setting-openFolderInNewWindow"
          :description="preferenceLabel('openFolderInNewWindow')"
          :notes="preferenceNotes('openFolderInNewWindow')"
          :bool="openFolderInNewWindow"
          :on-change="(value) => onSelectChange('openFolderInNewWindow', value)"
        />
        <cur-select
          v-if="show('windowAppearance')"
          id="setting-zoom"
          :description="preferenceLabel('zoom')"
          :value="zoom"
          :options="zoomOptions"
          :on-change="(value) => onSelectChange('zoom', value)"
        />
      </template>
    </compound>

    <compound v-if="show('navigation')">
      <template #head>
        <h6 class="title">
          {{ t('preferences.general.sidebar.title') }}
        </h6>
      </template>
      <template #children>
        <cur-select
          id="setting-tocPosition"
          :description="preferenceLabel('tocPosition')"
          :value="tocPosition"
          :options="[
            { label: t('preferences.general.sidebar.tocLeft'), value: 'left' },
            { label: t('preferences.general.sidebar.tocRight'), value: 'right' }
          ]"
          :on-change="(value) => onSelectChange('tocPosition', value)"
        />
        <cur-select
          id="setting-sideBarPosition"
          :description="preferenceLabel('sideBarPosition')"
          :value="sideBarPosition"
          :options="[
            { label: t('preferences.general.sidebar.tocLeft'), value: 'left' },
            { label: t('preferences.general.sidebar.tocRight'), value: 'right' }
          ]"
          :on-change="(value) => onSelectChange('sideBarPosition', value)"
        />
        <bool
          id="setting-wordWrapInToc"
          :description="preferenceLabel('wordWrapInToc')"
          :bool="wordWrapInToc"
          :on-change="(value) => onSelectChange('wordWrapInToc', value)"
        />
        <bool
          id="setting-autoRevealInSidebar"
          :description="preferenceLabel('autoRevealInSidebar')"
          :bool="autoRevealInSidebar"
          :on-change="(value) => onSelectChange('autoRevealInSidebar', value)"
        />
        <bool
          id="setting-openFilesInPreviewMode"
          :description="preferenceLabel('openFilesInPreviewMode')"
          :bool="openFilesInPreviewMode"
          :on-change="(value) => onSelectChange('openFilesInPreviewMode', value)"
        />

        <exclude-patterns
          v-if="persistedPreferences"
          id="setting-treePathExcludePatterns"
          :value="persistedPreferences.treePathExcludePatterns"
          :update="updateExcludePatterns"
          @persisted="acceptPreferences"
        />

        <cur-select
          id="setting-fileSortBy"
          :description="preferenceLabel('fileSortBy')"
          :value="fileSortBy"
          :options="getFileSortByOptions()"
          :on-change="(value) => onSelectChange('fileSortBy', value)"
        />
        <cur-select
          id="setting-fileSortOrder"
          :description="preferenceLabel('fileSortOrder')"
          :value="fileSortOrder"
          :options="getFileSortOrderOptions(String(fileSortBy))"
          :on-change="(value) => onSelectChange('fileSortOrder', value)"
        />
      </template>
    </compound>

    <recovery-settings
      v-if="show('recovery') && persistedPreferences"
      :value="persistedPreferences"
      :update="updateRecoveryPreferences"
      :choose-directory="chooseRecoveryDirectory"
      @persisted="acceptPreferences"
    />
    <!-- Keep status readable independently of the disabled conversion switch. -->
    <compound v-if="show('pandoc')">
      <template #head>
        <h6 class="title">
          {{ t('preferences.general.pandoc.title') }}
        </h6>
      </template>
      <template #children>
        <bool
          id="setting-showPandocConvert"
          :description="preferenceLabel('showPandocConvert')"
          :detailed-description="t('preferences.general.pandoc.detailedDescription')"
          :bool="showPandocConvert"
          :disable="pandocDisabled"
          :on-change="(value) => onSelectChange('showPandocConvert', value)"
        />
        <command-detection
          :state="pandocDetectionState"
          :message="pandocStatus"
          @check="probePandoc"
        />
      </template>
    </compound>
  </div>
</template>

<script setup lang="ts">
import { preferenceLabel, preferenceNotes } from '@/prefComponents/registry'

import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import type { InputTagInstance } from 'element-plus'
import RecoverySettings from './recoverySettings.vue'
import BundleOutputSetting from './bundleOutputSetting.vue'
import PfExecutableSetting from './pfExecutableSetting.vue'
import ExcludePatterns from './excludePatterns.vue'
import type { UserPreferences, RecoveryPreferences } from '@shared/types/preferences'
import { webPreviewRule } from '@shared/types/linkPreview'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { usePreferencesStore } from '@/store/preferences'
import type { PreferencesState } from '@/store/preferences'
import Compound from '../common/compound/index.vue'
import CommandDetection from '../common/commandDetection.vue'
import type { CommandDetectionState } from '../common/types'
import Range from '../common/range/index.vue'
import CurSelect from '../common/select/index.vue'
import Bool from '../common/bool/index.vue'
import SettingRow from '../common/settingRow.vue'
import { pandocSwitchState } from './pandoc'
import type { PandocCommandInfo } from '@shared/types/pandoc'
import { isMac } from '@/util'

import {
  getTitleBarStyleOptions,
  zoomOptions,
  getFileSortByOptions,
  getFileSortOrderOptions,
  getLanguageOptions
} from './config'

const props = withDefaults(defineProps<{ groups?: readonly string[]; embedded?: boolean }>(), {
  groups: () => ['all'],
  embedded: false
})
const show = (group: string): boolean => props.groups.includes('all') || props.groups.includes(group)

const { t } = useI18n()
const preferenceStore = usePreferencesStore()
const persistedPreferences = ref<UserPreferences | null>(null)
const acceptPreferences = (preferences: UserPreferences): void => {
  persistedPreferences.value = preferences
  preferenceStore.SET_USER_PREFERENCE({ ...preferences })
}
const updateRecoveryPreferences = (patch: Partial<RecoveryPreferences>) => window.electron.ipcRenderer.invoke('mt::preferences::update', patch)
const updateExcludePatterns = (patch: Pick<UserPreferences, 'treePathExcludePatterns'>) => window.electron.ipcRenderer.invoke('mt::preferences::update', patch)
const chooseRecoveryDirectory = () => window.electron.ipcRenderer.invoke('mt::preferences::choose-directory')
const saveGitHubCli = (value: boolean): void => {
  void window.electron.ipcRenderer.invoke('mt::preferences::update', { useGitHubCliForPreviews: value })
}
let stopPreferences: (() => void) | undefined
onUnmounted(() => stopPreferences?.())

const savingWhitelist = ref(false)
const whitelistError = ref('')
const whitelistInput = ref<InputTagInstance | null>(null)
const whitelistEditInput = ref<HTMLInputElement | null>(null)
const whitelistEdit = ref<{ index: number; original: string } | null>(null)
const whitelistDraft = ref('')

const startWhitelistEdit = async(index: number, value: string): Promise<void> => {
  whitelistError.value = ''
  whitelistEdit.value = { index, original: value }
  whitelistDraft.value = value
  await nextTick()
  whitelistEditInput.value?.focus()
  whitelistEditInput.value?.select()
}

const closeWhitelistEdit = (): void => {
  whitelistEdit.value = null
  whitelistError.value = ''
  void nextTick(() => whitelistInput.value?.focus())
}

const saveWhitelist = async(value: string[] | undefined, editedUrl?: string): Promise<void> => {
  if (savingWhitelist.value || !persistedPreferences.value || (whitelistEdit.value && editedUrl === undefined)) return
  const list = [...(value ?? [])]
  const entry = editedUrl ?? (list.length > persistedPreferences.value.urlPreviewWhitelist.length ? list.at(-1) : undefined)
  whitelistError.value = ''
  if (entry !== undefined && !webPreviewRule(entry)) {
    whitelistError.value = 'preferences.general.webPreviews.invalidUrl'
    return
  }
  savingWhitelist.value = true
  try {
    const result = await window.electron.ipcRenderer.invoke('mt::preferences::update', { urlPreviewWhitelist: list })
    if (result.status === 'persisted') {
      acceptPreferences(result.preferences)
      if (whitelistEdit.value) closeWhitelistEdit()
    } else {
      whitelistError.value = 'preferences.general.webPreviews.saveError'
    }
  } catch {
    whitelistError.value = 'preferences.general.webPreviews.saveError'
  } finally {
    savingWhitelist.value = false
  }
}

const confirmWhitelistEdit = (event: KeyboardEvent): void => {
  if (event.isComposing) return
  event.preventDefault()
  const edit = whitelistEdit.value
  const list = persistedPreferences.value?.urlPreviewWhitelist
  if (!edit || !list || savingWhitelist.value) return
  const draft = whitelistDraft.value.trim()
  if (list[edit.index] !== edit.original || draft === edit.original) {
    closeWhitelistEdit()
    return
  }
  const next = [...list]
  next[edit.index] = draft
  void saveWhitelist(next, draft)
}

const {
  defaultOpenMode,
  autoSave,
  autoSaveDelay,
  titleBarStyle,
  openFilesInNewWindow,
  openFolderInNewWindow,
  zoom,
  hideScrollbar,
  wordWrapInToc,
  tocPosition,
  sideBarPosition,
  fileSortBy,
  fileSortOrder,
  language,
  autoRevealInSidebar,
  openFilesInPreviewMode,
  showPandocConvert
} = storeToRefs(preferenceStore)

const pandocProbe = ref<PandocCommandInfo | null>(null)
const isProbing = ref(false)
const probeFailed = ref(false)
const pandocDetectionState = computed<CommandDetectionState>(() => {
  if (isProbing.value || !pandocProbe.value) return 'checking'
  if (probeFailed.value) return 'failed'
  return pandocProbe.value.command ? 'found' : 'not-found'
})

const pandocSwitch = computed(() => pandocSwitchState(pandocProbe.value, showPandocConvert.value))

const pandocStatus = computed<string>(() => {
  if (probeFailed.value) return t('preferences.commandDetection.failed')
  const { note, path } = pandocSwitch.value
  if (!note) return ''
  return path ? t(note, { path }) : t(note)
})

const pandocDisabled = computed<boolean>(() => pandocSwitch.value.disabled)

const probePandoc = async (): Promise<void> => {
  if (isProbing.value) return
  isProbing.value = true
  probeFailed.value = false
  try {
    pandocProbe.value = await window.electron.ipcRenderer.invoke('mt::pandoc::command')
  } catch {
    probeFailed.value = true
    pandocProbe.value = { command: null }
  } finally {
    isProbing.value = false
  }
}

onMounted(async () => {
  if (show('recovery') || show('navigation') || show('webPreviews') || show('bundles')) {
    acceptPreferences(await window.electron.ipcRenderer.invoke('mt::preferences::get'))
    stopPreferences = window.electron.ipcRenderer.on('mt::preferences::changed', (_event, preferences) => acceptPreferences(preferences))
  }
  if (show('pandoc')) await probePandoc()
})

const onSelectChange = (type: keyof PreferencesState, value: unknown): void => {
  preferenceStore.SET_SINGLE_PREFERENCE({ type, value })
}

</script>

<style scoped>
#setting-urlPreviewWhitelist :deep(.el-input-tag) {
  --el-fill-color-blank: transparent;
  --el-fill-color-light: var(--editorColor04);
  --el-border-color: var(--editorColor10);
  --el-border-color-hover: var(--editorColor30);
  --el-disabled-border-color: var(--editorColor10);
  --el-color-primary: var(--themeColor);
  --el-text-color-regular: var(--editorColor);
  --el-text-color-placeholder: var(--editorColor30);
}
#setting-urlPreviewWhitelist :deep(.el-tag) {
  --el-tag-bg-color: var(--editorColor04);
  --el-tag-border-color: var(--editorColor10);
  --el-tag-text-color: var(--editorColor);
  --el-tag-hover-color: var(--floatHoverColor);
}
#setting-urlPreviewWhitelist :deep(.el-tag__close:hover) {
  color: var(--editorColor);
}
.whitelist-entry-button,
.whitelist-entry-input {
  max-inline-size: 100%;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  font: inherit;
}
.whitelist-entry-button {
  cursor: text;
  overflow: hidden;
  text-overflow: ellipsis;
}
.whitelist-entry-input {
  inline-size: 30ch;
}
.whitelist-entry-button:focus-visible,
.whitelist-entry-input:focus-visible {
  outline: 1px solid var(--themeColor);
  outline-offset: -1px;
}
</style>
