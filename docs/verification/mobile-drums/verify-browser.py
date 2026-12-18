"""Orca browser evidence runner (stdlib only). Existing tabs and local Vite servers required.

Read-only instrumentation observes engine input/results. Song completion uses Orca's
trusted pointer actions, never calls hit/update/finish, and never changes game time.
Synthetic multi-pointer events are labeled separately in the evidence.
"""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import time

OUT = Path(__file__).resolve().parent
ORCA = os.environ.get("ORCA_CLI_COMMAND", "orca")
AFTER = os.environ.get("DRUM_AFTER_PAGE", "660d4c72-ac31-4f6c-8c27-b7de398ea027")
BEFORE = os.environ.get("DRUM_BEFORE_PAGE", "8b92e241-5d83-40fb-8512-3da9943f47ce")
evidence = []


def cli(page, *args):
    cmd = [ORCA, *args, "--page", page, "--json"]
    p = subprocess.run(cmd, text=True, capture_output=True, check=True)
    data = json.loads(p.stdout)
    if not data.get("ok"):
        raise RuntimeError(data)
    return data["result"]


def js(page, expression):
    raw = cli(page, "eval", "--expression", expression)["result"]
    try:
        return json.loads(raw) if isinstance(raw, str) else raw
    except json.JSONDecodeError:
        return raw


def click(page, selector):
    return cli(page, "click", "--selector", selector)


def shot(page, name):
    p = subprocess.run([ORCA, "screenshot", "--page", page], text=True,
                       capture_output=True, check=True)
    source = re.search(r"Screenshot saved to (.+?) \(png\)", p.stdout)[1]
    shutil.copyfile(source, OUT / f"{name}.png")


OBSERVE = """(async () => {
  window.__inputLog = []; window.__hitLog = []; window.__observedEngine = null;
  const engineURL = performance.getEntriesByType('resource').find(r => r.name.includes('/src/js/drumEngine.js')).name;
  const {DrumEngine} = await import(engineURL);
  const original = DrumEngine.prototype.hit;
  DrumEngine.prototype.hit = function(type) {
    window.__observedEngine = this;
    const before = this.playedNotesCount;
    original.call(this, type);
    window.__hitLog.push({type, beat: this.currentBeat, progress: this.playedNotesCount,
      delta: this.playedNotesCount - before, score: this.score, combo: this.combo,
      ratings: this.notesList.filter(n => n.played).map(n => ({id:n.id,type:n.type,rating:n.rating}))});
  };
  document.getElementById('interactive-drum-kit').addEventListener('pointerdown', e => {
    window.__inputLog.push({type:e.type, pad:e.target.closest('.drum-pad')?.dataset.drum,
      trusted:e.isTrusted, pointerType:e.pointerType, pointerId:e.pointerId, at:performance.now()});
  }, true);
  return true;
})()"""

LAYOUT = """(() => ({viewport:[innerWidth,innerHeight], documentWidth:document.documentElement.scrollWidth,
  boxes:[...document.querySelectorAll('header,.practice-side-controls,.drum-canvas-card,.drum-kit-card,.drum-pad')].map(el=>{
    const r=el.getBoundingClientRect();return {name:el.dataset.drum||el.className,x:r.x,y:r.y,width:r.width,height:r.height};
  }), overflow:[...document.querySelectorAll('header *,#practice-view *')].filter(el=>{
    const r=el.getBoundingClientRect(); return r.width && (r.x < -1 || r.right > innerWidth+1);
  }).map(el=>el.id||el.className) }))()"""


def open_song(page, width, height, mobile):
    cli(page, "viewport", "--width", str(width), "--height", str(height),
        *( ["--mobile"] if mobile else [] ))
    cli(page, "reload")
    click(page, ".drum-card")
    click(page, ".song-item:first-child")
    js(page, OBSERVE)


