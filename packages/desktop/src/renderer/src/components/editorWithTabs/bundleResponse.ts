import { computed, defineComponent, h, shallowRef } from 'vue'
import prism, { loadLanguage } from '@muyajs/core/utils/prism/index'
import { renderSyntaxToken } from '@/util/prismTokens'

const jsonGrammar = shallowRef(prism.languages.json)
let jsonLoading: Promise<void> | undefined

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

export default defineComponent({
  props: { content: { type: String, required: true } },
  setup(props) {
    if (!jsonGrammar.value) {
      jsonLoading ??= loadLanguage('json').then(() => {
        jsonGrammar.value = prism.languages.json
      }).catch(() => {
        // The output stays readable as plain text if the grammar is unavailable.
      })
    }

    const content = computed(() => {
      const grammar = jsonGrammar.value
      if (!grammar) return [props.content]
      const tokenize = (source: string) => prism.tokenize(source, grammar).map(token => renderSyntaxToken(token))
      if (isJson(props.content)) return tokenize(props.content)
      // pf emits one JSON diagnostic per line and can mix these with plain text.
      return props.content.split(/(?<=\n)/).flatMap(line => isJson(line) ? tokenize(line) : [line])
    })
    return () => h('pre', content.value)
  }
})
