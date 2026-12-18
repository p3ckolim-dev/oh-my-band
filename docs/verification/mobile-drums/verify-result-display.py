"""Verify the CSS-only result fix with trusted pads, wheel input and retry.

Preserves all earlier evidence. No synthetic events or engine/clock mutations.
One fresh 844x390 direct run supplies an actual result for all three sizes;
a separate natural-time, unplayed tempo run supplies the missed-measure result.
"""
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import time

sys.dont_write_bytecode = True
SPEC=importlib.util.spec_from_file_location('followup',Path(__file__).with_name('verify-followup.py'))
f=importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(f)
v=f.v
v.OUT=v.OUT/'display-fix'
v.OUT.mkdir(exist_ok=True)

SCROLL_OBSERVER="""(() => {
  window.__wheelLog=[];window.__scrollLog=[];
  document.addEventListener('wheel',e=>window.__wheelLog.push({trusted:e.isTrusted,
    at:performance.now(),deltaY:e.deltaY,x:e.clientX,y:e.clientY,
    target:e.target.id||e.target.className}),{capture:true,passive:true});
  document.addEventListener('scroll',e=>window.__scrollLog.push({trusted:e.isTrusted,
    at:performance.now(),target:e.target.id||e.target.className,scrollTop:e.target.scrollTop}),true);
  return true;
})()"""

REVIEW_LAYOUT="""(() => {
  const review=document.getElementById('modal-drum-review');
  const modal=document.querySelector('#result-modal .modal-content');
  const r=review.getBoundingClientRect(),m=modal.getBoundingClientRect();
  const css=getComputedStyle(review);
  return {text:review.textContent,display:css.display,visibility:css.visibility,
    rect:{x:r.x,y:r.y,width:r.width,height:r.height},
    fullyVisible:css.display!=='none'&&css.visibility==='visible'&&r.width>0&&r.height>0&&
      r.top>=Math.max(0,m.top)&&r.bottom<=Math.min(innerHeight,m.bottom),
    centerOwned:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===review};
})()"""


def viewport(width,height):
    v.cli(v.AFTER,'viewport','--width',str(width),'--height',str(height),
          *(['--mobile'] if width<900 else []))


def wheel(amount):
    before=v.js(v.AFTER,f.MODAL_LAYOUT)
    r=before['modal']
    v.cli(v.AFTER,'mouse','move','--x',str(r['x']+r['width']/2),'--y',str(r['y']+r['height']/2))
    v.cli(v.AFTER,'mouse','wheel','--dy',str(amount))
    # Wheel dispatch returns before its next rendered frame on some Orca builds.
    time.sleep(.25)
    return {'command':'orca mouse wheel --dy '+str(amount),'before':before,
            'after':v.js(v.AFTER,f.MODAL_LAYOUT)}


def capture_result(kind,width,height):
    viewport(width,height)
    size=f'{width}x{height}'
    top=wheel(-1000)
    v.shot(v.AFTER,f'{kind}-result-top-{size}')
    bottom=wheel(1000)
    review=v.js(v.AFTER,REVIEW_LAYOUT)
    modal=v.js(v.AFTER,f.MODAL_LAYOUT)
    assert review['fullyVisible'] and review['centerOwned'],review
    assert modal['retryFullyVisible'] and modal['retryCenterOwned'],modal
    assert modal['clientWidth']==modal['scrollWidth'],modal
    s=f.state()
    assert review['text'] in s['result'],s
    expected='점수 4500 · 최대 콤보 45 · 모든 노트를 연주했어요!' if kind=='wait' else '점수 0 · 최대 콤보 0 · 다시 볼 마디: 1, 2, 3, 4.'
    assert review['text'].startswith(expected),review
    v.shot(v.AFTER,f'{kind}-result-review-{size}')
    return {'size':size,'topWheel':top,'bottomWheel':bottom,'review':review,
            'modal':modal,'state':s}


def begin(mode):
    viewport(844,390)
    v.cli(v.AFTER,'reload')
    environment=v.js(v.AFTER,f.INPUT_OBSERVER)
    v.js(v.AFTER,SCROLL_OBSERVER)
    v.click(v.AFTER,'.drum-card')
    v.click(v.AFTER,f'#mode-selector [data-mode="{mode}"]')
    v.click(v.AFTER,'.song-item:first-child')
    v.js(v.AFTER,v.OBSERVE)
    v.click(v.AFTER,'.pad-kick')
    initial=f.state()
    f.check_reset(initial,played='KICK')
    v.click(v.AFTER,'#btn-play-pause-tempo')
    return {'environment':environment,'initial':initial,'steps':[]}


