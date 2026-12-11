"""Checks the release pipeline: the installer build matrices, the release job graph, and the
assembly of a release from the five required builds' artifacts.

Run with `python scripts/test-release-pipeline.py`; it needs PyYAML.
"""

import base64
import hashlib
import importlib.util
import sys
import tempfile
import unittest
from pathlib import Path

import yaml

# Loading the merge script by path leaves no bytecode cache in the working tree.
sys.dont_write_bytecode = True

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = ROOT / '.github' / 'workflows'
REQUIRED_BUILDS = ['linux-x64', 'linux-arm64', 'windows-x64', 'windows-arm64', 'macos-x64']
# Intel macOS runners; macos-15 and its unsuffixed siblings run on Apple silicon.
INTEL_MAC_RUNNERS = {'macos-15-intel', 'macos-13'}
VERSION = '1.2.3'
PREFIX = 'prosiform-studio-'

spec = importlib.util.spec_from_file_location('merge_release_artifacts', ROOT / 'scripts' / 'merge-release-artifacts.py')
merge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(merge)


def workflow(name):
    return yaml.safe_load((WORKFLOWS / name).read_text())


class BuildMatrices(unittest.TestCase):
    def assert_required_builds(self, job):
        # Without a condition the job runs on every event its workflow triggers on.
        self.assertNotIn('if', job)
        entries = job['strategy']['matrix']['include']
        self.assertEqual([entry['name'] for entry in entries], REQUIRED_BUILDS)
        for entry in entries:
            with self.subTest(build=entry['name']):
                # Each build packages the platform and architecture its name states.
                self.assertEqual(f"{entry['platform']}-{entry['arch']}", entry['name'])
                if entry['platform'] == 'macos':
                    self.assertIn(entry['os'], INTEL_MAC_RUNNERS)

    def test_release_matrix_schedules_the_required_builds(self):
        self.assert_required_builds(workflow('release.yml')['jobs']['build'])

    def test_pull_request_matrix_schedules_the_required_builds(self):
        self.assert_required_builds(workflow('build.yml')['jobs']['run-on-pr-head'])

    def test_release_publishes_once_every_build_passes(self):
        jobs = workflow('release.yml')['jobs']
        self.assertNotIn('continue-on-error', jobs['build'])
        self.assertEqual(jobs['release']['needs'], 'build')
        # Without a condition the publish job runs only when every build succeeds.
        self.assertNotIn('if', jobs['release'])

    def test_builds_upload_the_artifacts_the_merge_reads(self):
        for name, job in [('release.yml', 'build'), ('build.yml', 'run-on-pr-head')]:
            with self.subTest(workflow=name):
                steps = workflow(name)['jobs'][job]['steps']
                upload = next(step for step in steps if step.get('name') == 'Upload artifact')
                self.assertEqual(upload['with']['name'], PREFIX + '${{ matrix.name }}')


def asset(directory, name, content):
    path = directory / name
    path.write_bytes(content)
    return path


def manifest(directory, name, paths):
    files = []
    for path in paths:
        data = path.read_bytes()
        files.append({
            'url': path.name,
            'sha512': base64.b64encode(hashlib.sha512(data).digest()).decode(),
            'size': len(data),
        })
    document = {
        'version': VERSION,
        'files': files,
        'path': files[0]['url'],
        'sha512': files[0]['sha512'],
        'releaseDate': '2026-12-11T00:00:00.000Z',
    }
    path = directory / name
    path.write_text(yaml.safe_dump(document, sort_keys=False))
    return path


