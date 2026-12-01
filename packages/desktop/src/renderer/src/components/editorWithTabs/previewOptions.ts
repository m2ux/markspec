import { computed, type ComputedRef } from 'vue'
import type { IMuyaOptions } from '@muyajs/core'
import { DEFAULT_CODE_FONT_FAMILY, DEFAULT_EDITOR_FONT_FAMILY } from '@/config'
import { usePreferencesStore } from '@/store/preferences'
import { getMuyaLocale } from '@/util/muyaLocale'
import { isDarkThemeId, resolveMermaidTheme } from 'common/theme'

const withDefault = (family: string, fallback: string): string =>
  family ? `${family}, ${fallback}` : fallback

/** Rendering options mirrored from the editor; a change rebuilds the preview. */
export const usePreviewRenderOptions = (): ComputedRef<Partial<IMuyaOptions>> => {
  const preferencesStore = usePreferencesStore()
  return computed<Partial<IMuyaOptions>>(() => {
    const p = preferencesStore
    return {
      readOnly: true,
      locale: getMuyaLocale(p.language),
      fontSize: p.fontSize,
      lineHeight: p.lineHeight,
      editorFontFamily: withDefault(p.editorFontFamily, DEFAULT_EDITOR_FONT_FAMILY),
      codeFontSize: p.codeFontSize,
      codeFontFamily: withDefault(p.codeFontFamily, DEFAULT_CODE_FONT_FAMILY),
      wrapCodeBlocks: p.wrapCodeBlocks,
      codeBlockLineNumbers: p.codeBlockLineNumbers,
      frontmatterType: p.frontmatterType,
      frontmatterCollapsed: p.frontmatterCollapsed,
      cjkEmphasis: p.cjkEmphasis,
      superSubScript: p.superSubScript,
      footnote: p.footnote,
      texMathDollars: p.texMathDollars,
      texMathGfm: p.texMathGfm,
      texMathSingleBackslash: p.texMathSingleBackslash,
      texMathDoubleBackslash: p.texMathDoubleBackslash,
      fancyLists: p.fancyLists,
      highlightSyntax: p.highlightSyntax,
      inlineDiff: p.inlineDiff,
      multilineBlockquote: p.multilineBlockquote,
      githubAlerts: p.githubAlerts,
      disableHtml: !p.isHtmlEnabled,
      softNewlineAsSpace: p.softNewlineAsSpace,
      sequenceTheme: p.sequenceTheme as IMuyaOptions['sequenceTheme'],
      plantumlServer: p.plantumlServer,
      spellcheckEnabled: false,
      hideQuickInsertHint: true,
      mermaidTheme: resolveMermaidTheme(p.theme, p.mermaidLightTheme, p.mermaidDarkTheme),
      vegaTheme: isDarkThemeId(p.theme) ? 'dark' : 'latimes'
    }
  })
}
