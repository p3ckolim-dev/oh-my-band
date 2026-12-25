"""Single authoritative manifest/summary from immutable production build files."""
import gzip
import hashlib
import json
from pathlib import Path
import re
import statistics
import subprocess
import sys
out=Path(__file__).parent/'stage-one'/'revision'
build,baseline=map(Path,sys.argv[1:3])
sha=sys.argv[3] if len(sys.argv)>3 else subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()
assert not subprocess.check_output(['git','diff','--name-only',sha,'--','index.html','src','public','package.json','package-lock.json','vite.config.js']), 'Product source changed after fixed build'
def inventory(root):
    files=[{'path':str(p.relative_to(root)),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'gzipBytes':len(gzip.compress(p.read_bytes(),mtime=0))} for p in sorted(root.rglob('*')) if p.is_file()]
    html=(root/'index.html').read_text()
    initial=['index.html']+[s.removeprefix('/oh-my-band/') for s in re.findall(r'(?:src|href)="([^"]+)"',html) if s.startswith('/oh-my-band/') and s.endswith(('.js','.css'))]
    return {'files':files,'initialFiles':initial,'initialBodyBytes':sum(f['bytes'] for f in files if f['path'] in initial),'initialGzipBudgetBytes':sum(f['gzipBytes'] for f in files if f['path'] in initial),'allHtmlJsCssBytes':sum(f['bytes'] for f in files if f['path']=='index.html' or f['path'].endswith(('.js','.css')))}
manifest={'productSHA':sha,'baselineSHA':'cafb56c4939c5d586be2f30df0d580c7348b80c7','build':inventory(build),'baseline':inventory(baseline),'compression':'actual server: none; gzipBytes is a separate offline budget, not observed HTTP transfer'}
(out/'build-manifest.json').write_text(json.dumps(manifest,indent=2))
summary={'productSHA':sha,'manifest':'revision/build-manifest.json','baselineSHA':manifest['baselineSHA'],'physicalTouchToAcousticMs':None,'foregroundFPS':None,'audioOutputDrift':None}
for label in ['baseline','final']:
    records=json.loads((out/f'{label}-readiness.json').read_text())['records']
    summary[label]={'initialBodyBytes':manifest['baseline' if label=='baseline' else 'build']['initialBodyBytes'],'observedInitialTransferBytes':[r['initial']['navigation']['transfer']+sum(x['transfer'] for x in r['initial']['resources']) for r in records], 'externalInitialRequests':[sum(x['external'] for x in r['initial']['resources']) for r in records], 'initialRequests':[1+len(r['initial']['resources']) for r in records], 'drumAdditionalRequests':[len(r['drumReady']['resources']) for r in records], 'drumAdditionalBodyBytes':[sum(x['encoded'] for x in r['drumReady']['resources']) for r in records], 'drumDecodeReadinessMs':[r['drumReady']['readyMs'] for r in records], 'drumDecodeMedianMs':statistics.median(r['drumReady']['readyMs'] for r in records), 'pianoAdditionalRequests':[len(r['pianoReady']['resources']) for r in records], 'pianoAdditionalBodyBytes':[sum(x['encoded'] for x in r['pianoReady']['resources']) for r in records], 'pianoSheetReadyMs':[r['pianoReady']['readyMs'] for r in records], 'pianoSheetMedianMs':statistics.median(r['pianoReady']['readyMs'] for r in records)}
summary['transferLimitation']='Uncompressed, Cache-Control:no-store localhost. Observed Navigation/Resource Timing transferSize sum, not packet-level wire bytes. Cross-origin font CSS timing can be unavailable, so baseline external-byte total is unknown. Final observed initial page resources are local. Browser-chrome/favicon traffic outside page timing is not counted. Requests include navigation.'
(out/'summary.json').write_text(json.dumps(summary,indent=2))
old=out.parent/'summary.json'
data=json.loads(old.read_text());data['authoritativeRevision']=summary;old.write_text(json.dumps(data,indent=2))
print(json.dumps(summary,indent=2))
