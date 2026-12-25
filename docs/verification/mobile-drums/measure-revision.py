"""Matched navigation and browser decode readiness; independent of CLI delays."""
import importlib.util
import json
from pathlib import Path
import sys
spec=importlib.util.spec_from_file_location('v',Path(__file__).with_name('verify-browser.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
p,label=sys.argv[1:3]
out=Path(__file__).parent/'stage-one'/'revision';out.mkdir(exist_ok=True)
records=[]
for trial in range(3):
    v.cli(p,'viewport','--reset')
    v.cli(p,'viewport','--width','390','--height','844','--mobile')
    v.cli(p,'reload');v.cli(p,'scroll','--direction','up','--amount','10000')
    v.cli(p,'wait','--selector','.song-item')
    v.js(p,"document.fonts.ready.then(()=>({status:document.fonts.status}))")
    initial=v.js(p,"""(() => {const n=performance.getEntriesByType('navigation')[0];return {
      navigation:{transfer:n.transferSize,encoded:n.encodedBodySize,decoded:n.decodedBodySize,domReadyMs:n.domContentLoadedEventEnd},
      resources:performance.getEntriesByType('resource').map(r=>({path:new URL(r.name).pathname,external:new URL(r.name).origin!==location.origin,transfer:r.transferSize,encoded:r.encodedBodySize,decoded:r.decodedBodySize})),
      pianoSampleRequests:performance.getEntriesByType('resource').filter(r=>r.name.includes('/audio/')).length};})()""")
    v.js(p,"""(() => {window.__initialCount=performance.getEntriesByType('resource').length;window.__ready={start:null,decoded:[]};
      document.addEventListener('pointerdown',e=>{if(e.target.closest('.drum-card'))__ready.start=performance.now()},true);
      const original=BaseAudioContext.prototype.decodeAudioData;
      BaseAudioContext.prototype.decodeAudioData=function(...a){const result=original.apply(this,a);return result.then(buffer=>{
        __ready.decoded.push({at:performance.now(),state:this.state,seconds:buffer.duration});
        if(__ready.decoded.length===5)__ready.end=performance.now();return buffer;})};return true;})()""")
    v.click(p,'.drum-card')
    v.cli(p,'wait','--text','드럼 준비 완료' if label=='final' else '화면 패드')
    ready=v.js(p,"""({startEvent:'trusted pointerdown on drum selection',endEvent:'all five existing sample decodeAudioData promises resolved',...__ready,
      readyMs:__ready.end!=null?__ready.end-__ready.start:null,
      resources:performance.getEntriesByType('resource').slice(__initialCount).map(r=>({path:new URL(r.name).pathname,transfer:r.transferSize,encoded:r.encodedBodySize,decoded:r.decodedBodySize,duration:r.duration}))})""")
    assert ready['start'] is not None and len(ready['decoded'])==5,ready
    v.cli(p,'reload');v.cli(p,'wait','--selector','.song-item')
    v.js(p,"""(() => {window.__piano={start:null,end:null};window.__initialCount=performance.getEntriesByType('resource').length;
      document.addEventListener('pointerdown',e=>{if(e.target.closest('.song-item'))__piano.start=performance.now()},true);
      const observer=new MutationObserver(()=>{if(document.querySelector('#sheet-music-container svg')){__piano.end=performance.now();observer.disconnect()}});
      observer.observe(document.getElementById('sheet-music-container'),{childList:true,subtree:true});return true})()""")
    v.click(p,'.song-item:first-child');v.cli(p,'wait','--selector','#sheet-music-container svg')
    piano=v.js(p,"""({...__piano,readyMs:__piano.end-__piano.start,startEvent:'trusted pointerdown on first piano song',endEvent:'sheet SVG mutation observed',resources:performance.getEntriesByType('resource').slice(__initialCount).map(r=>({path:new URL(r.name).pathname,transfer:r.transferSize,encoded:r.encodedBodySize,decoded:r.decodedBodySize}))})""")
    records.append({'trial':trial+1,'initial':initial,'drumReady':ready,'pianoReady':piano})
    (out/f'{label}-readiness.json').write_text(json.dumps({'conditions':{'trials':3,'viewport':[390,844],'network':'uncompressed localhost, Cache-Control:no-store','CPU':'unthrottled','song':'Basic 8-Beat Rock, wait, 90 BPM','readiness':'browser sample decode only; not first acoustic output or human minimum; no capture waiting included','physicalLatency':None,'foregroundFPS':None},'records':records},ensure_ascii=False,indent=2))
    print(label,'readiness',trial+1,ready['readyMs'],flush=True)
