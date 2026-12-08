import { DOWNLOAD } from '@/lib/downloads'
import { EXT_LINK } from '@/lib/links'
import { SECTIONS } from '@/lib/sections'
import Link from 'next/link'
import { HeartIcon } from './Icons'

export default function Support() {
  return (
    <section className="block" id={SECTIONS.support}>
      <div className="wrap">
        <div className="sec-head center reveal">
          <h2 className="sec-title">Contribute to Prosiform Studio</h2>
          <p className="sec-desc">
            Report bugs, share feedback, or help improve the editor on GitHub.
          </p>
          <div className="hero-cta hero-cta--center">
            <a className="btn btn-primary btn-lg" href={DOWNLOAD.contributing} {...EXT_LINK}>
              <HeartIcon />
              Read the contributor guide
            </a>
            <Link className="btn btn-ghost btn-lg" href="/sponsors">
              Support upstream MarkText
            </Link>
          </div>
        </div>

      </div>
    </section>
  )
}
