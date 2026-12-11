import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import Download from '../src/components/Download'
import DownloadButton from '../src/components/DownloadButton'
import { detectDeviceTarget, getDeviceTarget, type BrowserDevice } from '../src/lib/device-target'
import { DOWNLOAD, getReleaseDownloads, suitsDevice } from '../src/lib/downloads'
import { RELEASE_DOWNLOADS } from '../src/lib/project-info'
import { getProjectInfo } from './fetch-project-info'

const mac: BrowserDevice = {
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
  platform: 'MacIntel',
  maxTouchPoints: 0
}

test('macOS leaves the chip unknown when the UA claims Intel', () => {
  assert.deepEqual(getDeviceTarget(mac), { platform: 'mac', architecture: null })
})

test('client hints distinguish Apple Silicon, Windows Arm, and 64-bit x86', async () => {
  for (const [platform, os] of [
    ['macOS', 'mac'],
    ['Windows', 'windows'],
    ['Linux', 'linux']
  ]) {
    for (const [architecture, expected] of [
      ['arm', 'arm64'],
      ['x86', 'x64']
    ]) {
      const browser = {
        ...mac,
        userAgentData: {
          platform,
          getHighEntropyValues: async () => ({ architecture, bitness: '64' })
        }
      }
      assert.deepEqual(await detectDeviceTarget(browser), { platform: os, architecture: expected })
    }
  }
})

test('frozen Chromium CPU tokens never override missing or denied hints', async () => {
  const browser = {
    ...mac,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0.0.0',
    platform: 'Win32',
    userAgentData: {
      platform: 'Windows',
      getHighEntropyValues: async () => {
        throw new Error('Not allowed')
      }
    }
  }
  assert.deepEqual(await detectDeviceTarget(browser), { platform: 'windows', architecture: null })
  const omittedHints = {
    ...browser,
    userAgentData: { platform: 'Windows', getHighEntropyValues: async () => ({}) }
  }
  assert.deepEqual(await detectDeviceTarget(omittedHints), {
    platform: 'windows',
    architecture: null
  })
})

test('32-bit and unrecognized client hints cannot select a 64-bit build', async () => {
  for (const hints of [
    { architecture: 'x86', bitness: '32' },
    { architecture: 'other', bitness: '64' }
  ]) {
    assert.deepEqual(
      await detectDeviceTarget({
        ...mac,
        userAgentData: { platform: 'macOS', getHighEntropyValues: async () => hints }
      }),
      { platform: 'mac', architecture: null }
    )
  }
})

