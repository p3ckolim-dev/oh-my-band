"""Complete the two missing screen-pad runs using the existing Orca verifier.

Only Orca click commands supply notes. The inherited hit wrapper forwards the
application's own input unchanged and observes its result; it is never invoked
by this runner. No synthetic events, keyboard notes, clock changes, or direct
hit/update/finish calls are used. Run against the existing local Vite/Orca tab:
    python3 docs/verification/mobile-drums/verify-followup.py
"""
from datetime import datetime, timezone
import importlib.util
import json
from pathlib import Path
import subprocess
import time

SPEC = importlib.util.spec_from_file_location("existing_verifier", Path(__file__).with_name("verify-browser.py"))
v = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(v)

INPUT_OBSERVER = """(() => {
  window.__uiLog = []; window.__keyLog = []; window.__permissionCalls = [];
  for (const type of ['pointerdown','click']) document.addEventListener(type, e => {
    const el=e.target.closest('button,.drum-card,.song-item,[data-mode]');
    window.__uiLog.push({event:type, trusted:e.isTrusted, pointerType:e.pointerType,
      at:performance.now(), x:e.clientX, y:e.clientY,
      id:el?.id, pad:el?.dataset.drum, text:el?.textContent.trim()});
  }, true);
  document.addEventListener('keydown',e=>window.__keyLog.push({code:e.code,trusted:e.isTrusted}));
  for (const [owner,key,label] of [[navigator,'requestMIDIAccess','midi'],
      [navigator.mediaDevices,'getUserMedia','mic']]) {
    if (!owner?.[key]) continue;
    const original=owner[key];
    owner[key]=function(...args) {
      window.__permissionCalls.push({api:label,at:performance.now()});
      return original.apply(this,args);
    };
  }
  return {url:location.href,viewport:[innerWidth,innerHeight],
    coarse:matchMedia('(pointer: coarse)').matches,userAgent:navigator.userAgent};
})()"""

EXTRA_STATE = """(() => {const e=window.__observedEngine;
  const text=id=>document.getElementById(id).textContent;
  return {at:performance.now(),total:e.totalNotesCount,maxCombo:e.maxCombo,
    mode:e.practiceMode,bpm:e.bpm,accuracy:e.getOverallAccuracy(),
    song:e.song.name||e.song.title,unplayed:e.notesList.filter(n=>!n.played).length,
    allNotes:e.notesList.map(n=>({id:n.id,beat:n.beat,type:n.type,played:n.played,rating:n.rating})),
    hud:{progress:text('drum-stat-progress'),accuracy:text('drum-stat-accuracy'),
      score:text('drum-stat-score'),combo:text('drum-stat-combo')},
    startButton:text('btn-play-pause-tempo'),ratingClass:document.getElementById('drum-rating-text').className,
    resultFields:{rank:text('modal-rank'),accuracy:text('modal-accuracy'),
      progress:text('modal-progress'),mode:text('modal-practice-mode'),review:text('modal-drum-review')}
  };
})()"""

MODAL_LAYOUT = """(() => {
  const modal=document.querySelector('#result-modal .modal-content');
  const button=document.getElementById('btn-modal-retry');
  const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};
  const r=button.getBoundingClientRect(),m=modal.getBoundingClientRect();
  return {viewport:[innerWidth,innerHeight],modal:rect(modal),retry:rect(button),
    clientWidth:modal.clientWidth,scrollWidth:modal.scrollWidth,
    clientHeight:modal.clientHeight,scrollHeight:modal.scrollHeight,scrollTop:modal.scrollTop,
    retryFullyVisible:r.top>=Math.max(0,m.top)&&r.bottom<=Math.min(innerHeight,m.bottom),
    retryCenterOwned:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===button};
})()"""


def state():
    return {**v.js(v.AFTER, v.STATE), **v.js(v.AFTER, EXTRA_STATE)}


def check_reset(s, played='연주 대기'):
    assert s['progress'] == s['score'] == s['combo'] == s['maxCombo'] == 0, s
    assert s['beat'] == -3 and not s['playing'] and not s['modal'], s
    assert not s['ratings'] and s['unplayed'] == s['total'] == 45, s
    assert all(not n['played'] and n['rating'] is None for n in s['allNotes']), s
    assert s['ratingText'] == '' and s['ratingClass'] == 'drum-rating-text', s
    assert s['played'] == played and s['target'] == 'KICK + HIHAT', s
    assert s['hud'] == {'progress':'0/45','accuracy':'0%','score':'0','combo':'0'}, s
    assert '연습 시작' in s['startButton'], s


