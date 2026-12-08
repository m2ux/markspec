import snapshot from './project-info.snapshot.json'
import { getReleaseDownloads } from './downloads'

export const PROJECT_INFO: {
  releaseVersion: string
  releaseAssets: string[]
  githubStars: number | null
  contributors: number | null
} = snapshot

export const RELEASE_DOWNLOADS = getReleaseDownloads(
  PROJECT_INFO.releaseVersion,
  PROJECT_INFO.releaseAssets
)
