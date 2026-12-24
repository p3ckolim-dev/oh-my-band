"""Navigation upper bound and forced-fetch bytes; separate from warm UI trials."""
import importlib.util
import json
from pathlib import Path
import sys
spec=importlib.util.spec_from_file_location('v',Path(__file__).with_name('verify-browser.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
p,label=sys.argv[1:3];v.OUT=Path(__file__).parent/'stage-one'
v.cli(p,'viewport','--width','390','--height','844','--mobile');v.cli(p,'reload');v.cli(p,'scroll','--direction','up','--amount','10000')
data=v.js(p,"""(async () => {
 const n=performance.getEntriesByType('navigation')[0];
 const urls=[location.href,...[...document.querySelectorAll('script[src],link[rel=stylesheet]')].map(e=>e.src||e.href)].filter(u=>new URL(u).origin===location.origin);
 const files=[];
 for(const url of urls){const r=await fetch(url,{cache:'reload'});files.push({path:new URL(url).pathname,bodyBytes:(await r.arrayBuffer()).byteLength,status:r.status})}
 return {domReadyMs:n.domContentLoadedEventEnd,observedActionableAtMs:performance.now(),method:'one navigation; DOMContentLoaded is a lower-level upper bound on module init, observedActionable includes CLI overhead; forced-fetch body bytes are a separate byte budget, not warm transfer',files,resources:performance.getEntriesByType('resource').map(r=>({path:new URL(r.name).pathname,transfer:r.transferSize,encoded:r.encodedBodySize,decoded:r.decodedBodySize,duration:r.duration}))};
})()""")
v.click(p,'.drum-card');v.click(p,'.song-item:first-child')
data['instrument']=v.js(p,"""({readyObservedMs:performance.now(),requests:performance.getEntriesByType('resource').filter(r=>r.name.includes('/audio/drums/')).map(r=>({path:new URL(r.name).pathname,transfer:r.transferSize,encoded:r.encodedBodySize,decoded:r.decodedBodySize,duration:r.duration})),status:document.getElementById('sample-status')?.innerText??null})""")
(v.OUT/f'{label}-budget.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
print(label,'budget saved',flush=True)
