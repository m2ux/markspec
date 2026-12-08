'use client'

import { useRef } from 'react'
import { DOWNLOAD, PRODUCT_NAME } from '@/lib/downloads'
import { PROJECT_INFO } from '@/lib/project-info'
import { EXT_LINK } from '@/lib/links'
import { SECTIONS, hash, revealClass } from '@/lib/sections'
import { useTilt } from '@/hooks/useTilt'
import MockWindow from './MockWindow'
import DownloadButton from './DownloadButton'
import { CheckIcon, GitHubIcon } from './Icons'

export default function Hero() {
  const { releaseVersion, githubStars } = PROJECT_INFO
  const stageRef = useRef<HTMLDivElement>(null)
  const winRef = useRef<HTMLDivElement>(null)
  useTilt(stageRef, winRef)

  return (
    <header className="hero">
      <div className="wrap">
        <div className={revealClass(undefined, 'eyebrow')}>
          {releaseVersion && <span className="tag">{releaseVersion}</span>}
          Free &amp; open source
        </div>
        <h1 className={revealClass('d1', 'hero-title')}>
          {PRODUCT_NAME}
        </h1>
        <p className={revealClass('d2', 'hero-sub')}>
          A Markdown editor for agent specs, skills, and instructions.
        </p>
        <div className={revealClass('d3', 'hero-cta')}>
          <DownloadButton />
          <a className="btn btn-ghost btn-lg" href={DOWNLOAD.repo} {...EXT_LINK}>
            <GitHubIcon />
            Star on GitHub
          </a>
        </div>
        <div className={revealClass('d3', 'hero-download-links')}>
          <a href={hash(SECTIONS.download)}>Other platforms and downloads</a>
          <span aria-hidden="true">·</span>
          <a href={releaseVersion ? `${DOWNLOAD.releases}/tag/${encodeURIComponent(releaseVersion)}` : DOWNLOAD.availableReleases} {...EXT_LINK}>
            Release notes
          </a>
        </div>
        <div className={revealClass('d4', 'hero-note')}>
          <span>
            <CheckIcon /> macOS · Windows · Linux
          </span>
          <span>
            <CheckIcon /> No account, no tracking
          </span>
          {githubStars !== null && <span>
            <CheckIcon /> {githubStars.toLocaleString('en-US')} stars on GitHub
          </span>}
        </div>

        <div className={revealClass('d2', 'stage')} id="stage" ref={stageRef}>
          <div className="stage-glow" />
          <MockWindow title="product-launch.md" showActions windowId="heroWin" windowRef={winRef}>
            <h1>
              Shipping Notes <span className="cursor" />
            </h1>
            <p className="doc-sub">A living document, written entirely in Markdown.</p>
            <p className="lead">
              {PRODUCT_NAME} renders formatting <strong>as you type</strong> — headings grow,{' '}
              <em>emphasis</em> leans, and <code className="inline">code</code> snaps into place
              without ever leaving the page.
            </p>
            <h2>What changed</h2>
            <ul>
              <li>Seamless real-time rendering with no preview pane</li>
              <li>33 built-in themes plus full custom CSS</li>
              <li>Tables, math, footnotes &amp; diagrams out of the box</li>
            </ul>
            <pre>
              <span className="c">{'# Review in reading mode'}</span>
              {'\n'}
              <span className="k">markspec</span> <span className="f">--read-only</span>{' '}
              <span className="s">notes.md</span>
            </pre>
          </MockWindow>
        </div>
      </div>
    </header>
  )
}