def build_artifacts(source, builds=REQUIRED_BUILDS):
    """Writes the artifact directory each build uploads, named as electron-builder names them."""
    for build in builds:
        directory = source / f'{PREFIX}{build}'
        directory.mkdir(parents=True)
        asset(directory, 'builder-debug.yml', build.encode())
        if build == 'linux-x64':
            linux = f'{PREFIX}linux-'
            appimage = asset(directory, f'{linux}x86_64-{VERSION}.AppImage', b'appimage x64')
            rpm = asset(directory, f'{linux}x86_64-{VERSION}.rpm', b'rpm x64')
            asset(directory, f'{linux}amd64-{VERSION}.snap', b'snap x64')
            asset(directory, f'{linux}x64-{VERSION}.tar.gz', b'tar.gz x64')
            deb = asset(directory, f'markspec_{VERSION}_amd64.deb', b'deb x64')
            manifest(directory, 'latest-linux.yml', [appimage, deb, rpm])
        elif build == 'linux-arm64':
            linux = f'{PREFIX}linux-'
            appimage = asset(directory, f'{linux}arm64-{VERSION}.AppImage', b'appimage arm64')
            rpm = asset(directory, f'{linux}aarch64-{VERSION}.rpm', b'rpm arm64')
            asset(directory, f'{linux}arm64-{VERSION}.tar.gz', b'tar.gz arm64')
            deb = asset(directory, f'markspec_{VERSION}_arm64.deb', b'deb arm64')
            manifest(directory, 'latest-linux-arm64.yml', [appimage, deb, rpm])
        elif build.startswith('windows-'):
            arch = build.removeprefix('windows-')
            setup = asset(directory, f'{PREFIX}win-{arch}-{VERSION}-setup.exe', arch.encode())
            asset(directory, f'{setup.name}.blockmap', b'blockmap')
            asset(directory, f'{PREFIX}win-{arch}-{VERSION}.zip', b'zip')
            manifest(directory, 'latest.yml', [setup])
        elif build.startswith('macos-'):
            arch = build.removeprefix('macos-')
            archive = asset(directory, f'{PREFIX}mac-{arch}-{VERSION}.zip', f'zip {arch}'.encode())
            image = asset(directory, f'{PREFIX}mac-{arch}-{VERSION}.dmg', f'dmg {arch}'.encode())
            asset(directory, f'{archive.name}.blockmap', b'blockmap')
            asset(directory, f'{image.name}.blockmap', b'blockmap')
            manifest(directory, 'latest-mac.yml', [archive, image])


