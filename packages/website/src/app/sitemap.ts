import type { MetadataRoute } from 'next'
import { ALL_PAGES } from '@/lib/docs-nav'
import { DOWNLOAD } from '@/lib/downloads'

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  return [
    {
      url: DOWNLOAD.repo,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 1
    },
    {
      url: DOWNLOAD.docs,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9
    },
    ...ALL_PAGES.map((page) => ({
      url: `${DOWNLOAD.repo}/blob/develop/packages/website/content/docs/${page.file}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.7
    }))
  ]
}
