import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { DOWNLOAD, PRODUCT_NAME, REPOSITORY } from '@/lib/downloads'
import { DEFAULT_THEME, THEME_STORAGE_KEY } from '@/lib/sections'
import './globals.css'

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
  display: 'swap'
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap'
})

const TITLE = `${PRODUCT_NAME} · Markdown for agent work`
const DESCRIPTION = 'A Markdown editor for agent specs, skills, and instructions.'
const SOCIAL_IMAGE = `https://raw.githubusercontent.com/${REPOSITORY}/develop/packages/website/public/favicon.png`

export const metadata: Metadata = {
  metadataBase: new URL(DOWNLOAD.repo),
  title: {
    default: TITLE,
    template: `%s | ${PRODUCT_NAME}`
  },
  description: DESCRIPTION,
  applicationName: PRODUCT_NAME,
  keywords: [
    'markdown editor',
    'WYSIWYG markdown',
    'CommonMark',
    'GitHub Flavored Markdown',
    'GFM',
    'KaTeX',
    'Mermaid',
    'PlantUML',
    'Electron',
    'macOS',
    'Windows',
    'Linux'
  ],
  authors: [{ name: 'Ran Luo', url: 'https://github.com/Jocs' }],
  creator: 'Ran Luo',
  alternates: { canonical: DOWNLOAD.repo },
  icons: { icon: '/favicon.png' },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: DOWNLOAD.repo,
    siteName: PRODUCT_NAME,
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: SOCIAL_IMAGE, width: 512, height: 512, alt: `${PRODUCT_NAME} logo` }]
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [SOCIAL_IMAGE]
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#08080b'
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: PRODUCT_NAME,
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'macOS, Windows, Linux',
  description: DESCRIPTION,
  url: DOWNLOAD.repo,
  license: `${DOWNLOAD.repo}/blob/develop/LICENSE`,
  author: { '@type': 'Person', name: 'Ran Luo', url: 'https://github.com/Jocs' },
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  downloadUrl: DOWNLOAD.availableReleases
}

// Inline before paint to avoid theme flash.
const themeBootstrap = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(!t)t=${JSON.stringify(DEFAULT_THEME)};document.documentElement.setAttribute('data-theme',t);}catch(e){document.documentElement.setAttribute('data-theme',${JSON.stringify(DEFAULT_THEME)});}})();`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme={DEFAULT_THEME} className={`${geistSans.variable} ${geistMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body>
        {children}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </body>
    </html>
  )
}