class ReleaseAssembly(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.source = Path(self.temp.name) / 'artifacts'
        self.destination = Path(self.temp.name) / 'dist'

    def merge(self):
        merge.merge_artifacts(self.source, self.destination, VERSION)

    def test_assembles_installers_manifests_and_checksums(self):
        build_artifacts(self.source)
        self.merge()

        names = sorted(path.name for path in self.destination.iterdir())
        self.assertEqual(names, sorted([
            f'{PREFIX}linux-x86_64-{VERSION}.AppImage',
            f'{PREFIX}linux-x86_64-{VERSION}.rpm',
            f'{PREFIX}linux-amd64-{VERSION}.snap',
            f'{PREFIX}linux-x64-{VERSION}.tar.gz',
            f'markspec_{VERSION}_amd64.deb',
            f'{PREFIX}linux-arm64-{VERSION}.AppImage',
            f'{PREFIX}linux-aarch64-{VERSION}.rpm',
            f'{PREFIX}linux-arm64-{VERSION}.tar.gz',
            f'markspec_{VERSION}_arm64.deb',
            f'{PREFIX}mac-x64-{VERSION}.dmg',
            f'{PREFIX}mac-x64-{VERSION}.dmg.blockmap',
            f'{PREFIX}mac-x64-{VERSION}.zip',
            f'{PREFIX}mac-x64-{VERSION}.zip.blockmap',
            f'{PREFIX}win-x64-{VERSION}-setup.exe',
            f'{PREFIX}win-x64-{VERSION}-setup.exe.blockmap',
            f'{PREFIX}win-x64-{VERSION}.zip',
            f'{PREFIX}win-arm64-{VERSION}-setup.exe',
            f'{PREFIX}win-arm64-{VERSION}-setup.exe.blockmap',
            f'{PREFIX}win-arm64-{VERSION}.zip',
            'latest.yml',
            'latest-mac.yml',
            'latest-linux.yml',
            'latest-linux-arm64.yml',
            'builder-debug.yml',
            'SHA256SUMS.txt',
        ]))

        windows = yaml.safe_load((self.destination / 'latest.yml').read_text())
        self.assertEqual(
            [file['url'] for file in windows['files']],
            [f'{PREFIX}win-arm64-{VERSION}-setup.exe', f'{PREFIX}win-x64-{VERSION}-setup.exe'],
        )
        # Older updaters read the top-level path, which stays on the x64 installer.
        self.assertEqual(windows['path'], f'{PREFIX}win-x64-{VERSION}-setup.exe')
        mac = yaml.safe_load((self.destination / 'latest-mac.yml').read_text())
        self.assertEqual(
            sorted(file['url'] for file in mac['files']),
            [f'{PREFIX}mac-x64-{VERSION}.dmg', f'{PREFIX}mac-x64-{VERSION}.zip'],
        )
        self.assertEqual(mac['path'], f'{PREFIX}mac-x64-{VERSION}.zip')

        lines = (self.destination / 'SHA256SUMS.txt').read_text().splitlines()
        listed = [line.split('  ', 1)[1] for line in lines]
        self.assertEqual(listed, sorted((name for name in names if name != 'SHA256SUMS.txt'), key=str.encode))
        for line in lines:
            digest, name = line.split('  ', 1)
            self.assertEqual(digest, hashlib.sha256((self.destination / name).read_bytes()).hexdigest())

    def test_refuses_a_release_missing_a_required_build(self):
        for missing in REQUIRED_BUILDS:
            with self.subTest(missing=missing), tempfile.TemporaryDirectory() as temp:
                source = Path(temp) / 'artifacts'
                build_artifacts(source, [build for build in REQUIRED_BUILDS if build != missing])
                with self.assertRaisesRegex(ValueError, f'{missing}: missing build'):
                    merge.merge_artifacts(source, Path(temp) / 'dist', VERSION)

    def test_refuses_a_build_outside_the_required_set(self):
        build_artifacts(self.source, REQUIRED_BUILDS + ['macos-arm64'])
        with self.assertRaisesRegex(ValueError, f'unexpected builds: {PREFIX}macos-arm64'):
            self.merge()

    def test_refuses_a_build_missing_its_manifest(self):
        build_artifacts(self.source)
        (self.source / f'{PREFIX}macos-x64' / 'latest-mac.yml').unlink()
        with self.assertRaisesRegex(ValueError, 'macos-x64: missing release assets: latest-mac.yml'):
            self.merge()

    def test_refuses_a_manifest_for_another_version(self):
        build_artifacts(self.source)
        # The asset names stay those of the release, so only the manifest's version field differs.
        path = self.source / f'{PREFIX}windows-arm64' / 'latest.yml'
        document = yaml.safe_load(path.read_text())
        document['version'] = '1.2.4'
        path.write_text(yaml.safe_dump(document, sort_keys=False))
        with self.assertRaisesRegex(ValueError, 'windows-arm64/latest.yml: version does not match'):
            self.merge()

    def test_refuses_a_mac_manifest_without_its_zip_payload(self):
        build_artifacts(self.source)
        folder = self.source / f'{PREFIX}macos-x64'
        manifest(folder, 'latest-mac.yml', [folder / f'{PREFIX}mac-x64-{VERSION}.dmg'])
        with self.assertRaisesRegex(ValueError, 'macos-x64/latest-mac.yml: missing updater payload'):
            self.merge()

    def test_refuses_a_manifest_listing_an_asset_of_another_build(self):
        build_artifacts(self.source)
        folder = self.source / f'{PREFIX}windows-x64'
        stray = asset(folder, f'{PREFIX}win-arm64-{VERSION}-setup.exe', b'arm64')
        manifest(folder, 'latest.yml', [folder / f'{PREFIX}win-x64-{VERSION}-setup.exe', stray])
        with self.assertRaisesRegex(ValueError, 'windows-x64/latest.yml: unexpected assets'):
            self.merge()

    def test_refuses_swapped_linux_manifests(self):
        build_artifacts(self.source)
        x64 = self.source / f'{PREFIX}linux-x64' / 'latest-linux.yml'
        arm64 = self.source / f'{PREFIX}linux-arm64' / 'latest-linux-arm64.yml'
        x64_bytes, arm64_bytes = x64.read_bytes(), arm64.read_bytes()
        x64.write_bytes(arm64_bytes)
        arm64.write_bytes(x64_bytes)
        with self.assertRaisesRegex(ValueError, 'linux-x64/latest-linux.yml: missing updater payload'):
            self.merge()

    def test_refuses_an_asset_that_does_not_match_its_manifest(self):
        build_artifacts(self.source)
        # Same size as the original, so only the checksum can reveal the change.
        (self.source / f'{PREFIX}macos-x64' / f'{PREFIX}mac-x64-{VERSION}.dmg').write_bytes(b'dmg x65')
        with self.assertRaisesRegex(ValueError, 'latest-mac.yml: incorrect checksum'):
            self.merge()

    def test_refuses_a_manifest_size_that_does_not_match_its_asset(self):
        build_artifacts(self.source)
        # The bytes and checksum stay valid, so only the size check can refuse the manifest.
        path = self.source / f'{PREFIX}linux-x64' / 'latest-linux.yml'
        document = yaml.safe_load(path.read_text())
        document['files'][0]['size'] += 1
        path.write_text(yaml.safe_dump(document, sort_keys=False))
        with self.assertRaisesRegex(ValueError, 'latest-linux.yml: missing or truncated asset'):
            self.merge()

    def test_refuses_a_legacy_checksum_that_does_not_match_its_file(self):
        build_artifacts(self.source)
        path = self.source / f'{PREFIX}linux-x64' / 'latest-linux.yml'
        document = yaml.safe_load(path.read_text())
        document['sha512'] = document['files'][0]['sha512'][::-1]
        path.write_text(yaml.safe_dump(document, sort_keys=False))
        with self.assertRaisesRegex(ValueError, 'linux-x64/latest-linux.yml: legacy path/checksum'):
            self.merge()


if __name__ == '__main__':
    unittest.main()
