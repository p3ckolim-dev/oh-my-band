"""Final immutable production UI trials; trusted screen input, no engine calls."""
import importlib.util
import json
from pathlib import Path
import sys
import time
import subprocess
spec=importlib.util.spec_from_file_location('v',Path(__file__).with_name('verify-browser.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
p,case=sys.argv[1:3];v.OUT=Path(__file__).parent/'stage-one'/'revision';v.OUT.mkdir(exist_ok=True)
if len(sys.argv)>3:
    v.OUT/=sys.argv[3];v.OUT.mkdir(exist_ok=True)
js=lambda e:v.js(p,e)
c=lambda s:v.click(p,s)
rect="""(selector) => {const e=document.querySelector(selector),r=e.getBoundingClientRect();return {selector,x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right,visible:!!r.width&&r.y>=0&&r.bottom<=innerHeight&&r.right<=innerWidth,ownsCenter:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest(selector)===e}}"""
records=[]
baseURL=js('location.href')
sizes=[(390,844),(844,390),(1280,800)] if case=='clean' else ([(390,844)] if case=='wrong' else [(844,390)])
for w,h in sizes:
    # A fresh task-owned tab avoids inherited visual zoom across viewport changes.
    created=json.loads(subprocess.check_output([v.ORCA,'tab','create','--url',baseURL,'--json'],text=True))
    p=created['result']['browserPageId']
    v.cli(p,'viewport','--width',str(w),'--height',str(h),*(['--mobile'] if w!=1280 else []))
    v.cli(p,'reload');v.cli(p,'scroll','--direction','up','--amount','10000')
    v.cli(p,'wait','--selector','.song-item')
    assert js('visualViewport.scale')==1
    v.shot(p,f'{case}-lobby-{w}x{h}')
    first=js(f"({rect})('.song-item:first-child')")
    if w==844:assert first['visible'] and first['ownsCenter'],first
    c('.drum-card')
    if case=='miss':
        c('.control-card > summary');c('[data-mode="tempo"]')
        v.cli(p,'scroll','--direction','up','--amount','10000')
    c('.song-item:first-child')
    v.cli(p,'wait','--selector','.pad-kick')
    v.cli(p,'wait','--text','드럼 준비 완료')
    js("""(async () => {window.__revision={inputs:[],samples:0,ticks:[]};document.addEventListener('pointerdown',e=>__revision.inputs.push({pad:e.target.closest('.drum-pad')?.dataset.drum,trusted:e.isTrusted,at:performance.now()}),true);const old=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){__revision.samples++;return old.apply(this,a)};
      const oldTick=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...a){__revision.ticks.push({clock:this.context.currentTime,scheduled:a[0]??null,at:performance.now()});return oldTick.apply(this,a)};
      const url=performance.getEntriesByType('resource').find(r=>r.name.includes('/assets/drumEngine-')).name;
      const {DrumEngine}=await import(url);const finish=DrumEngine.prototype.finish;
      DrumEngine.prototype.finish=function(...a){__revision.engineAtNaturalFinish={mistakeMeasures:[...this.mistakeMeasures],accuracy:this.getOverallAccuracy(),total:this.totalNotesCount,notes:this.notesList.map(n=>({type:n.type,played:n.played,rating:n.rating}))};return finish.apply(this,a)};return true})()""")
    layout=js(f"['.feedback-bar','.feedback-right','.drum-kit-card','.drum-canvas-card',...['crash','hihat','tom','snare','kick'].map(s=>'.pad-'+s)].map({rect})")
    if w==1280:assert layout[1]['bottom']<layout[2]['y'],layout
    assert all(r['visible'] and r['ownsCenter'] for r in layout[4:]),layout
    v.shot(p,f'{case}-practice-{w}x{h}')
    c('#play-help');v.shot(p,f'{case}-help-{w}x{h}')
    helpText=js("document.getElementById('play-help-tip').textContent")
    c('.pad-kick')
    assert js('__revision.samples')==0
    assert js("document.activeElement.id")=='play-help'
    c('.pad-kick');assert js('__revision.samples')==1
    # Click background to preserve global Enter behavior and avoid focused pad Space.
    c('.drum-stats')
    v.cli(p,'keypress','--key','Enter')
    if case!='miss':
        time.sleep(3)
        if case=='wrong':c('.pad-snare')
        for n in range(45):
            drum=js("document.getElementById('target-note-name').textContent").split(' + ')[0].lower()
            assert drum in ['kick','hihat','snare','tom','crash'],drum
            c('.pad-'+drum)
    v.cli(p,'wait','--selector','#result-modal:not(.hidden)')
    state=js(f"({{text:document.getElementById('result-modal').innerText,review:!document.getElementById('btn-modal-wait-retry').hidden,reviewText:document.getElementById('modal-drum-review').textContent,retry:({rect})('#btn-modal-retry'),focus:document.activeElement.id,events:__revision}})")
    assert state['retry']['visible'] and state['retry']['ownsCenter'],state
    assert state['review']==(case!='clean'),state
    assert bool(state['events']['engineAtNaturalFinish']['mistakeMeasures'])==(case!='clean'),state
    assert ('0 / 45' in state['text']) if case=='miss' else ('45 / 45' in state['text'] and '100%' in state['text']),state
    if case=='wrong':assert '다시 볼 마디: 1' in state['reviewText'],state
    v.shot(p,f'{case}-result-{w}x{h}')
    # Observe real Tab access and wrap, without treating automatic focus as passed.
    v.cli(p,'keypress','--key','Tab')
    tab=js("document.activeElement.closest('#result-modal')!==null")
    assert tab
    c('#btn-modal-retry')
    retry=js("({progress:document.getElementById('drum-stat-progress').textContent,focus:document.activeElement.id,inert:document.getElementById('practice-view').inert})")
    assert retry['progress']=='0/45' and not retry['inert'],retry
    v.shot(p,f'{case}-retry-{w}x{h}')
    c('#logo-home-trigger');c('.piano-card');c('.song-item:first-child')
    v.cli(p,'wait','--selector','#sheet-music-container svg')
    pianoLayout=js('({width:innerWidth,documentWidth:document.documentElement.scrollWidth,scale:visualViewport.scale})')
    assert pianoLayout['width']==w and pianoLayout['documentWidth']<=w+1,pianoLayout
    v.shot(p,f'{case}-piano-{w}x{h}')
    records.append({'viewport':[w,h],'url':baseURL,'firstSong':first,'practiceLayout':layout,'help':helpText,'result':state,'tabInside':tab,'retry':retry,'pianoLayout':pianoLayout})
    (v.OUT/f'{case}-ui.json').write_text(json.dumps({'method':'trusted browser mouse and keyboard; mobile viewport emulation; no physical touch or acoustic measurement','records':records},ensure_ascii=False,indent=2))
    print(case,w,h,'passed',flush=True)