test('unfrozen desktop UAs can identify Linux and Windows CPUs', () => {
  for (const [platform, userAgent, os, architecture] of [
    ['Linux aarch64', 'Mozilla/5.0 (X11; Linux aarch64) Firefox/144.0', 'linux', 'arm64'],
    ['Linux x86_64', 'Mozilla/5.0 (X11; Linux x86_64) Firefox/144.0', 'linux', 'x64'],
    ['Win32', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/144.0', 'windows', 'x64']
  ]) {
    assert.deepEqual(getDeviceTarget({ ...mac, platform, userAgent }), {
      platform: os,
      architecture
    })
  }
})

test('phones, desktop-mode iPads, ChromeOS, and unknown systems offer all platforms', () => {
  for (const browser of [
    { ...mac, maxTouchPoints: 5 },
    { ...mac, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)' },
    { ...mac, platform: 'Linux armv8l', userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/142.0' },
    { ...mac, platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; CrOS x86_64)' },
    { ...mac, platform: 'Unknown', userAgent: 'Unknown' }
  ]) {
    assert.deepEqual(getDeviceTarget(browser), { platform: null, architecture: null })
  }
})

test('the candidate installer manifest maps to matching architectures and canonical URLs', () => {
  const tag = 'v0.9.0-dev'
  const installers = [
    ['prosiform-studio-mac-x64-0.9.0-dev.dmg', 'mac', 'x64', 'dmg'],
    ['prosiform-studio-mac-x64-0.9.0-dev.zip', 'mac', 'x64', 'zip'],
    ['prosiform-studio-win-x64-0.9.0-dev-setup.exe', 'windows', 'x64', 'exe'],
    ['prosiform-studio-win-x64-0.9.0-dev.zip', 'windows', 'x64', 'zip'],
    ['prosiform-studio-win-arm64-0.9.0-dev-setup.exe', 'windows', 'arm64', 'exe'],
    ['prosiform-studio-win-arm64-0.9.0-dev.zip', 'windows', 'arm64', 'zip'],
    ['prosiform-studio-linux-x86_64-0.9.0-dev.AppImage', 'linux', 'x64', 'AppImage'],
    ['markspec_0.9.0-dev_amd64.deb', 'linux', 'x64', 'deb'],
    ['prosiform-studio-linux-x86_64-0.9.0-dev.rpm', 'linux', 'x64', 'rpm'],
    ['prosiform-studio-linux-x64-0.9.0-dev.tar.gz', 'linux', 'x64', 'tar.gz'],
    ['prosiform-studio-linux-amd64-0.9.0-dev.snap', 'linux', 'x64', 'snap'],
    ['prosiform-studio-linux-arm64-0.9.0-dev.AppImage', 'linux', 'arm64', 'AppImage'],
    ['markspec_0.9.0-dev_arm64.deb', 'linux', 'arm64', 'deb'],
    ['prosiform-studio-linux-aarch64-0.9.0-dev.rpm', 'linux', 'arm64', 'rpm'],
    ['prosiform-studio-linux-arm64-0.9.0-dev.tar.gz', 'linux', 'arm64', 'tar.gz']
  ]
  const result = getReleaseDownloads(tag, [
    ...installers.map(([name]) => name),
    'latest.yml',
    'prosiform-studio-mac-x64-0.9.0-dev.dmg.blockmap',
    'prosiform-studio-mac-arm64-0.8.0-dev.dmg',
    'marktext-mac-arm64-0.9.0-dev.dmg'
  ])
  assert.deepEqual(result, installers.map(([name, platform, architecture, format]) => ({
    platform,
    architecture,
    format,
    url: `https://github.com/m2ux/prosiform-studio/releases/download/${tag}/${name}`
  })))
  assert.deepEqual(getReleaseDownloads(tag, ['prosiform-studio-mac-arm64-0.9.0-dev.dmg']), [])
  assert.deepEqual(getReleaseDownloads('', []), [])
})

test('the Intel Mac build suits every Mac, and other platforms match the chip', () => {
  const [macDmg, , winX64, , winArm] = getReleaseDownloads('v0.9.0', [
    'prosiform-studio-mac-x64-0.9.0.dmg',
    'prosiform-studio-mac-x64-0.9.0.zip',
    'prosiform-studio-win-x64-0.9.0-setup.exe',
    'prosiform-studio-win-x64-0.9.0.zip',
    'prosiform-studio-win-arm64-0.9.0-setup.exe'
  ])
  for (const architecture of ['arm64', 'x64', null] as const) {
    assert.ok(suitsDevice(macDmg, { platform: 'mac', architecture }))
  }
  assert.ok(!suitsDevice(macDmg, { platform: 'windows', architecture: 'x64' }))
  assert.ok(suitsDevice(winArm, { platform: 'windows', architecture: 'arm64' }))
  assert.ok(!suitsDevice(winX64, { platform: 'windows', architecture: 'arm64' }))
  assert.ok(!suitsDevice(winX64, { platform: 'windows', architecture: null }))
})

test('initial HTML uses only available installers and links to published releases', () => {
  const html = renderToStaticMarkup(
    <>
      <DownloadButton />
      <Download />
    </>
  )
  assert.ok(html.includes('Download Prosiform Studio'))
  assert.ok(html.includes(`href="${DOWNLOAD.releases}"`))
  if (RELEASE_DOWNLOADS.length) {
    for (const item of RELEASE_DOWNLOADS) assert.ok(html.includes(`href="${item.url}"`))
  } else {
    assert.ok(html.includes('View available releases'))
    assert.doesNotMatch(html, /\/releases\/(?:download|tag)\//)
  }
  assert.doesNotMatch(html, /brew install|marktext\/marktext/)
})

test('a release without usable installers keeps the version and asset snapshot together', async () => {
  const fetcher: typeof fetch = async (input) => {
    const url = String(input)
    if (url.includes('/releases/latest'))
      return Response.json({
        tag_name: 'v1.0.0',
        assets: [{ name: 'latest.yml' }, { name: 'marktext-mac-x64-1.0.0.dmg' }]
      })
    if (url.includes('/contributors')) return Response.json([])
    return Response.json({ stargazers_count: 70000 })
  }
  assert.deepEqual(await getProjectInfo(new AbortController().signal, fetcher), {
    releaseVersion: undefined,
    releaseAssets: undefined,
    githubStars: 70000,
    contributors: 0
  })
})