def matrix(page, label):
    for width, height, mobile in [(390, 844, True), (844, 390, True), (1280, 800, False)]:
        name = f"{label}-{width}x{height}"
        open_song(page, width, height, mobile)
        shot(page, name)
        layout = js(page, LAYOUT)
        coverage = js(page, """[...document.querySelectorAll('.drum-pad')].map(p=>{
          const r=p.getBoundingClientRect();let samples=0,owned=0;
          for(let x=1;x<r.width;x+=2) for(let y=1;y<r.height;y+=2) {
            if(((x-r.width/2)/(r.width/2))**2+((y-r.height/2)/(r.height/2))**2>0.98) continue;
            samples++; if(document.elementFromPoint(r.x+x,r.y+y)?.closest('.drum-pad')===p) owned++;
          }return {pad:p.dataset.drum,samples,owned};})""")
        results = []
        for drum in ["crash", "hihat", "tom", "snare", "kick"]:
            # Coordinate clicks at measured centers reproduce overlapping hit targets.
            center = js(page, f"(() => {{const r=document.querySelector('.pad-{drum}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}})()")
            cli(page, "mouse", "click", "--x", str(center[0]), "--y", str(center[1]))
            results.append({"intended":drum, "center":center,
                            "actual":js(page, "window.__hitLog.slice(-1)")})
        multi = js(page, """(() => {
          const start=window.__hitLog.length;
          ['snare','hihat'].forEach((type,i)=>{
            const pad=document.querySelector('.pad-'+type);
            pad.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch',pointerId:41+i,button:0}));
          });
          return window.__hitLog.slice(start);
        })()""") if label == "after" else None
        evidence.append({"name":name,"layout":layout,"centerClicks":results,
                         "supplementalEllipseHitTest":coverage,
                         "syntheticSimultaneousTouch":multi,
                         "pointerEvents":js(page,"window.__inputLog"),
                         "hits":js(page,"window.__hitLog")})
        (OUT / f"{label}-browser-evidence.json").write_text(json.dumps(evidence,ensure_ascii=False,indent=2))
        if label == "after":
            assert not layout["overflow"], layout
            assert all(c["samples"] == c["owned"] for c in coverage), coverage
            assert all(b["y"] >= 64 and b["y"] + b["height"] <= height + 1
                       for b in layout["boxes"] if b["name"] in ["crash", "hihat", "tom", "snare", "kick"]), layout
            assert all(r["actual"][-1]["type"] == r["intended"] for r in results), results
            assert [r["type"] for r in multi] == ["snare", "hihat"], multi
        print(name, "captured", flush=True)


STATE = """(() => {const e=window.__observedEngine; return {
  beat:e.currentBeat, playing:e.isPlaying, score:e.score, combo:e.combo,
  progress:e.playedNotesCount, next:e.notesList.find(n=>!n.played),
  ratings:e.notesList.filter(n=>n.played).map(n=>({id:n.id,type:n.type,rating:n.rating})),
  modal:!document.getElementById('result-modal').classList.contains('hidden'),
  result:document.getElementById('result-modal').innerText,
  ratingText:document.getElementById('drum-rating-text').textContent,
  target:document.getElementById('target-note-name').textContent,
  played:document.getElementById('played-note-name').textContent
};})()"""


def play():
    open_song(AFTER, 390, 844, True)
    click(AFTER, ".pad-kick")  # Sandbox input also exposes the observed instance.
    click(AFTER, "#btn-play-pause-tempo")
    deadline = time.monotonic() + 15
    while js(AFTER, STATE)["beat"] < 1 and time.monotonic() < deadline:
        time.sleep(.15)
    click(AFTER, ".pad-snare")
    wrong = js(AFTER, STATE)
    assert wrong["progress"] == 0 and wrong["score"] == 0, wrong
    for i in range(45):
        deadline = time.monotonic() + 15
        while True:
            state = js(AFTER, STATE)
            if state["next"] and state["beat"] >= state["next"]["beat"] - .001:
                break
            assert time.monotonic() < deadline, state
            time.sleep(.1)
        click(AFTER, ".pad-" + state["next"]["type"])
        if i == 1:
            shot(AFTER, "playing-390x844")
        print("trusted pad note", i+1, flush=True)
    cli(AFTER, "wait", "--selector", "#result-modal:not(.hidden)")
    final = js(AFTER, STATE)
    assert final["progress"] == 45 and final["score"] == 4500, final
    assert "45 / 45" in final["result"] and "100%" in final["result"], final
    shot(AFTER, "result-390x844")
    modal_layout = js(AFTER,"(() => {const el=document.querySelector('#result-modal .modal-content');return {width:el.clientWidth,scrollWidth:el.scrollWidth};})()")
    assert modal_layout["width"] == modal_layout["scrollWidth"], modal_layout
    log = {"method":"Orca trusted browser clicks, mouse pointer on mobile emulation",
           "wrongPad":wrong, "final":final, "modalLayout":modal_layout,
           "inputLog":js(AFTER,"window.__inputLog"), "hitLog":js(AFTER,"window.__hitLog")}
    click(AFTER, "#btn-modal-retry")
    reset = js(AFTER, STATE)
    assert reset["progress"] == reset["score"] == reset["combo"] == 0, reset
    assert reset["beat"] == -3 and reset["ratingText"] == "" and not reset["modal"], reset
    assert reset["played"] == "연주 대기", reset
    log["retryReset"] = reset
    shot(AFTER, "retry-390x844")
    (OUT/"song-evidence.json").write_text(json.dumps(log,ensure_ascii=False,indent=2))


