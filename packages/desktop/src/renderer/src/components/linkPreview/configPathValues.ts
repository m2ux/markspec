import { parse as parseToml } from 'smol-toml'
import { isScalar, parseAllDocuments, visit } from 'yaml'
import type prism from '@muyajs/core/utils/prism/index'
import { isConfigFilePath } from '@shared/types/linkPreview'

export type SyntaxToken = ReturnType<typeof prism.tokenize>[number]

export interface ConfigPathValue {
  start: number
  end: number
  value: string
}

export const configPathValues = (language: string, source: string, tokens: SyntaxToken[]): ConfigPathValue[] => {
  const paths: ConfigPathValue[] = []
  const add = (value: unknown, start: number, end: number): void => {
    if (typeof value === 'string' && isConfigFilePath(value)) paths.push({ start, end, value })
  }
  if (language === 'yaml') {
    for (const document of parseAllDocuments(source)) {
      visit(document, {
        Node(key, node) {
          if (key === 'key') return visit.SKIP
          if (isScalar(node) && node.range) add(node.value, node.range[0], node.range[1])
        }
      })
    }
    return paths.sort((a, b) => a.start - b.start)
  }

  let start = 0
  for (const token of tokens) {
    const end = start + token.length
    if (typeof token !== 'string' && token.type === 'string') {
      const literal = source.slice(start, end)
      try {
        const value: unknown = language === 'json' ? JSON.parse(literal) : parseToml(`value = ${literal}`).value
        add(value, start, end)
      } catch {
        // The last visible line can end inside a string in a clipped preview.
      }
    }
    start = end
  }
  return paths
}
