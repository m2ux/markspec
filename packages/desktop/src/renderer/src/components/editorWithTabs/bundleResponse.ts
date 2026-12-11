import { computed, defineComponent, h, onBeforeUnmount, ref, shallowRef } from 'vue'
import { Check, DocumentCopy } from '@element-plus/icons-vue'
import prism, { loadLanguage } from '@muyajs/core/utils/prism/index'
import { t } from '@/i18n'
import notice from '@/services/notification'
import { renderSyntaxToken } from '@/util/prismTokens'

const jsonGrammar = shallowRef(prism.languages.json)
let jsonLoading: Promise<void> | undefined
const MAX_INDENT_SPACES = 80

function isJson(source: string): boolean {
  const first = source.trimStart()[0]
  if (first !== '{' && first !== '[') return false
  try {
    JSON.parse(source)
    return true
  } catch {
    return false
  }
}

function indentJson(source: string): string {
  // Keep the original string and number tokens, including values outside JS integer precision.
  const tokens = source.match(/"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g) ?? []
  let depth = 0
  let previous = ''
  const formatted: string[] = []
  for (const token of tokens) {
    const closesContainer = token === '}' || token === ']'
    const followsOpening = previous === '{' || previous === '['
    if (closesContainer) depth--
    const needsLineBreak = closesContainer ? !followsOpening : followsOpening || previous === ','
    if (needsLineBreak) {
      formatted.push('\n', ' '.repeat(Math.min(depth * 2, MAX_INDENT_SPACES)))
    } else if (previous === ':') {
      formatted.push(' ')
    }
    formatted.push(token)
    if (token === '{' || token === '[') depth++
    previous = token
  }
  return formatted.join('') + source.slice(source.trimEnd().length)
}

export default defineComponent({
  props: {
    content: { type: String, required: true },
    pretty: { type: Boolean, default: false },
    plain: { type: Boolean, default: false }
  },
  setup(props) {
    if (!props.plain && !jsonGrammar.value) {
      jsonLoading ??= loadLanguage('json').then(() => {
        jsonGrammar.value = prism.languages.json
      }).catch(() => {
        // The output stays readable as plain text if the grammar is unavailable.
      })
    }

    const parts = computed(() => {
      if (props.plain) return [{ source: props.content, json: false }]
      if (isJson(props.content)) return [{ source: props.content, json: true }]
      // pf can interleave line-delimited JSON diagnostics with plain text.
      return props.content.split(/(?<=\n)/).map(source => ({ source, json: isJson(source) }))
    })
    const content = computed(() => parts.value.flatMap(({ source, json }) => {
      const grammar = jsonGrammar.value
      if (!json) return [source]
      const text = props.pretty ? indentJson(source) : source
      return grammar ? prism.tokenize(text, grammar).map(token => renderSyntaxToken(token)) : [text]
    }))
    const output = ref<HTMLPreElement>()
    const copied = ref(false)
    let reset: ReturnType<typeof setTimeout> | undefined
    onBeforeUnmount(() => clearTimeout(reset))

    async function copy(): Promise<void> {
      const text = output.value?.textContent
      if (!text) return
      const written = await window.electron.clipboard.writeText(text)
      clearTimeout(reset)
      copied.value = written
      if (written) reset = setTimeout(() => { copied.value = false }, 1500)
      else void notice.notify({ title: t('error.copyError'), type: 'error' })
    }

    return () => h('div', { class: 'bundle-output-block' }, [
      h('pre', { ref: output }, content.value),
      h('button', {
        type: 'button',
        class: 'plain-button bundle-output-copy',
        'aria-label': t('menu.edit.copy'),
        title: t('menu.edit.copy'),
        onClick: copy
      }, [h(copied.value ? Check : DocumentCopy, { 'aria-hidden': 'true' })])
    ])
  }
})
