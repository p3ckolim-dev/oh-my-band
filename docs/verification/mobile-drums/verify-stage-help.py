"""Help pointer dismissal, focus, ARIA, geometry and trusted keyboard checks."""
import importlib.util
import json
from pathlib import Path
import sys
spec=importlib.util.spec_from_file_location('v',Path(__file__).with_name('verify-browser.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
p=sys.argv[1];v.OUT=Path(__file__).parent/'stage-one'
if len(sys.argv)>2:v.OUT/='revision'
js=lambda e:v.js(p,e)
c=lambda s:v.click(p,s)
out=[]
for w,h in [(390,844),(844,390),(1280,800)]:
    v.cli(p,'viewport','--width',str(w),'--height',str(h),*(['--mobile'] if w!=1280 else []))
    v.cli(p,'reload');v.cli(p,'scroll','--direction','up','--amount','10000')
    v.cli(p,'wait','--selector','.song-item')
    v.shot(p,f'after-lobby-{w}x{h}')
    c('.drum-card');c('.song-item:first-child')
    v.cli(p,'wait','--selector','.pad-kick');v.cli(p,'wait','--text','드럼 준비 완료')
    js('''(() => {window.__scheduled=0;const orig=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...a){__scheduled++;return orig.apply(this,a)};return true})()''')
    c('#play-help')
    opened=js("({open:!document.getElementById('play-help-tip').hidden,expanded:document.getElementById('play-help').getAttribute('aria-expanded'),name:document.getElementById('play-help').getAttribute('aria-label'),controls:document.getElementById('play-help').getAttribute('aria-controls'),describedby:document.getElementById('play-help').getAttribute('aria-describedby'),tip:document.getElementById('play-help-tip').getBoundingClientRect().toJSON(),pads:[...document.querySelectorAll('.drum-pad')].map(e=>e.getBoundingClientRect().toJSON())})")
    assert opened['open'] and opened['expanded']=='true',opened
    assert all(r['top']>=opened['tip']['bottom'] for r in opened['pads']),opened
    v.shot(p,f'help-{w}x{h}')
    c('.pad-snare')
    dismissed=js("({closed:document.getElementById('play-help-tip').hidden,audio:__scheduled,focus:document.activeElement.id})")
    assert dismissed=={'closed':True,'audio':0,'focus':'play-help'},dismissed
    # A fresh subsequent pad input must sound exactly once.
    c('.pad-snare');assert js('__scheduled')==1
    c('#play-help');v.cli(p,'keypress','--key','Escape')
    escape=js("({closed:document.getElementById('play-help-tip').hidden,focus:document.activeElement.id,audio:__scheduled})")
    assert escape=={'closed':True,'focus':'play-help','audio':1},escape
    v.cli(p,'keypress','--key','Enter');assert not js("document.getElementById('play-help-tip').hidden")
    v.cli(p,'keypress','--key','Space');assert js("document.getElementById('play-help-tip').hidden")
    out.append({'viewport':[w,h],'opened':opened,'outsidePadDismissal':dismissed,'escape':escape,'keyboardEnterSpace':True})
    (v.OUT/'help-raw.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
    print('help passed',w,h,flush=True)