def run(width, height, mobile):
    name = f'{width}x{height}'
    evidence_path = v.OUT / f'song-evidence-{name}.json'
    log = {'testedHead':subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),
           'startedAtUTC':datetime.now(timezone.utc).isoformat(), 'size':name,
           'method':'Orca trusted screen-pad clicks; observed engine state only; natural game clock',
           'steps':[]}

    def save():
        evidence_path.write_text(json.dumps(log,ensure_ascii=False,indent=2)+'\n')

    v.cli(v.AFTER,'viewport','--width',str(width),'--height',str(height), *(['--mobile'] if mobile else []))
    v.cli(v.AFTER,'reload')
    log['environment'] = v.js(v.AFTER, INPUT_OBSERVER)
    v.click(v.AFTER,'.drum-card')
    v.click(v.AFTER,'#mode-selector [data-mode="wait"]')
    v.click(v.AFTER,'.song-item:first-child')
    v.js(v.AFTER,v.OBSERVE)
    v.click(v.AFTER,'.pad-kick')  # Sandbox only, exposes the existing engine instance.
    log['initial'] = state()
    check_reset(log['initial'], played='KICK')
    log['layout'] = v.js(v.AFTER,v.LAYOUT)
    assert log['layout']['viewport'] == [width,height] and not log['layout']['overflow'], log['layout']
    v.click(v.AFTER,'#btn-play-pause-tempo')

    for i in range(45):
        deadline=time.monotonic()+15
        while True:
            before=v.js(v.AFTER,v.STATE)
            if before['next'] and before['beat'] >= before['next']['beat']-.001:
                break
            assert time.monotonic()<deadline,before
            time.sleep(.1)
        selector='.pad-'+before['next']['type']
        v.click(v.AFTER,selector)
        after=v.js(v.AFTER,v.STATE)
        assert after['progress']==i+1 and after['score']==100*(i+1),after
        log['steps'].append({'number':i+1,'command':'orca click --selector '+selector,
                             'expectedNote':before['next'],'beatBefore':before['beat'],
                             'observedAfter':after})
        if i==1:
            log['playing']=state()
            v.shot(v.AFTER,f'playing-{name}')
        save()
        print(name,'trusted pad note',i+1,flush=True)

    v.cli(v.AFTER,'wait','--selector','#result-modal:not(.hidden)')
    final=state()
    log['final']=final
    assert final['progress']==45 and final['score']==4500 and final['maxCombo']==final['combo']==45,final
    assert len(final['ratings'])==45 and all(n['rating']=='perfect' for n in final['ratings']),final
    assert final['modal'] and not final['playing'] and final['accuracy']==100,final
    assert final['resultFields']['rank']=='S' and final['resultFields']['accuracy']=='100%',final
    assert final['resultFields']['progress']=='45 / 45' and '4500' in final['resultFields']['review'],final
    v.shot(v.AFTER,f'result-top-{name}')
    log['resultLayoutBeforeAccess']=v.js(v.AFTER,MODAL_LAYOUT)
    # Browser scrolling exposes the actual button; no DOM/game state mutation.
    v.cli(v.AFTER,'exec','--command','scrollintoview #btn-modal-retry')
    log['resultLayoutAtRetry']=v.js(v.AFTER,MODAL_LAYOUT)
    assert log['resultLayoutAtRetry']['retryFullyVisible'] and log['resultLayoutAtRetry']['retryCenterOwned'],log
    assert log['resultLayoutAtRetry']['clientWidth']==log['resultLayoutAtRetry']['scrollWidth'],log
    v.shot(v.AFTER,f'result-{name}')
    v.click(v.AFTER,'#btn-modal-retry')
    log['retryReset']=state()
    check_reset(log['retryReset'])
    time.sleep(.8)  # Verify no stale rating timeout/frame revives the old state.
    log['retryResetAfterDelay']=state()
    check_reset(log['retryResetAfterDelay'])
    v.shot(v.AFTER,f'retry-{name}')

    log['inputLog']=v.js(v.AFTER,'window.__inputLog')
    log['hitLog']=v.js(v.AFTER,'window.__hitLog')
    log['uiLog']=v.js(v.AFTER,'window.__uiLog')
    log['keyLog']=v.js(v.AFTER,'window.__keyLog')
    log['permissionCalls']=v.js(v.AFTER,'window.__permissionCalls')
    assert len(log['inputLog'])==len(log['hitLog'])==46,log
    assert all(e['trusted'] and e['pointerType']=='mouse' for e in log['inputLog']),log
    assert log['hitLog'][0]['delta']==0 and all(h['delta']==1 for h in log['hitLog'][1:]),log
    assert [e['pad'] for e in log['inputLog']]==[h['type'] for h in log['hitLog']],log
    assert all(e['trusted'] for e in log['uiLog']) and not log['keyLog'] and not log['permissionCalls'],log
    for button in ['btn-play-pause-tempo','btn-modal-retry']:
        assert any(e['id']==button and e['event']=='click' and e['trusted'] for e in log['uiLog']),log
    log['completedAtUTC']=datetime.now(timezone.utc).isoformat()
    log['passed']=True
    save()
    print(name,'PASS: S / 100% / 45 of 45 / 4500 / combo 45 / retry reset',flush=True)


if __name__=='__main__':
    run(844,390,True)
    run(1280,800,False)
