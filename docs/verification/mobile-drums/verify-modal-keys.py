"""Normal trusted modal keyboard regression; no native-dialog diagnostic/control."""
import importlib.util,json,sys
from pathlib import Path
spec=importlib.util.spec_from_file_location('v',Path(__file__).with_name('verify-browser.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
p=sys.argv[1];out=Path(__file__).parent/'stage-one'/'revision'
js=lambda e:v.js(p,e)
c=lambda s:v.click(p,s)
v.cli(p,'viewport','--width','1280','--height','800')
v.cli(p,'reload');v.cli(p,'wait','--selector','.song-item');v.cli(p,'scroll','--direction','up','--amount','10000')
c('.drum-card');c('.control-card > summary');c('[data-mode="tempo"]');v.cli(p,'scroll','--direction','up','--amount','10000');c('.song-item:first-child');v.cli(p,'wait','--selector','.pad-kick')
c('#btn-play-pause-tempo');v.cli(p,'wait','--selector','#result-modal:not(.hidden)')
before=js("({active:document.activeElement.id,backgroundInert:document.getElementById('practice-view').inert})")
order=[]
for key in ['Tab','Shift+Tab','Tab','Tab','Tab','Tab']:
    v.cli(p,'keypress','--key',key)
    state=js("({active:document.activeElement.id,inside:!!document.activeElement.closest('#result-modal')})")
    assert state['inside'],state
    order.append({'key':key,**state})
# Native Enter on whichever visible result action has the keyboard focus.
for _ in range(3):
    if js('document.activeElement.id')=='btn-modal-wait-retry':break
    v.cli(p,'keypress','--key','Tab')
assert js('document.activeElement.id')=='btn-modal-wait-retry'
v.cli(p,'keypress','--key','Enter')
afterEnter=js("({modalHidden:document.getElementById('result-modal').classList.contains('hidden'),active:document.activeElement.id,progress:document.getElementById('drum-stat-progress').textContent,inert:document.getElementById('practice-view').inert,mode:document.getElementById('header-mode-badge').textContent})")
assert afterEnter['modalHidden'] and not afterEnter['inert'],afterEnter
assert afterEnter['mode']=='대기 연습' and afterEnter['progress']=='0/45',afterEnter
# A second natural MISS result provides the Escape close path, not a fake finish.
if js("document.getElementById('practice-view').classList.contains('active')"):
    c('#logo-home-trigger')
    if not js("document.querySelector('.control-card').open"):c('.control-card > summary')
    c('[data-mode="tempo"]');v.cli(p,'scroll','--direction','up','--amount','10000');c('.song-item:first-child');v.cli(p,'wait','--selector','.pad-kick')
    c('#btn-play-pause-tempo');v.cli(p,'wait','--selector','#result-modal:not(.hidden)');v.cli(p,'keypress','--key','Escape')
escape=js("({lobby:!document.getElementById('lobby-view').classList.contains('hidden'),active:document.activeElement.id,inert:document.getElementById('lobby-view').inert})")
bodyEscape=escape
if not escape['lobby']:
    v.cli(p,'keypress','--key','Tab');v.cli(p,'keypress','--key','Escape')
    escape=js("({lobby:!document.getElementById('lobby-view').classList.contains('hidden'),active:document.activeElement.id,inert:document.getElementById('lobby-view').inert})")
assert escape['lobby'] and not escape['inert'],escape
(out/'modal-keys.json').write_text(json.dumps({'method':'trusted keyboard after natural MISS result; no forced focus or native dialog control','automaticEntryAndReturn':'unconfirmed; final independent comparison pending','beforeKeys':before,'tabOrder':order,'afterEnter':afterEnter,'bodyEscape':bodyEscape,'afterTabThenEscape':escape},ensure_ascii=False,indent=2))
print('modal key access passed; automatic focus remains unconfirmed',flush=True)
