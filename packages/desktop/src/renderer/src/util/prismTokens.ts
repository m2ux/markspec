import type prism from '@muyajs/core/utils/prism/index'
import { h, type VNode } from 'vue'

export type SyntaxToken = ReturnType<typeof prism.tokenize>[number]

export const renderSyntaxToken = (token: SyntaxToken, slice?: string): string | VNode => {
  if (typeof token === 'string') return slice ?? token
  const { content } = token
  return h(
    'span',
    { class: ['token', token.type, token.alias] },
    slice ?? (Array.isArray(content) ? content.map(part => renderSyntaxToken(part)) : renderSyntaxToken(content))
  )
}
