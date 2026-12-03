import { computed, defineComponent, h, shallowRef, watchEffect, type VNode, type VNodeChild } from 'vue'
import prism, { loadLanguage } from '@muyajs/core/utils/prism/index'
import { configPathValues, type ConfigPathValue, type SyntaxToken } from './configPathValues'

const languageForPath = (pathname: string): string | undefined => {
  const extension = /\.(json|ya?ml|toml)$/i.exec(pathname)?.[1].toLowerCase()
  return extension === 'yml' ? 'yaml' : extension
}

const renderToken = (token: SyntaxToken, slice?: string): string | VNode => {
  if (typeof token === 'string') return slice ?? token
  const { content } = token
  return h(
    'span',
    { class: ['token', token.type, token.alias] },
    slice ?? (Array.isArray(content) ? content.map(part => renderToken(part)) : renderToken(content))
  )
}

const renderCode = (
  source: string, tokens: SyntaxToken[], paths: ConfigPathValue[],
  renderPath: (value: string, children: VNodeChild[]) => VNode
): VNodeChild[] => {
  let index = 0
  let offset = 0
  let tokenStart = 0
  const renderTo = (end: number): VNodeChild[] => {
    const children: VNodeChild[] = []
    while (offset < end && index < tokens.length) {
      const token = tokens[index]
      const tokenEnd = tokenStart + token.length
      const next = Math.min(tokenEnd, end)
      const piece = offset === tokenStart && next === tokenEnd ? undefined : source.slice(offset, next)
      children.push(renderToken(token, piece))
      offset = next
      if (offset === tokenEnd) {
        tokenStart = offset
        index += 1
      }
    }
    return children
  }
  const children: VNodeChild[] = []
  for (const path of paths) {
    children.push(renderTo(path.start), renderPath(path.value, renderTo(path.end)))
  }
  children.push(renderTo(source.length))
  return children
}

export default defineComponent({
  props: {
    pathname: { type: String, required: true },
    content: { type: String, required: true }
  },
  emits: ['path-hover', 'path-leave'],
  setup(props, { emit }) {
    const language = computed(() => languageForPath(props.pathname))
    const tokens = shallowRef<SyntaxToken[]>()
    const paths = shallowRef<ConfigPathValue[]>([])

    watchEffect((onCleanup) => {
      const lang = language.value
      const content = props.content
      tokens.value = undefined
      paths.value = []
      if (!lang) return

      let current = true
      onCleanup(() => { current = false })
      void loadLanguage(lang).then(() => {
        if (!current) return
        const grammar = prism.languages[lang]
        if (grammar) {
          tokens.value = prism.tokenize(content, grammar)
          paths.value = configPathValues(lang, content, tokens.value)
        }
      }).catch(() => {
        // Plain text stays readable if a grammar fails to load.
      })
    })

    const renderPath = (value: string, children: VNodeChild[]): VNode => h('span', {
      class: 'link-preview-path',
      onMouseenter: (event: MouseEvent) => emit('path-hover', value, event.currentTarget),
      onMouseleave: (event: MouseEvent) => emit('path-leave', event.currentTarget)
    }, children)

    return () => h('pre', [
      h(
        'code',
        { class: language.value ? `language-${language.value}` : undefined },
        tokens.value ? renderCode(props.content, tokens.value, paths.value, renderPath) : props.content
      )
    ])
  }
})
