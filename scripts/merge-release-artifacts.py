import argparse
import base64
import hashlib
import shutil
from pathlib import Path

import yaml


def load_manifests(source: Path, version: str) -> dict[str, list[dict]]:
    linux = 'prosiform-studio-linux-'
    # Each target lists its channel and assets, with the updater payload first.
    # x64 precedes arm64 so shared channels retain the x64 legacy fallback.
    installers = {
        'linux-x64': (
            'latest-linux.yml',
            f'{linux}x86_64-{version}.AppImage',
            f'{linux}x86_64-{version}.rpm',
            f'{linux}amd64-{version}.snap',
            f'{linux}x64-{version}.tar.gz',
            f'markspec_{version}_amd64.deb',
        ),
        'linux-arm64': (
            'latest-linux-arm64.yml',
            f'{linux}arm64-{version}.AppImage',
            f'{linux}aarch64-{version}.rpm',
            f'{linux}arm64-{version}.tar.gz',
            f'markspec_{version}_arm64.deb',
        ),
    }
    for arch in ('x64', 'arm64'):
        win = f'prosiform-studio-win-{arch}-{version}'
        mac = f'prosiform-studio-mac-{arch}-{version}'
        installers[f'windows-{arch}'] = (
            'latest.yml',
            f'{win}-setup.exe', f'{win}-setup.exe.blockmap', f'{win}.zip',
        )
        installers[f'macos-{arch}'] = (
            'latest-mac.yml',
            f'{mac}.zip', f'{mac}.dmg', f'{mac}.dmg.blockmap', f'{mac}.zip.blockmap',
        )

    manifests: dict[str, list[dict]] = {}
    for target, (channel, primary, *other_assets) in installers.items():
        folder = source / f'prosiform-studio-{target}'
        if target == 'macos-arm64' and not folder.exists():
            continue
        assets = [primary, *other_assets]
        missing = [name for name in [channel, *assets] if not (folder / name).is_file()]
        if missing:
            raise ValueError(f'{target}: missing release assets: {", ".join(missing)}')
        document = yaml.safe_load((folder / channel).read_text())
        if document['version'] != version:
            raise ValueError(f'{target}/{channel}: version does not match release {version}')
        entries = {file['url']: file for file in document['files']}
        if primary not in entries:
            raise ValueError(f'{target}/{channel}: missing updater payload {primary}')
        unexpected = entries.keys() - set(assets)
        if unexpected:
            raise ValueError(f'{target}/{channel}: unexpected assets: {", ".join(sorted(unexpected))}')
        if document.get('path') != primary or document.get('sha512') != entries[primary]['sha512']:
            raise ValueError(f'{target}/{channel}: legacy path/checksum does not match {primary}')
        manifests.setdefault(channel, []).append(document)
    return manifests


def merge_artifacts(source: Path, destination: Path, version: str) -> None:
    manifests = load_manifests(source, version)

    destination.mkdir(parents=True, exist_ok=True)
    for file in sorted(source.glob('*/*')):
        if file.name in manifests:
            continue
        target = destination / file.name
        if target.exists():
            # Each builder emits platform-specific diagnostics under the same name.
            if file.name == 'builder-debug.yml':
                continue
            raise ValueError(f'Duplicate release asset: {file.name}')
        shutil.copy2(file, target)

    for name, documents in manifests.items():
        files = sorted(
            (file for document in documents for file in document['files']),
            key=lambda file: file['url'],
        )
        if len({file['url'] for file in files}) != len(files):
            raise ValueError(f'{name}: duplicate assets')
        for file in files:
            path = destination / file['url']
            if not path.is_file() or path.stat().st_size != file['size']:
                raise ValueError(f'{name}: missing or truncated asset {file["url"]}')
            with path.open('rb') as stream:
                digest = base64.b64encode(hashlib.file_digest(stream, 'sha512').digest()).decode()
            if digest != file['sha512']:
                raise ValueError(f'{name}: incorrect checksum for {file["url"]}')

        merged = dict(documents[0])
        merged['files'] = files
        merged['releaseDate'] = max(document['releaseDate'] for document in documents)
        (destination / name).write_text(yaml.safe_dump(merged, sort_keys=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    parser.add_argument('version')
    args = parser.parse_args()
    merge_artifacts(args.source, args.destination, args.version)
