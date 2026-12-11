import Link from 'next/link'
import { DOWNLOAD } from '@/lib/downloads'
import { EXT_LINK } from '@/lib/links'
import { SECTIONS, hash } from '@/lib/sections'
import Brand from './Brand'
import { GitHubIcon } from './Icons'

export default function Footer({ home = true }: { home?: boolean }) {
  return (
    <footer className={home ? 'site-footer' : 'site-footer site-footer--sponsors'}>
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            <Brand home={home} />
            <p>
              A Markdown editor for agent specs, skills, and instructions.
            </p>
          </div>
          <div className="foot-col">
            <h5>Product</h5>
            <a href={(home ? '' : '/') + hash(SECTIONS.preview)}>Real-time preview</a>
            <a href={(home ? '' : '/') + hash(SECTIONS.themes)}>Themes</a>
            <a href={(home ? '' : '/') + hash(SECTIONS.extensions)}>Markdown support</a>
            <a href={(home ? '' : '/') + hash(SECTIONS.download)}>Download</a>
            <a href={(home ? '' : '/') + hash(SECTIONS.support)}>Support the project</a>
          </div>
          <div className="foot-col">
            <h5>Resources</h5>
            <Link href="/sponsors">Upstream sponsorship</Link>
            <Link href="/docs">Documentation</Link>
            <a href={DOWNLOAD.availableReleases} {...EXT_LINK}>
              Releases
            </a>
            <a href={DOWNLOAD.contributing} {...EXT_LINK}>
              Contributing
            </a>
            <a href={DOWNLOAD.issues} {...EXT_LINK}>
              Issues
            </a>
          </div>
          <div className="foot-col">
            <h5>Community</h5>
            <a href={DOWNLOAD.repo} {...EXT_LINK}>
              GitHub
            </a>
          </div>
        </div>
        <div className="foot-bot">
          <span>Based on <a href="https://github.com/marktext/marktext" {...EXT_LINK}>MarkText</a> · MIT License</span>
          <div className="foot-social">
            <a className="icon-btn" href={DOWNLOAD.repo} {...EXT_LINK} aria-label="GitHub">
              <GitHubIcon />
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
