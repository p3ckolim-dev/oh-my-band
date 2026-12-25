"""Audit the actual dist allowlist, sample hashes, paths and common secret formats."""
import hashlib
import json
from pathlib import Path
import re
import sys

BUILD = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("dist")

OUT = Path('docs/verification/mobile-drums/audio-fix')
RESULT = Path(sys.argv[2]) if len(sys.argv) > 2 else OUT / 'public-build-audit.json'
manifest = json.loads(Path('public/audio/drums/manifest.json').read_text())
expected = {'index.html','favicon.svg','icons.svg','app.webmanifest','offline-icon.svg','offline-worker.js','offline-inventory.json',
            'audio/drums/ATTRIBUTION.md','audio/drums/LICENSE.txt','audio/drums/manifest.json'}
expected.update(s['file'] for s in manifest['samples'])
files = sorted(p for p in BUILD.rglob('*') if p.is_file())
assets = [p for p in files if p.parent == (BUILD / 'assets')]
assert len(assets)>=2 and {p.suffix for p in assets}=={'.js','.css'}, assets
assert all(re.fullmatch(r'[A-Za-z0-9_-]+-[A-Za-z0-9_-]+\.(js|css)', p.name) for p in assets)
expected.update(str(p.relative_to(BUILD)) for p in assets)
assert {str(p.relative_to(BUILD)) for p in files}==expected
offline = json.loads((BUILD / 'offline-inventory.json').read_text())
assert offline['protocol'] == 'omb-samul-offline-v1'
worker_template = Path('build/samulOfflineWorker.js').read_text()
assert offline['workerHash'] == hashlib.sha256(worker_template.encode()).hexdigest()
release = {key: offline[key] for key in ['protocol', 'workerHash', 'files']}
assert offline['version'] == hashlib.sha256(json.dumps(release, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest()
assert (BUILD / 'offline-worker.js').read_text() == worker_template.replace('/* RELEASE */null', json.dumps(offline, separators=(',', ':'), ensure_ascii=False))
assert not re.search(r'\.skipWaiting\(|clients\.claim\(', worker_template)
offline_paths = {x['path'] for x in offline['files']}
assert len(offline_paths) == len(offline['files']) == 8
assert {'index.html','favicon.svg','icons.svg','app.webmanifest','offline-icon.svg'} <= offline_paths
assert sum(bool(re.fullmatch(r'assets/index-[A-Za-z0-9_-]+\.js', x)) for x in offline_paths) == 1
assert sum(bool(re.fullmatch(r'assets/index-[A-Za-z0-9_-]+\.css', x)) for x in offline_paths) == 1
assert sum(bool(re.fullmatch(r'assets/samul-entry-[A-Za-z0-9_-]+\.js', x)) for x in offline_paths) == 1
for item in offline['files']:
    data = (BUILD / item['path']).read_bytes()
    assert len(data) == item['bytes'] and hashlib.sha256(data).hexdigest() == item['sha256']
app_manifest = json.loads((BUILD / 'app.webmanifest').read_text())
assert app_manifest['start_url'] == app_manifest['scope'] == app_manifest['id'] == '/oh-my-band/'
assert app_manifest['name'] and app_manifest['short_name'] and app_manifest['icons'] == [{'src':'/oh-my-band/offline-icon.svg','sizes':'any','type':'image/svg+xml','purpose':'any maskable'}]
assert (BUILD / 'offline-icon.svg').read_text().startswith('<svg ')
sheet_chunks = [p for p in assets if p.name.startswith('sheetMusic-') and p.suffix == '.js']
assert len(sheet_chunks) == 1, 'Expected exactly one production sheetMusic JS chunk'
abcjs_license = Path('node_modules/abcjs/LICENSE.md').read_text()
assert abcjs_license.strip() and abcjs_license in sheet_chunks[0].read_text(), \
    'abcjs LICENSE.md full text missing from actual sheetMusic JS chunk'
for sample in manifest['samples']:
    for folder in [Path('public'), BUILD]:
        data=(Path(folder)/sample['file']).read_bytes()
        assert len(data)==sample['bytes'] and hashlib.sha256(data).hexdigest()==sample['sha256']

patterns = [rb'/Users/',rb'/home/',rb'/opt/homebrew/',rb'[A-Za-z]:\\Users\\',
            rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',
            rb'gh[pousr]_[A-Za-z0-9]{30,}',rb'sk-[A-Za-z0-9]{30,}',
            rb'AKIA[0-9A-Z]{16}']
scanned=[]
for path in files + [p for p in OUT.rglob('*') if p.is_file() and p.suffix!='.png' and p.name!='public-build-audit.json']:
    data=path.read_bytes()
    assert not any(re.search(pattern,data) for pattern in patterns), str(path)
    scanned.append('dist/' + str(path.relative_to(BUILD)) if path.is_relative_to(BUILD) else str(path))
html=(BUILD / 'index.html').read_text()
assert '/oh-my-band/audio/drums/ATTRIBUTION.md' in html and '%BASE_URL%' not in html
bundle='\n'.join(p.read_text() for p in assets if p.suffix=='.js')
assert 'raw.githubusercontent.com/ArunMichaelDsouza' not in bundle
for sample in manifest['samples']:
    assert '/oh-my-band/'+sample['file'] in bundle
result={'passed':True,'offlineVersion':offline['version'],'offlineVerifiedFiles':len(offline_paths),'offlineBytes':sum(x['bytes'] for x in offline['files']),'files':[{'path':str(p.relative_to(BUILD)),'bytes':p.stat().st_size,
        'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in files],
        'abcjsLicenseChunk':str(sheet_chunks[0].relative_to(BUILD)),
        'abcjsLicenseFullTextPreserved':True,
        'scannedEvidenceFiles':scanned,
        'excluded':'docs, reports, screenshots, logs, tests, source maps, source modules, node_modules, originals',
        'privacyCheck':'Personal home paths and common private-key/token formats absent; no credentials were read'}
RESULT.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print('PASS: exact production file allowlist, all sample hashes, base paths, privacy patterns, abcjs full license in sheetMusic chunk')
