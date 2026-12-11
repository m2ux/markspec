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
    (directory / name).write_text(yaml.safe_dump(document, sort_keys=False))


def build_artifacts(source, builds=REQUIRED_BUILDS):
    """Writes the artifact directory each build uploads, named as electron-builder names them."""
    for build in builds:
        directory = source / f'markspec-{build}'
        directory.mkdir(parents=True)
        asset(directory, 'builder-debug.yml', build.encode())
        if build == 'linux-x64':
            appimage = asset(directory, f'markspec-linux-{VERSION}.AppImage', b'linux x64')
            for ext in ['snap', 'rpm', 'tar.gz']:
                asset(directory, f'markspec-linux-{VERSION}.{ext}', ext.encode())
            asset(directory, f'markspec_{VERSION}_amd64.deb', b'deb x64')
            manifest(directory, 'latest-linux.yml', [appimage])
        elif build == 'linux-arm64':
            appimage = asset(directory, f'markspec-linux-arm64-{VERSION}.AppImage', b'linux arm64')
            for ext in ['rpm', 'tar.gz']:
                asset(directory, f'markspec-linux-arm64-{VERSION}.{ext}', ext.encode())
            asset(directory, f'markspec_{VERSION}_arm64.deb', b'deb arm64')
            manifest(directory, 'latest-linux-arm64.yml', [appimage])
        elif build.startswith('windows-'):
            arch = build.removeprefix('windows-')
            setup = asset(directory, f'markspec-win-{arch}-{VERSION}-setup.exe', arch.encode())
            asset(directory, f'{setup.name}.blockmap', b'blockmap')
            asset(directory, f'markspec-win-{arch}-{VERSION}.zip', b'zip')
            manifest(directory, 'latest.yml', [setup])
        elif build.startswith('macos-'):
            arch = build.removeprefix('macos-')
            archive = asset(directory, f'markspec-mac-{arch}-{VERSION}.zip', f'zip {arch}'.encode())
            image = asset(directory, f'markspec-mac-{arch}-{VERSION}.dmg', f'dmg {arch}'.encode())
            asset(directory, f'{archive.name}.blockmap', b'blockmap')
            asset(directory, f'{image.name}.blockmap', b'blockmap')
            manifest(directory, 'latest-mac.yml', [archive, image])


class ReleaseAssembly(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.source = Path(self.temp.name) / 'artifacts'
        self.destination = Path(self.temp.name) / 'dist'

    def test_assembles_installers_manifests_and_checksums(self):
        build_artifacts(self.source)
        merge.merge_artifacts(self.source, self.destination, VERSION)

        names = sorted(path.name for path in self.destination.iterdir())
        self.assertEqual(names, sorted([
            f'markspec-linux-{VERSION}.AppImage',
            f'markspec-linux-{VERSION}.rpm',
            f'markspec-linux-{VERSION}.snap',
            f'markspec-linux-{VERSION}.tar.gz',
            f'markspec_{VERSION}_amd64.deb',
            f'markspec-linux-arm64-{VERSION}.AppImage',
            f'markspec-linux-arm64-{VERSION}.rpm',
            f'markspec-linux-arm64-{VERSION}.tar.gz',
            f'markspec_{VERSION}_arm64.deb',
            f'markspec-mac-x64-{VERSION}.dmg',
            f'markspec-mac-x64-{VERSION}.dmg.blockmap',
            f'markspec-mac-x64-{VERSION}.zip',
            f'markspec-mac-x64-{VERSION}.zip.blockmap',
            f'markspec-win-x64-{VERSION}-setup.exe',
            f'markspec-win-x64-{VERSION}-setup.exe.blockmap',
            f'markspec-win-x64-{VERSION}.zip',
            f'markspec-win-arm64-{VERSION}-setup.exe',
            f'markspec-win-arm64-{VERSION}-setup.exe.blockmap',
            f'markspec-win-arm64-{VERSION}.zip',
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
            [f'markspec-win-arm64-{VERSION}-setup.exe', f'markspec-win-x64-{VERSION}-setup.exe'],
        )
        self.assertEqual(windows['path'], f'markspec-win-x64-{VERSION}-setup.exe')
        mac = yaml.safe_load((self.destination / 'latest-mac.yml').read_text())
        self.assertEqual(
            sorted(file['url'] for file in mac['files']),
            [f'markspec-mac-x64-{VERSION}.dmg', f'markspec-mac-x64-{VERSION}.zip'],
        )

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
                with self.assertRaisesRegex(ValueError, 'expected 1|expected 2|missing'):
                    merge.merge_artifacts(source, Path(temp) / 'dist', VERSION)

    def test_refuses_a_manifest_for_another_version(self):
        build_artifacts(self.source)
        with self.assertRaisesRegex(ValueError, 'version does not match'):
            merge.merge_artifacts(self.source, self.destination, '1.2.4')

    def test_refuses_an_asset_that_does_not_match_its_manifest(self):
        build_artifacts(self.source)
        # Same size as the original, so only the checksum can reveal the change.
        (self.source / 'markspec-macos-x64' / f'markspec-mac-x64-{VERSION}.dmg').write_bytes(b'dmg x65')
        with self.assertRaisesRegex(ValueError, 'latest-mac.yml: incorrect checksum'):
            merge.merge_artifacts(self.source, self.destination, VERSION)

    def test_refuses_a_manifest_size_that_does_not_match_its_asset(self):
        build_artifacts(self.source)
        # The bytes and checksum stay valid, so only the size check can refuse the manifest.
        path = self.source / 'markspec-linux-x64' / 'latest-linux.yml'
        document = yaml.safe_load(path.read_text())
        document['files'][0]['size'] += 1
        path.write_text(yaml.safe_dump(document, sort_keys=False))
        with self.assertRaisesRegex(ValueError, 'latest-linux.yml: missing or truncated asset'):
            merge.merge_artifacts(self.source, self.destination, VERSION)

    def test_refuses_a_legacy_checksum_that_does_not_match_its_file(self):
        build_artifacts(self.source)
        path = self.source / 'markspec-linux-x64' / 'latest-linux.yml'
        document = yaml.safe_load(path.read_text())
        document['sha512'] = document['files'][0]['sha512'][::-1]
        path.write_text(yaml.safe_dump(document, sort_keys=False))
        with self.assertRaisesRegex(ValueError, 'latest-linux.yml: legacy path/checksum'):
            merge.merge_artifacts(self.source, self.destination, VERSION)

    def test_refuses_a_macos_release_without_the_x64_build(self):
        build_artifacts(self.source, [build for build in REQUIRED_BUILDS if build != 'macos-x64'] + ['macos-arm64'])
        with self.assertRaisesRegex(ValueError, 'latest-mac.yml: missing x64'):
            merge.merge_artifacts(self.source, self.destination, VERSION)


if __name__ == '__main__':
    unittest.main()