def collect(log):
    for key in ['inputLog','hitLog','uiLog','keyLog','permissionCalls','wheelLog','scrollLog']:
        log[key]=v.js(v.AFTER,'window.__'+key)
    assert not log['keyLog'] and not log['permissionCalls'],log
    assert all(e['trusted'] for e in log['inputLog']+log['uiLog']+log['wheelLog']),log
    assert log['wheelLog'] and any(e.get('scrollTop',0)>0 for e in log['scrollLog']),log
    assert any(e['trusted'] and e['deltaY']>0 for e in log['wheelLog']),log


def main():
    report={'testedHead':subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),
            'cssSha256':hashlib.sha256(Path('src/css/main.css').read_bytes()).hexdigest(),
            'startedAtUTC':datetime.now(timezone.utc).isoformat(),
            'method':'Trusted Orca pad clicks and mouse wheel; read-only engine observation; no clock changes'}
    path=v.OUT/'result-display-evidence.json'
    def save():
        path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')

    wait=begin('wait')
    report['wait']=wait
    for i in range(45):
        deadline=time.monotonic()+15
        while True:
            before=v.js(v.AFTER,v.STATE)
            if before['next'] and before['beat']>=before['next']['beat']-.001:
                break
            assert time.monotonic()<deadline,before
            time.sleep(.1)
        selector='.pad-'+before['next']['type']
        v.click(v.AFTER,selector)
        after=v.js(v.AFTER,v.STATE)
        assert after['progress']==i+1 and after['score']==100*(i+1),after
        wait['steps'].append({'number':i+1,'command':'orca click --selector '+selector,
                              'expectedNote':before['next'],'observedAfter':after})
        if i==1:
            v.shot(v.AFTER,'wait-playing-844x390')
        save()
        print('display-fix trusted pad note',i+1,flush=True)
    v.cli(v.AFTER,'wait','--selector','#result-modal:not(.hidden)')
    wait['final']=f.state()
    assert wait['final']['score']==4500 and wait['final']['maxCombo']==45 and wait['final']['accuracy']==100
    wait['views']=[capture_result('wait',w,h) for w,h in [(844,390),(390,844),(1280,800)]]
    viewport(844,390)
    wait['retryAccess']=wheel(1000)
    v.click(v.AFTER,'#btn-modal-retry')
    wait['retryReset']=f.state()
    f.check_reset(wait['retryReset'])
    v.shot(v.AFTER,'wait-retry-844x390')
    save()
    collect(wait)
    assert len(wait['inputLog'])==len(wait['hitLog'])==46 and all(h['delta']==1 for h in wait['hitLog'][1:])
    print('display-fix WAIT: all three result sizes visible; trusted retry reset PASS',flush=True)
    save()

    tempo=begin('tempo')
    report['tempoMiss']=tempo
    # Deliberate MISS-only completion uses the natural clock, never finish/update.
    v.cli(v.AFTER,'wait','--selector','#result-modal:not(.hidden)')
    tempo['final']=f.state()
    assert tempo['final']['progress']==45 and tempo['final']['score']==0
    assert len(tempo['final']['ratings'])==45 and all(n['rating']=='miss' for n in tempo['final']['ratings'])
    tempo['views']=[capture_result('miss',w,h) for w,h in [(844,390),(390,844),(1280,800)]]
    viewport(844,390)
    tempo['retryAccess']=wheel(1000)
    v.click(v.AFTER,'#btn-modal-wait-retry')
    tempo['retryReset']=f.state()
    f.check_reset(tempo['retryReset'])
    assert tempo['retryReset']['mode']=='wait'
    v.shot(v.AFTER,'miss-wait-retry-844x390')
    save()
    collect(tempo)
    assert len(tempo['inputLog'])==len(tempo['hitLog'])==1 and tempo['hitLog'][0]['delta']==0
    for log,button in [(wait,'btn-modal-retry'),(tempo,'btn-modal-wait-retry')]:
        assert any(e['event']=='click' and e['id']==button and e['trusted'] for e in log['uiLog'])
    report['passed']=True
    report['completedAtUTC']=datetime.now(timezone.utc).isoformat()
    save()
    print('display-fix MISS: all three result sizes / measures 1,2,3,4 visible; trusted wait-retry reset PASS',flush=True)


if __name__=='__main__':
    main()
