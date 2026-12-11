export const PRODUCT_NAME = 'Prosiform Studio'
export const REPOSITORY = 'm2ux/prosiform-studio'
const repo = `https://github.com/${REPOSITORY}`

export const DOWNLOAD = {
  repo,
  releases: `${repo}/releases`,
  docs: `${repo}/tree/develop/packages/website/content/docs`,
  contributing: `${repo}/blob/develop/.github/CONTRIBUTING.md`,
  issues: `${repo}/issues`,
  upstreamSponsors: 'https://github.com/sponsors/marktext',
  serpapi: 'https://serpapi.com/?utm_source=marktext'
}

export type Platform = 'mac' | 'windows' | 'linux'
export type Architecture = 'x64' | 'arm64'
export type DownloadFormat = 'dmg' | 'exe' | 'zip' | 'AppImage' | 'deb' | 'rpm' | 'tar.gz' | 'snap'
export type ReleaseDownload = {
  platform: Platform
  architecture: Architecture
  format: DownloadFormat
  url: string
}

export const DOWNLOAD_PLATFORMS: {
  id: Platform
  label: string
  description: string
  architectures: Architecture[]
  formats: DownloadFormat[]
}[] = [
  {
    id: 'mac',
    label: 'macOS',
    description: 'Intel Macs, and Apple silicon Macs under Rosetta 2',
    architectures: ['x64'],
    formats: ['dmg', 'zip']
  },
  {
    id: 'windows',
    label: 'Windows',
    description: 'Intel, AMD, and Arm PCs',
    architectures: ['x64', 'arm64'],
    formats: ['exe', 'zip']
  },
  {
    id: 'linux',
    label: 'Linux',
    description: 'Debian, Ubuntu, Fedora, and more',
    architectures: ['x64', 'arm64'],
    formats: ['AppImage', 'deb', 'rpm', 'tar.gz', 'snap']
  }
]

export function architectureLabel(platform: Platform, architecture: Architecture): string {
  if (platform === 'mac') return 'Intel and Apple silicon'
  return architecture === 'arm64' ? 'Arm64' : 'x64'
}

// A platform with one build serves every chip on it; otherwise the chips must match.
export function suitsDevice(
  download: ReleaseDownload,
  device: { platform: Platform | null; architecture: Architecture | null }
): boolean {
  if (download.platform !== device.platform) return false
  const platform = DOWNLOAD_PLATFORMS.find((item) => item.id === download.platform)
  return platform?.architectures.length === 1 || download.architecture === device.architecture
}

function installerName(
  platform: Platform,
  architecture: Architecture,
  format: DownloadFormat,
  version: string
): string | undefined {
  const amd = architecture === 'x64'
  if (format === 'deb') return `markspec_${version}_${amd ? 'amd64' : 'arm64'}.deb`
  if (format === 'snap') return amd ? `prosiform-studio-linux-amd64-${version}.snap` : undefined
  if (format === 'rpm') {
    return `prosiform-studio-linux-${amd ? 'x86_64' : 'aarch64'}-${version}.rpm`
  }
  const prefix = platform === 'windows' ? 'win' : platform
  const arch = format === 'AppImage' && amd ? 'x86_64' : architecture
  const suffix = format === 'exe' ? '-setup.exe' : `.${format}`
  return `prosiform-studio-${prefix}-${arch}-${version}${suffix}`
}

// Versioned URLs keep the published asset usable after a subsequent release.
export function getReleaseDownloads(tag: string, assetNames: string[]): ReleaseDownload[] {
  const version = tag.replace(/^v/, '')
  if (!version) return []
  const names = new Set(assetNames)
  const downloads: ReleaseDownload[] = []
  for (const platform of DOWNLOAD_PLATFORMS) {
    for (const architecture of platform.architectures) {
      for (const format of platform.formats) {
        const name = installerName(platform.id, architecture, format, version)
        if (name && names.has(name)) {
          downloads.push({
            platform: platform.id,
            architecture,
            format,
            url: `${DOWNLOAD.releases}/download/${encodeURIComponent(tag)}/${encodeURIComponent(name)}`
          })
        }
      }
    }
  }
  return downloads
}
