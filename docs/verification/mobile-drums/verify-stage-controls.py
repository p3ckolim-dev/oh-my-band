"""Trusted controls and explicitly synthetic burst/chord checks, production build."""
import importlib.util
import json
from pathlib import Path
import sys
spec=importlib.util.spec_from_file_location('v',Path(__file__).with_name('verify-browser.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
p,label=sys.argv[1:3]
v.OUT=Path(__file__).parent/'stage-one'
if len(sys.argv)>3:v.OUT/='revision'
js=lambda e:v.js(p,e)
c=lambda s:v.click(p,s)
v.cli(p,'viewport','--width','1280','--height','800')
v.cli(p,'reload');v.cli(p,'scroll','--direction','up','--amount','10000');c('.drum-card');c('.song-item:first-child')
v.cli(p,'wait','--selector','.pad-kick');v.cli(p,'wait','--text','드럼 준비 완료')
js('''(() => {window.__control={events:[],audio:[],permissions:[]};
 for(const type of ['pointerdown','keydown'])document.addEventListener(type,e=>__control.events.push({type,code:e.code,pad:e.target.closest('.drum-pad')?.dataset.drum,trusted:e.isTrusted,at:performance.now()}),true);
 const orig=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){__control.audio.push(performance.now());return orig.apply(this,a)};
 navigator.mediaDevices.getUserMedia=()=>{__control.permissions.push('mic');return Promise.reject(Error('test guard'))};
 navigator.requestMIDIAccess=()=>{__control.permissions.push('midi');return Promise.reject(Error('test guard'))};return true;})()''')
c('.drum-kit-card .panel-title')
for key in ['s','d','j','k','Space']:v.cli(p,'keypress','--key',key)
keyboard=js('JSON.parse(JSON.stringify(__control))')
burst=js('''(() => {const begin=__control.audio.length;
 for(let i=0;i<20;i++)document.querySelector('.pad-snare').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch',pointerId:i+1,button:0}));
 for(const type of ['kick','hihat'])document.querySelector('.pad-'+type).dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch',pointerId:50,button:0}));
 return {method:'synthetic same-task burst 20 + chord 2, not physical touch',requested:22,scheduled:__control.audio.length-begin};})()''')
assert burst['scheduled']==22,burst
c('#logo-home-trigger');c('.piano-card');c('.song-item:first-child')
before=js("document.getElementById('stat-progress').textContent")
c('.piano-key[data-note="60"]')
piano=js("({progress:document.getElementById('stat-progress').textContent,played:document.getElementById('played-note-name').textContent,svg:!!document.querySelector('#sheet-music-container svg')})")
c('#btn-play-pause-tempo');metro=js("document.getElementById('btn-play-pause-tempo').textContent");c('#btn-play-pause-tempo')
c('#btn-demo-autoplay');demo=js("document.getElementById('btn-demo-autoplay').textContent");c('#btn-demo-autoplay')
log={'keyboard':keyboard,'burst':burst,'piano':{'before':before,**piano,'metro':metro,'demo':demo},'permissions':js('__control.permissions')}
(v.OUT/f'{label}-controls.json').write_text(json.dumps(log,ensure_ascii=False,indent=2))
assert piano['played']=='C4' and piano['svg'] and '정지' in metro and '정지' in demo,log
assert not log['permissions'],log
print(label,'controls passed',flush=True)
