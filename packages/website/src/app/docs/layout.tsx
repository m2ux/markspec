import type { Metadata } from 'next'
import DocsChrome from '@/components/docs/DocsChrome'
import { DOWNLOAD, PRODUCT_NAME } from '@/lib/downloads'
import './docs.css'

export const metadata: Metadata = {
  title: {
    default: 'Documentation',
    template: `%s · ${PRODUCT_NAME} Docs`
  },
  description: `Guides, reference and developer documentation for ${PRODUCT_NAME}.`,
  alternates: { canonical: DOWNLOAD.docs }
}

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="bg-fx" />
      <div className="bg-grid" />
      <DocsChrome>{children}</DocsChrome>
    </>
  )
}
