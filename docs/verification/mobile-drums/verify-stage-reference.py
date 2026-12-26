"""Record actual reference interactions; no source assets copied into the product."""
import importlib.util
import json
from pathlib import Path
import sys
spec=importlib.util.spec_from_file_location('v',Path(__file__).with_name('verify-browser.py'))
v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)
p=sys.argv[1];v.OUT=Path(__file__).parent/'stage-one'
v.cli(p,'viewport','--width','1280','--height','800')
v.cli(p,'goto','--url','https://astryx.atmeta.com/')
v.shot(p,'astryx-home')
v.cli(p,'goto','--url','https://astryx.atmeta.com/components/InfoTip')
v.cli(p,'wait','--selector','button[aria-label="About this metric"]')
sel='button[aria-label="About this metric"]'
state="""(() => {const b=document.querySelector('button[aria-label="About this metric"]'); const t=document.querySelector('[role=tooltip]');return {url:location.href,expanded:b.getAttribute('aria-expanded'),focus:document.activeElement===b,tooltipPresent:!!t,button:{font:getComputedStyle(b).fontFamily,color:getComputedStyle(b).color,radius:getComputedStyle(b).borderRadius},tooltip:t?{font:getComputedStyle(t).fontSize,padding:getComputedStyle(t).padding,background:getComputedStyle(t).backgroundColor}:null}})()"""
log=[]
for name,args in [('hover',('hover','--selector',sel)),('focus',('focus','--selector',sel)),('pin',('keypress','--key','Enter')),('escape',('keypress','--key','Escape'))]:
    v.cli(p,*args);log.append({'action':name,'observed':v.js(p,state)})
v.cli(p,'viewport','--width','390','--height','844','--mobile')
v.click(p,sel);log.append({'action':'mobile viewport click pin, mouse emulation','observed':v.js(p,state)})
v.shot(p,'astryx-infotip')
v.cli(p,'mouse','click','--x','20','--y','250');log.append({'action':'outside pointer click','observed':v.js(p,state)})
(v.OUT/'astryx-observations.json').write_text(json.dumps(log,ensure_ascii=False,indent=2))
print('reference observed',flush=True)
