"""Real partial-play/pause screenshots; separate from the 45-note completions."""
import importlib.util,json,subprocess,sys,time
from pathlib import Path
spec=importlib.util.spec_from_file_location('v',Path(__file__).with_name('verify-browser.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
base=sys.argv[1];v.OUT=Path(__file__).parent/'stage-one'/'revision'/'final'
records=[]
for w,h in [(390,844),(844,390),(1280,800)]:
    p=json.loads(subprocess.check_output([v.ORCA,'tab','create','--url',base,'--json'],text=True))['result']['browserPageId']
    v.cli(p,'viewport','--width',str(w),'--height',str(h),*(['--mobile'] if w!=1280 else []))
    v.cli(p,'reload');v.cli(p,'wait','--selector','.song-item')
    v.click(p,'.drum-card');v.click(p,'.song-item:first-child');v.cli(p,'wait','--selector','.pad-kick');v.cli(p,'wait','--text','드럼 준비 완료')
    v.js(p,"""(async () => {const u=performance.getEntriesByType('resource').find(r=>r.name.includes('/assets/drumEngine-')).name;const {DrumEngine}=await import(u);const draw=DrumEngine.prototype.draw;DrumEngine.prototype.draw=function(...a){window.__playingEngine=this;return draw.apply(this,a)};return true})()""")
    v.click(p,'#btn-play-pause-tempo');time.sleep(3)
    v.click(p,'.pad-kick');v.click(p,'.pad-hihat')
    state=v.js(p,"""(() => {const rect=s=>document.querySelector(s).getBoundingClientRect().toJSON();return {viewport:[innerWidth,innerHeight],progress:document.getElementById('drum-stat-progress').textContent,stopText:document.getElementById('btn-play-pause-tempo').textContent,stop:rect('#btn-play-pause-tempo'),next:rect('.feedback-left'),rating:rect('.drum-rating-container'),playing:__playingEngine.isPlaying}})()""")
    assert state['playing'] and '일시정지' in state['stopText'],state
    assert state['stop']['y']>=64 and state['stop']['bottom']<=h and state['stop']['right']<=w,state
    assert state['next']['bottom']<state['rating']['y'] or state['next']['x']>=state['rating']['right'],state
    v.shot(p,f'playing-{w}x{h}')
    v.click(p,'#btn-play-pause-tempo')
    before=v.js(p,'({beat:__playingEngine.currentBeat,audioClock:__playingEngine.drumAudio.ctx.currentTime,playing:__playingEngine.isPlaying})')
    time.sleep(.5)
    after=v.js(p,'({beat:__playingEngine.currentBeat,audioClock:__playingEngine.drumAudio.ctx.currentTime,playing:__playingEngine.isPlaying})')
    assert not after['playing'] and before['beat']==after['beat'],(before,after)
    records.append({'viewport':[w,h],'partialPlaying':state,'pausedBefore':before,'pausedAfter':after})
    (v.OUT/'playing-layout.json').write_text(json.dumps({'method':'trusted UI partial play and pause; no clock edits or synthetic completion','records':records},ensure_ascii=False,indent=2))
    print('playing layout',w,h,'passed',flush=True)
