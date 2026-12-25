"""Trusted native Space/Enter after help Escape and instrument activations."""
import importlib.util,json,sys
from pathlib import Path
spec=importlib.util.spec_from_file_location('v',Path(__file__).with_name('verify-browser.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
p=sys.argv[1];out=Path(__file__).parent/'stage-one'/'revision'
js=lambda e:v.js(p,e)
c=lambda s:v.click(p,s)
v.cli(p,'viewport','--reset');v.cli(p,'viewport','--width','1280','--height','800')
v.cli(p,'reload');v.cli(p,'wait','--selector','.song-item');c('.song-item:first-child');v.cli(p,'wait','--selector','#sheet-music-container svg')
before=js("document.getElementById('btn-play-pause-tempo').textContent")
v.cli(p,'focus','--selector','#play-help');v.cli(p,'keypress','--key','Escape');v.cli(p,'keypress','--key','Space')
space=js("({open:!document.getElementById('play-help-tip').hidden,metro:document.getElementById('btn-play-pause-tempo').textContent})")
assert space['open'] and space['metro']==before,space
v.cli(p,'keypress','--key','Escape');v.cli(p,'keypress','--key','Enter')
enter=js("({open:!document.getElementById('play-help-tip').hidden,metro:document.getElementById('btn-play-pause-tempo').textContent})")
assert enter['open'] and enter['metro']==before,enter
v.cli(p,'keypress','--key','Escape');v.cli(p,'focus','--selector','.piano-key[data-note="60"]')
for key in ['Enter','Space']:v.cli(p,'keypress','--key',key)
piano=js("({progress:document.getElementById('stat-progress').textContent,metro:document.getElementById('btn-play-pause-tempo').textContent,active:document.querySelectorAll('.piano-key.active').length})")
assert '2 / 42' in piano['progress'] and piano['metro']==before and piano['active']==0,piano
c('#sheet-song-title');v.cli(p,'keypress','--key','Space')
background=js("document.getElementById('btn-play-pause-tempo').textContent");assert '정지' in background,background
v.cli(p,'keypress','--key','Space');c('#logo-home-trigger');c('.drum-card');c('.song-item:first-child')
v.cli(p,'wait','--selector','.pad-kick');v.cli(p,'wait','--text','드럼 준비 완료')
js("""(() => {window.__nativeSamples=0;const old=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){__nativeSamples++;return old.apply(this,a)};return true})()""")
v.cli(p,'focus','--selector','.pad-kick')
for key in ['Enter','Space']:v.cli(p,'keypress','--key',key)
drum=js("({samples:__nativeSamples,play:document.getElementById('btn-play-pause-tempo').textContent})")
assert drum['samples']==2 and '시작' in drum['play'],drum
(out/'native-input.json').write_text(json.dumps({'pianoBefore':before,'escapeSpace':space,'escapeEnter':enter,'pianoNative':piano,'backgroundSpace':background,'drumNative':drum},ensure_ascii=False,indent=2))
print('native input passed',flush=True)
