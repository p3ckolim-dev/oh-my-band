"""Trusted retry clicks against delayed/corrupt HTTP sample responses."""
import importlib.util
import json
from pathlib import Path
import sys
import time
spec=importlib.util.spec_from_file_location('v',Path(__file__).with_name('verify-browser.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
p=sys.argv[1];out=Path(__file__).parent/'stage-one'/'revision';v.OUT=out
js=lambda e:v.js(p,e)
c=lambda s:v.click(p,s)
status="({text:document.getElementById('sample-status').innerText,retry:!document.getElementById('retry-samples').hidden})"
records=[]
for mode in ['old-failure','old-success']:
    v.cli(p,'viewport','--reset');v.cli(p,'viewport','--width','844','--height','390','--mobile')
    v.cli(p,'reload');v.cli(p,'scroll','--direction','up','--amount','10000')
    v.cli(p,'wait','--selector','.song-item')
    js(f"fetch('/__reset?mode={mode}').then(r=>r.text())")
    c('.drum-card')
    v.cli(p,'wait','--selector','#retry-samples:not([hidden])')
    failure=js(status);assert failure['retry'] and '실패' in failure['text'],failure
    failureRect=js("(() => {const r=document.getElementById('retry-samples').getBoundingClientRect();return {top:r.top,bottom:r.bottom,visible:r.top>=64&&r.bottom<=innerHeight}})()")
    assert failureRect['visible'],failureRect
    v.shot(p,'error-'+mode)
    c('#retry-samples');c('#retry-samples')
    v.cli(p,'wait','--text','드럼 준비 완료' if mode=='old-failure' else '음원 준비 실패')
    latest=js(status)
    assert latest['retry']==(mode=='old-success'),latest
    js("fetch('/__release').then(r=>r.text())")
    time.sleep(.3)
    settled=js(status)
    assert settled==latest,{'latest':latest,'settled':settled}
    server=js("fetch('/__state').then(r=>r.json())")
    assert server['log'][2]['settled']<server['log'][1]['settled'],server
    # Restore the failed latest attempt with a real fourth request.
    if mode=='old-success':
        c('#retry-samples')
        v.cli(p,'wait','--text','드럼 준비 완료')
    recovered=js(status);assert not recovered['retry'] and '준비 완료' in recovered['text'],recovered
    c('.song-item:first-child')
    js("""(() => {window.__kickSamples=0;const old=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){__kickSamples++;return old.apply(this,a)};return true})()""")
    c('.pad-kick');assert js('__kickSamples')==1
    v.shot(p,'retry-'+mode)
    records.append({'mode':mode,'initialFailure':failure,'failureButtonRect':failureRect,'latestBeforeRelease':latest,'afterOldRelease':settled,'server':server,'recovered':recovered,'kickSampleStarts':1})
(out/'retry-ordering.json').write_text(json.dumps(records,ensure_ascii=False,indent=2))
print('both HTTP retry orderings passed',flush=True)
