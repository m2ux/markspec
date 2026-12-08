import base64
import hashlib
import runpy
import shutil
import tempfile
import unittest
from pathlib import Path

import yaml

merge_artifacts = runpy.run_path(Path(__file__).with_name('merge-release-artifacts.py'))['merge_artifacts']
VERSION = '0.9.0-dev'
PREFIX = 'prosiform-studio-'


class ReleaseManifestTest(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.source = root / 'artifacts'
        self.destination = root / 'dist'
        self.linux_x64 = self.write_build('linux-x64', 'latest-linux.yml', [
            f'{PREFIX}linux-x86_64-{VERSION}.AppImage',
            f'markspec_{VERSION}_amd64.deb',
            f'{PREFIX}linux-x86_64-{VERSION}.rpm',
        ], [f'{PREFIX}linux-x64-{VERSION}.tar.gz', f'{PREFIX}linux-amd64-{VERSION}.snap'])
        self.linux_arm64 = self.write_build('linux-arm64', 'latest-linux-arm64.yml', [
            f'{PREFIX}linux-arm64-{VERSION}.AppImage',
            f'markspec_{VERSION}_arm64.deb',
            f'{PREFIX}linux-aarch64-{VERSION}.rpm',
        ], [f'{PREFIX}linux-arm64-{VERSION}.tar.gz'])
        for arch in ('x64', 'arm64'):
            windows = f'{PREFIX}win-{arch}-{VERSION}'
            self.write_build(f'windows-{arch}', 'latest.yml', [f'{windows}-setup.exe'], [
                f'{windows}-setup.exe.blockmap', f'{windows}.zip',
            ])
            mac = f'{PREFIX}mac-{arch}-{VERSION}'
            self.write_build(f'macos-{arch}', 'latest-mac.yml', [f'{mac}.zip', f'{mac}.dmg'], [
                f'{mac}.zip.blockmap', f'{mac}.dmg.blockmap',
            ])
        self.mac_arm64 = self.source / f'{PREFIX}macos-arm64' / 'latest-mac.yml'

    def write_build(self, target, channel, update_files, other_files):
        folder = self.source / f'{PREFIX}{target}'
        folder.mkdir(parents=True)
        for name in update_files + other_files:
            (folder / name).write_text(name)
        entries = [
            {
                'url': name,
                'size': len(name),
                'sha512': base64.b64encode(hashlib.sha512(name.encode()).digest()).decode(),
            }
            for name in update_files
        ]
        manifest = folder / channel
        manifest.write_text(yaml.safe_dump({
            'version': VERSION,
            'files': entries,
            'path': entries[0]['url'],
            'sha512': entries[0]['sha512'],
            'releaseDate': '2026-12-08T00:00:00.000Z',
        }))
        return manifest

    def merge(self):
        merge_artifacts(self.source, self.destination, VERSION)

    def test_merges_both_architectures_with_x64_legacy_fallback(self):
        self.merge()
        for channel, payload in (
            ('latest.yml', f'win-arch-{VERSION}-setup.exe'),
            ('latest-mac.yml', f'mac-arch-{VERSION}.zip'),
        ):
            manifest = yaml.safe_load((self.destination / channel).read_text())
            self.assertEqual(manifest['path'], PREFIX + payload.replace('-arch-', '-x64-'))
            self.assertIn(PREFIX + payload.replace('-arch-', '-arm64-'), [entry['url'] for entry in manifest['files']])

    def test_allows_absent_optional_build(self):
        shutil.rmtree(self.mac_arm64.parent)
        self.merge()
        manifest = yaml.safe_load((self.destination / 'latest-mac.yml').read_text())
        self.assertFalse(any('-arm64-' in entry['url'] for entry in manifest['files']))

    def test_rejects_missing_optional_build_manifest_when_installer_is_present(self):
        self.mac_arm64.unlink()
        with self.assertRaisesRegex(ValueError, 'macos-arm64: missing release assets: latest-mac.yml'):
            self.merge()

    def test_rejects_mac_update_without_zip(self):
        manifest = yaml.safe_load(self.mac_arm64.read_text())
        dmg = manifest['files'][1]
        manifest.update(files=[dmg], path=dmg['url'], sha512=dmg['sha512'])
        self.mac_arm64.write_text(yaml.safe_dump(manifest))
        with self.assertRaisesRegex(ValueError, 'macos-arm64/latest-mac.yml: missing updater payload'):
            self.merge()

    def test_rejects_swapped_linux_manifests(self):
        x64, arm64 = self.linux_x64.read_bytes(), self.linux_arm64.read_bytes()
        self.linux_x64.write_bytes(arm64)
        self.linux_arm64.write_bytes(x64)
        with self.assertRaisesRegex(ValueError, 'linux-x64/latest-linux.yml: missing updater payload'):
            self.merge()


if __name__ == '__main__':
    unittest.main()
