import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import Hero from '../src/components/Hero'
import Stats from '../src/components/Stats'
import { PROJECT_INFO } from '../src/lib/project-info'
import { getProjectInfo } from './fetch-project-info'

const releaseAssets = ['prosiform-studio-mac-arm64-1.0.0.dmg']
const release = { tag_name: 'v1.0.0', assets: releaseAssets.map((name) => ({ name })) }

test('initial HTML names the editor and presents available project data', () => {
  const html = renderToStaticMarkup(
    <>
      <Hero />
      <Stats />
    </>
  )
  assert.ok(html.includes('Prosiform Studio'))
  assert.ok(html.includes('Platforms supported'))
  assert.doesNotMatch(html, /marktext\/marktext/)
  if (PROJECT_INFO.githubStars === null) assert.doesNotMatch(html, /GitHub stars/)
  else assert.ok(html.includes(PROJECT_INFO.githubStars.toLocaleString('en-US')))
  if (PROJECT_INFO.contributors === null) assert.doesNotMatch(html, /Contributors/)
  else assert.ok(html.includes(PROJECT_INFO.contributors.toLocaleString('en-US')))
})

test('build values include every page of contributors', async () => {
  const pages: string[] = []
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input))
    assert.equal(url.origin, 'https://api.github.com')
    assert.ok(url.pathname.startsWith('/repos/m2ux/prosiform-studio'))
    if (url.pathname.endsWith('/releases/latest')) return Response.json(release)
    if (url.pathname.endsWith('/contributors')) {
      pages.push(url.searchParams.get('page')!)
      return Response.json(Array(url.searchParams.get('page') === '1' ? 100 : 5).fill({}))
    }
    return Response.json({ stargazers_count: 70000 })
  }
  assert.deepEqual(await getProjectInfo(new AbortController().signal, fetcher), {
    releaseVersion: 'v1.0.0',
    releaseAssets,
    githubStars: 70000,
    contributors: 105
  })
  assert.deepEqual(pages, ['1', '2'])
})

test('a failed contributor page cannot publish an incomplete count or discard the release', async () => {
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith('/releases/latest')) return Response.json(release)
    if (url.pathname.endsWith('/contributors') && url.searchParams.get('page') === '1') {
      return Response.json(Array(100).fill({}))
    }
    return new Response(null, { status: 403 })
  }
  assert.deepEqual(await getProjectInfo(new AbortController().signal, fetcher), {
    releaseVersion: 'v1.0.0',
    releaseAssets,
    githubStars: undefined,
    contributors: undefined
  })
})

test('network failures settle without rejecting the build update', async () => {
  const fetcher: typeof fetch = async () => {
    throw new TypeError('Failed to fetch')
  }
  assert.deepEqual(await getProjectInfo(new AbortController().signal, fetcher), {
    releaseVersion: undefined,
    releaseAssets: undefined,
    githubStars: undefined,
    contributors: undefined
  })
})
