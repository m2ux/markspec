import { computed, defineComponent, h, shallowRef, watchEffect, type VNode } from 'vue'
import prism, { loadLanguage } from '@muyajs/core/utils/prism/index'

type SyntaxToken = ReturnType<typeof prism.tokenize>[number]

const languageForPath = (pathname: string): string | undefined => {
  const extension = /\.(json|ya?ml|toml)$/i.exec(pathname)?.[1].toLowerCase()
  return extension === 'yml' ? 'yaml' : extension
}

const renderToken = (token: SyntaxToken): string | VNode => {
  if (typeof token === 'string') return token
  const { content } = token
  return h(
    'span',
    { class: ['token', token.type, token.alias] },
    Array.isArray(content) ? content.map(renderToken) : renderToken(content)
  )
}

export default defineComponent({
  props: {
    pathname: { type: String, required: true },
    content: { type: String, required: true }
  },
  setup(props) {
    const language = computed(() => languageForPath(props.pathname))
    const tokens = shallowRef<SyntaxToken[]>()

    watchEffect((onCleanup) => {
      const lang = language.value
      const content = props.content
      tokens.value = undefined
      if (!lang) return

      let current = true
      onCleanup(() => { current = false })
      void loadLanguage(lang).then(() => {
        if (!current) return
        const grammar = prism.languages[lang]
        if (grammar) tokens.value = prism.tokenize(content, grammar)
      }).catch(() => {
        // Plain text stays readable if a grammar fails to load.
      })
    })

    return () => h('pre', [
      h(
        'code',
        { class: language.value ? `language-${language.value}` : undefined },
        tokens.value?.map(renderToken) ?? props.content
      )
    ])
  }
})
