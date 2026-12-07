import { computed, defineComponent, h, shallowRef, type ButtonHTMLAttributes } from 'vue'
import prism, { loadLanguage } from '@muyajs/core/utils/prism/index'
import IconTooltip from '@/components/iconTooltip/index.vue'
import { t } from '@/i18n'
import { renderSyntaxToken } from '@/util/prismTokens'

const jsonGrammar = shallowRef(prism.languages.json)
let jsonLoading: Promise<void> | undefined
const MAX_INDENT_SPACES = 80
const MIN_FONT_SIZE = 8
const MAX_FONT_SIZE = 28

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

function responseButton(label: string, path: string, attrs: ButtonHTMLAttributes, tooltip = label) {
  return h(IconTooltip, { content: tooltip, placement: 'top-end' }, {
    default: () => h('button', {
      ...attrs,
      type: 'button',
      class: 'plain-button bundle-response-button',
      'aria-label': label
    }, [h('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, [h('path', { d: path })])])
  })
}

export default defineComponent({
  props: {
    content: { type: String, required: true },
    fontSize: { type: Number, default: 11 },
    pretty: { type: Boolean, default: false }
  },
  emits: {
    'update:fontSize': (size: number) => Number.isInteger(size) && size >= MIN_FONT_SIZE && size <= MAX_FONT_SIZE,
    'update:pretty': (pretty: boolean) => typeof pretty === 'boolean'
  },
  setup(props, { emit }) {
    if (!jsonGrammar.value) {
      jsonLoading ??= loadLanguage('json').then(() => {
        jsonGrammar.value = prism.languages.json
      }).catch(() => {
        // The output stays readable as plain text if the grammar is unavailable.
      })
    }

    const parts = computed(() => {
      if (isJson(props.content)) return [{ source: props.content, json: true }]
      // pf can interleave line-delimited JSON diagnostics with plain text.
      return props.content.split(/(?<=\n)/).map(source => ({ source, json: isJson(source) }))
    })
    const canPrettify = computed(() => parts.value.some(part => part.json))
    const formatLabel = computed(() => t('bundles.prettifyJson'))
    const content = computed(() => parts.value.flatMap(({ source, json }) => {
      const grammar = jsonGrammar.value
      if (!json) return [source]
      const text = props.pretty ? indentJson(source) : source
      return grammar ? prism.tokenize(text, grammar).map(token => renderSyntaxToken(token)) : [text]
    }))
    return () => h('div', { style: { '--bundle-response-font-size': props.fontSize + 'px' } }, [
      h('pre', content.value),
      h('div', { class: 'bundle-response-tools' }, [
        responseButton(t('bundles.decreaseFontSize'), 'M3.5 8h9', {
          disabled: props.fontSize <= MIN_FONT_SIZE,
          onClick: () => emit('update:fontSize', props.fontSize - 1)
        }),
        responseButton(t('bundles.increaseFontSize'), 'M3.5 8h9M8 3.5v9', {
          disabled: props.fontSize >= MAX_FONT_SIZE,
          onClick: () => emit('update:fontSize', props.fontSize + 1)
        }),
        canPrettify.value ? responseButton(formatLabel.value, 'M2.5 3.5h11M5.5 6.5h8M5.5 9.5h6M2.5 12.5h11', {
          'aria-pressed': props.pretty,
          onClick: () => emit('update:pretty', !props.pretty)
        }, props.pretty ? t('bundles.showRawOutput') : formatLabel.value) : null
      ])
    ])
  }
})
