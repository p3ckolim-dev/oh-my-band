"""Production before/after evidence using trusted Orca inputs, no game clock edits.
Run: python3 .../verify-stage-one.py PAGE LABEL. No physical latency claim.
"""
import importlib.util
import json
from pathlib import Path
import sys
import time

spec = importlib.util.spec_from_file_location('previous', Path(__file__).with_name('verify-browser.py'))
v = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v)
page, label = sys.argv[1:3]
v.OUT = Path(__file__).parent / 'stage-one'
v.OUT.mkdir(exist_ok=True)
js = lambda expression: v.js(page, expression)
click = lambda selector: v.click(page, selector)
records = []
sizes = [(390,844),(844,390),(1280,800)]
if len(sys.argv) > 3:
    sizes = [size for size in sizes if size[0] == int(sys.argv[3])]
for width, height in sizes:
    v.cli(page,'viewport','--width',str(width),'--height',str(height), *(['--mobile'] if width!=1280 else []))
    v.cli(page,'reload')
    v.cli(page,'scroll','--direction','up','--amount','10000')
    js('''(() => {
      window.__evidence={inputs:[],audio:[],frames:[],longTasks:[]};
      document.addEventListener('pointerdown',e=>__evidence.inputs.push({trusted:e.isTrusted,type:e.pointerType,pad:e.target.closest('.drum-pad')?.dataset.drum,at:performance.now()}),true);
      const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){__evidence.audio.push({at:performance.now(),clock:this.context.currentTime,scheduled:args[0]??null});return start.apply(this,args)};
      let last; function frame(t){if(last)__evidence.frames.push(t-last);last=t;requestAnimationFrame(frame)}requestAnimationFrame(frame);
      new PerformanceObserver(l=>__evidence.longTasks.push(...l.getEntries().map(e=>({at:e.startTime,duration:e.duration})))).observe({type:'longtask',buffered:true});
      return true;
    })()''')
    v.shot(page,f'{label}-lobby-{width}x{height}')
    initial=js("performance.getEntriesByType('resource').map(r=>({name:new URL(r.name).pathname,bytes:r.transferSize,duration:r.duration}))")
    click('.drum-card')
    click('.song-item:first-child')
    ready=js("({at:performance.now(),target:document.getElementById('target-note-name').textContent,requests:performance.getEntriesByType('resource').filter(r=>r.name.includes('/audio/')).map(r=>({name:new URL(r.name).pathname,bytes:r.transferSize,duration:r.duration}))})")
    v.shot(page,f'{label}-ready-{width}x{height}')
    # All five pad controls, trusted browser pointer input, before scoring starts.
    for drum in ['kick','snare','hihat','tom','crash']:click('.pad-'+drum)
    click('#btn-play-pause-tempo')
    # Wait mode advances only when actual screen pad input matches a note.
    # Wait for count-in in real time, then follow highlighted target pads.
    time.sleep(3)
    for n in range(45):
        state=js("({target:document.getElementById('target-note-name').textContent,progress:document.getElementById('stat-progress').textContent})")
        drum=state['target'].split(' + ')[0].strip().lower()
        assert drum in ['kick','snare','hihat','tom','crash'],state
        click('.pad-'+drum)
        if n==1:v.shot(page,f'{label}-playing-{width}x{height}')
    v.cli(page,'wait','--selector','#result-modal:not(.hidden)')
    result=js("document.getElementById('result-modal').innerText")
    assert '45 / 45' in result and '100%' in result,result
    v.shot(page,f'{label}-result-{width}x{height}')
    metrics=js('JSON.parse(JSON.stringify(__evidence))')
    modalFocus=js("({focus:document.activeElement.id,backgroundInert:document.getElementById('practice-view').inert})")
    click('#btn-modal-retry')
    retry=js("({progress:document.getElementById('stat-progress').textContent,played:document.getElementById('played-note-name').textContent})")
    v.shot(page,f'{label}-retry-{width}x{height}')
    records.append(dict(viewport=[width,height],initial=initial,ready=ready,result=result,retry=retry,metrics=metrics,modalFocus=modalFocus))
    (v.OUT/f'{label}-raw.json').write_text(json.dumps({'conditions':{'browser':'Orca Chromium desktop','network':'localhost, no throttle','CPU':'no throttle','cache':'reload, cache may be warm; transferSize=0 is cached or unavailable','trials':1,'song':'Basic 8-Beat Rock, 90 BPM, wait mode','input':'trusted mouse on mobile viewport emulation; not physical touch','physicalLatency':None,'audioOutputDrift':None,'audioDropouts':None},'records':records},ensure_ascii=False,indent=2))
    print(label,width,height,'45/45',flush=True)
