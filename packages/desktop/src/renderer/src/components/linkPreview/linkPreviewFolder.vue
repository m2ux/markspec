<template>
  <ul
    v-if="entries.length"
    class="folder-preview"
  >
    <li
      v-for="entry in entries"
      :key="entry.name"
      class="folder-preview-entry"
      @mouseenter="emit('entry-hover', entry.name, $event.currentTarget as HTMLElement)"
      @mouseleave="emit('entry-leave', $event.currentTarget as HTMLElement)"
    >
      <Folder
        v-if="entry.isDirectory"
        class="folder-preview-icon"
        aria-hidden="true"
      />
      <file-icon
        v-else
        :name="entry.name"
        aria-hidden="true"
      />
      <a
        v-if="entry.href"
        :href="entry.href"
        @click.prevent="emit('entry-click', entry.href)"
      >{{ entry.name }}</a>
      <span v-else>{{ entry.name }}</span>
    </li>
  </ul>
  <p
    v-else
    class="folder-preview-empty"
  >
    {{ t('linkPreview.emptyFolder') }}
  </p>
</template>

<script setup lang="ts">
import { Folder } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import type { FolderPreviewEntry } from '@shared/types/linkPreview'
import FileIcon from '@/components/sideBar/icon.vue'

defineProps<{ entries: FolderPreviewEntry[] }>()
const emit = defineEmits<{
  'entry-hover': [name: string, element: HTMLElement]
  'entry-leave': [element: HTMLElement]
  'entry-click': [href: string]
}>()
const { t } = useI18n()
</script>

<style scoped>
.folder-preview {
  margin: 0;
  padding: 4px 0;
  list-style: none;
}
.folder-preview-entry {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  font-size: 13px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.folder-preview-entry:hover {
  background: var(--editorColor04);
}
.folder-preview-entry > a {
  color: inherit;
  text-decoration: none;
}
.folder-preview-icon {
  flex: none;
  width: 16px;
  height: 16px;
  margin-right: 5px;
  color: var(--themeColor);
}
.folder-preview-empty {
  margin: 0;
  padding: 8px 12px;
  color: var(--editorColor50);
}
</style>