def regression():
    open_song(AFTER, 1280, 800, False)
    js(AFTER, """(() => {window.__keyLog=[]; document.addEventListener('keydown',e=>
      window.__keyLog.push({code:e.code,trusted:e.isTrusted,repeat:e.repeat}));return true;})()""")
    click(AFTER, ".drum-kit-card .panel-title")  # Blur pad buttons for global shortcuts.
    for key in ["s", "d", "j", "k", "Space"]:
        cli(AFTER, "keypress", "--key", key)
    keyboard = js(AFTER, "({keys:window.__keyLog,hits:window.__hitLog})")
    assert [h["type"] for h in keyboard["hits"]] == ["hihat","snare","tom","crash","kick"], keyboard
    cli(AFTER, "keypress", "--key", "Enter")
    assert js(AFTER, STATE)["playing"]
    cli(AFTER, "keypress", "--key", "Enter")
    paused = js(AFTER, STATE)
    assert not paused["playing"]
    time.sleep(.2)
    assert js(AFTER, STATE)["beat"] == paused["beat"]
    # A focused pad still permits the letter shortcuts without double native activation.
    click(AFTER, ".pad-snare")
    cli(AFTER, "keypress", "--key", "s")
    assert js(AFTER,"window.__hitLog.slice(-1)[0].type") == "hihat"

    cli(AFTER, "reload")
    js(AFTER, """(() => {window.__permissionCalls=[];
      if(navigator.requestMIDIAccess) navigator.requestMIDIAccess=()=>{window.__permissionCalls.push('midi');throw Error('unexpected MIDI request');};
      if(navigator.mediaDevices) navigator.mediaDevices.getUserMedia=()=>{window.__permissionCalls.push('mic');throw Error('unexpected mic request');};
      return true;})()""")
    click(AFTER, ".drum-card")
    click(AFTER, '#mode-selector [data-mode="tempo"]')
    click(AFTER, ".song-item:first-child")
    js(AFTER, OBSERVE)
    click(AFTER, ".pad-kick")
    click(AFTER, "#btn-play-pause-tempo")
    # Deliberately leave this run unplayed: real time must produce MISS and a result.
    cli(AFTER, "wait", "--selector", "#result-modal:not(.hidden)")
    tempo = js(AFTER, STATE)
    assert tempo["progress"] == 45 and tempo["score"] == 0, tempo
    assert len([n for n in tempo["ratings"] if n["rating"] == "miss"]) == 45
    assert "0 / 45" in tempo["result"] and "1, 2, 3, 4" in tempo["result"]
    cli(AFTER, "viewport", "--width", "844", "--height", "390", "--mobile")
    shot(AFTER, "result-tempo-844x390")
    click(AFTER, "#btn-modal-wait-retry")
    reset = js(AFTER, STATE)
    assert reset["score"] == reset["combo"] == reset["progress"] == 0
    assert not reset["playing"] and reset["beat"] == -3 and reset["ratingText"] == ""
    click(AFTER, "#btn-play-pause-tempo")
    while js(AFTER, STATE)["beat"] < 1:
        time.sleep(.1)
    # Distinct synthetic touch pointers at one beat exercise simultaneous judgment.
    multi = js(AFTER, """(() => {const start=window.__hitLog.length;
      ['kick','hihat'].forEach((type,i)=>document.querySelector('.pad-'+type).dispatchEvent(
        new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch',pointerId:71+i,button:0})));
      return window.__hitLog.slice(start);})()""")
    assert [x["delta"] for x in multi] == [1,1] and multi[-1]["combo"] == 2, multi
    permissions = js(AFTER,"window.__permissionCalls")
    assert permissions == [], permissions

    # Existing piano wait, metronome and autoplay paths, using trusted UI only.
    cli(AFTER, "viewport", "--width", "1280", "--height", "800")
    click(AFTER, "#logo-home-trigger")
    click(AFTER, ".piano-card")
    click(AFTER, '#mode-selector [data-mode="wait"]')
    click(AFTER, ".song-item:first-child")
    before = js(AFTER,"({progress:document.getElementById('stat-progress').textContent,target:document.querySelector('.piano-key.target').dataset.note})")
    click(AFTER, f'.piano-key[data-note="{before["target"]}"]')
    piano = js(AFTER,"({progress:document.getElementById('stat-progress').textContent,played:document.getElementById('played-note-name').textContent,svg:!!document.querySelector('#sheet-music-container svg')})")
    assert piano["progress"] != before["progress"] and piano["svg"], piano
    click(AFTER, ".piano-roll-card .panel-title")
    cli(AFTER, "keypress", "--key", "Space")
    metro = js(AFTER,"document.getElementById('btn-play-pause-tempo').textContent")
    assert "정지" in metro
    cli(AFTER, "keypress", "--key", "Space")
    click(AFTER, "#btn-demo-autoplay")
    demo = js(AFTER,"document.getElementById('btn-demo-autoplay').textContent")
    assert "정지" in demo
    click(AFTER, "#btn-demo-autoplay")
    shot(AFTER, "piano-regression-1280x800")
    assert js(AFTER,"window.__permissionCalls") == []
    log={"keyboard":keyboard,"paused":paused,"tempo":tempo,"waitRetry":reset,
         "syntheticChordJudgment":multi,"permissionCalls":permissions,
         "piano":{"before":before,"after":piano,"spaceMetronome":metro,"demo":demo}}
    (OUT/"regression-evidence.json").write_text(json.dumps(log,ensure_ascii=False,indent=2))


if __name__ == "__main__":
    import sys
    if "baseline" in sys.argv:
        matrix(BEFORE, "before")
    elif "play" in sys.argv:
        play()
    elif "regression" in sys.argv:
        regression()
    else:
        matrix(AFTER, "after")
