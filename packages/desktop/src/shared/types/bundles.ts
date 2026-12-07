export interface BundleLink {
  source: string | null
  href: string
  title: string
  label: string
  origin: BundleOrigin
}

export interface BundleOrigin {
  root: string | null
  pane: number
  startedAt?: number
}

export interface BundleChoice {
  name: string
  alternatives: Array<{ name: string; description: string }>
}

export interface BundleRequest extends BundleLink {
  startedAt: number
  picks: string[]
}

export type BundleResult =
  | { status: 'published'; folder: string }
  | { status: 'choices'; groups: BundleChoice[] }
  | { status: 'failed'; message: string }

export type BundleProcessEvent =
  | { kind: 'command'; executable: string; args: string[] }
  | { kind: 'stdout' | 'stderr'; text: string }
  | { kind: 'exit'; code: number | null; signal: string | null }

export const BUNDLE_PATH_TOKENS = ['project', 'sourceFolder', 'filename', 'link', 'date', 'dateTime'] as const

export function expandBundlePath(template: string, values: Record<typeof BUNDLE_PATH_TOKENS[number], string>): string {
  const expanded = template.replace(/\{([^{}]*)\}/g, (_, name: string) => {
    if (!Object.hasOwn(values, name)) throw new Error('Unknown bundle path placeholder: ' + name)
    return values[name as keyof typeof values]
  })
  if (/[{}]/.test(expanded)) throw new Error('Incomplete bundle path placeholder')
  return expanded
}
