"""Orca/std lib only. Observe real fetch/decode/nodes; supply trusted UI input.

Run from repository root. No game clock or hit/finish calls are injected.
"""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import time

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location('existing', ROOT / 'verify-browser.py')
v = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(v)
OUT = ROOT / 'audio-fix'
OUT.mkdir(exist_ok=True)
DEV = os.environ.get('DRUM_AUDIO_DEV_PAGE','c76e0b60-a39c-4e9c-ac6d-457cd4c8a3cc')
PROD = os.environ.get('DRUM_AUDIO_PROD_PAGE','91bf7a76-08d4-4131-8404-cd88edf7b45c')

OBSERVE = r"""(() => {
  const log=window.__audioEvidence={url:location.href,startedAt:new Date().toISOString(),
    responses:[],decodes:[],warnings:[],errors:[],inputs:[],sources:[],permissions:[]};
  const warn=console.warn, error=console.error;
  console.warn=function(...a){log.warnings.push(a.map(x=>String(x)));return warn.apply(this,a)};
  console.error=function(...a){log.errors.push(a.map(x=>String(x)));return error.apply(this,a)};
  const buffers=new WeakMap(),sampleBuffers=new Map();
  const fetch0=window.fetch;
  window.fetch=async function(...args){
    let response=await fetch0.apply(this,args);
    if(/\.wav(?:$|\?)/.test(String(args[0]))){
      if(window.__failSample && String(args[0]).includes('/'+window.__failSample+'.wav'))
        response=new Response('injected invalid audio',{status:200,headers:{'Content-Type':'audio/wav'}});
      const bytes=new Uint8Array(await response.clone().arrayBuffer());
      const hash=await crypto.subtle.digest('SHA-256',bytes);
      log.responses.push({request:String(args[0]),url:response.url,status:response.status,
        type:response.headers.get('content-type'),length:bytes.length,
        signature:Array.from(bytes.slice(0,32),x=>x.toString(16).padStart(2,'0')).join(''),
        textPrefix:new TextDecoder().decode(bytes.slice(0,80)),
        sha256:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')});
      const read=response.arrayBuffer.bind(response),type=String(args[0]).split('/').at(-1).split('.')[0];
      response.arrayBuffer=async()=>{const b=await read();buffers.set(b,type);return b};
    }
    return response;
  };
  const stats=b=>{let peak=0,nonzero=0,sum=0;
    for(let c=0;c<b.numberOfChannels;c++) for(const x of b.getChannelData(c)){
      peak=Math.max(peak,Math.abs(x));if(x!==0)nonzero++;sum+=x*x;
    }
    return {channels:b.numberOfChannels,length:b.length,sampleRate:b.sampleRate,
      duration:b.duration,peak,nonzero,rms:Math.sqrt(sum/(b.length*b.numberOfChannels))};};
  const decode=BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData=async function(...args){
    const type=buffers.get(args[0]);
    try{const b=await decode.apply(this,args);sampleBuffers.set(b,type);log.decodes.push({type,ok:true,...stats(b)});return b}
    catch(e){log.decodes.push({type,ok:false,name:e.name,message:e.message});throw e}
  };
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
    const event={at:performance.now(),contextState:this.context.state,
      pad:log.inputs.at(-1)?.pad,buffer:this.buffer?stats(this.buffer):null,
      sampleType:sampleBuffers.get(this.buffer)||null,
      outputPeak:0,outputNonzeroFrames:0,measurements:0};
    log.sources.push(event);
    const analyser=this.context.createAnalyser();analyser.fftSize=2048;
    // Parallel measurement tap. The application's source -> destination edge stays intact.
    this.connect(analyser);
    const data=new Float32Array(analyser.fftSize);
    const until=performance.now()+Math.min(1600,(this.buffer?.duration||1)*1000+150);
    const sample=()=>{analyser.getFloatTimeDomainData(data);event.measurements++;
      let peak=0;for(const x of data)peak=Math.max(peak,Math.abs(x));
      event.outputPeak=Math.max(event.outputPeak,peak);if(peak>0)event.outputNonzeroFrames++;
      if(performance.now()<until)requestAnimationFrame(sample);else this.disconnect(analyser);
    };requestAnimationFrame(sample);
    return start.apply(this,args);
  };
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(destination,...args){
    if(this instanceof AudioBufferSourceNode && destination===this.context.destination){
      // Record the real audible edge, not only a method counter.
      this.__destinationConnected=true;
    }
    return connect.call(this,destination,...args);
  };
  const startObserved=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){const result=startObserved.apply(this,args);
    log.sources.at(-1).destinationConnected=!!this.__destinationConnected;return result;};
  document.addEventListener('pointerdown',e=>{const p=e.target.closest('.drum-pad');
    if(p)log.inputs.push({pad:p.dataset.drum,trusted:e.isTrusted,pointerType:e.pointerType,at:performance.now()});},true);
  for(const [owner,key] of [[navigator,'requestMIDIAccess'],[navigator.mediaDevices,'getUserMedia']]){
    if(!owner?.[key])continue;const original=owner[key];owner[key]=function(...a){log.permissions.push(key);return original.apply(this,a)};
  }
  return true;
})()"""


def save(name, data):
    (OUT / (name + '.json')).write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n')


def open_drums(page, fault=None):
    v.cli(page, 'reload')
    v.cli(page, 'snapshot', '--interactive')
    v.js(page, OBSERVE)
    if fault:
        v.js(page, 'window.__failSample='+json.dumps(fault))
    v.click(page, '.drum-card')
    v.click(page, '.song-item:first-child')
    deadline=time.monotonic()+30
    while len(v.js(page,'window.__audioEvidence.decodes')) < 5:
        assert time.monotonic()<deadline
        time.sleep(.2)


def baseline():
    for label,page in [('dev',DEV),('prod',PROD)]:
        open_drums(page)
        evidence=v.js(page,'window.__audioEvidence')
        save('before-'+label,evidence)
        assert len(evidence['warnings'])==5 and all(not x['ok'] for x in evidence['decodes']), evidence
        print('baseline',label,[(r['status'],r['length'],r['textPrefix']) for r in evidence['responses']],flush=True)


def playback(label, page, fault=None):
    # A new tab owns each native console history; baseline/fault logs cannot leak into normal runs.
    url='http://127.0.0.1:'+('4173' if page==PROD else '5173')+'/oh-my-band/'
    created=json.loads(subprocess.check_output([v.ORCA,'tab','create','--url',url,'--json'],text=True))
    assert created['ok'],created
    page=created['result']['browserPageId']
    v.cli(page,'viewport','--width','390','--height','844','--mobile')
    open_drums(page,fault)
    for drum in ['crash','hihat','tom','snare','kick']:
        v.click(page,'.pad-'+drum)
        time.sleep(1.8 if drum=='crash' else .9)
    evidence=v.js(page,'window.__audioEvidence')
    evidence['browserPageId']=page
    evidence['fault']=fault
    evidence['console']=v.cli(page,'console','--limit','30')
    save(label,evidence)
    manifest=json.loads(Path('public/audio/drums/manifest.json').read_text())
    for sample in manifest['samples']:
        kind=sample['instrument']
        if kind==fault:continue
        response=next(r for r in evidence['responses'] if r['request'].endswith('/'+kind+'.wav'))
        assert response['status']==200 and response['type'].startswith('audio/'), response
        assert response['sha256']==sample['sha256'] and response['length']==sample['bytes'], response
        assert response['signature'].startswith('52494646') and response['signature'][16:24]=='57415645'
        decoded=next(d for d in evidence['decodes'] if d['type']==kind)
        assert decoded['ok'] and decoded['channels']==2 and decoded['nonzero']>0 and decoded['peak']>0, decoded
        played=[s for s in evidence['sources'] if s['pad']==kind and s['sampleType']==kind]
        assert len(played)==1 and played[0]['destinationConnected'] and played[0]['contextState']=='running', played
        assert played[0]['outputPeak']>0 and played[0]['outputNonzeroFrames']>0, played
    assert len(evidence['inputs'])==5 and all(i['trusted'] for i in evidence['inputs'])
    assert not evidence['permissions'] and not evidence['errors'],evidence
    if fault:
        assert len(evidence['warnings'])==1 and '['+fault+']' in evidence['warnings'][0][0],evidence
        assert len([d for d in evidence['decodes'] if not d['ok']])==1
        assert not any(s['sampleType']==fault for s in evidence['sources'])
        assert any(s['pad']==fault and s['sampleType'] is None and s['outputPeak']>0 for s in evidence['sources'])
    else:
        assert len(evidence['sources'])==5 and not evidence['warnings'],evidence
        assert not [e for e in evidence['console']['entries'] if e['level'] in ['warning','error']],evidence['console']
    if label=='after-prod':
        v.shot(page,label)
        # Existing screenshot helper's default target is preserved; move only this new evidence.
        (ROOT/(label+'.png')).rename(OUT/(label+'.png'))
    print(label,'PASS',[(s['pad'],s['sampleType'],s['outputPeak']) for s in evidence['sources']],flush=True)


def regression():
    v.AFTER=DEV
    v.OUT=OUT
    def open_observed(page,width,height,mobile):
        v.cli(page,'viewport','--width',str(width),'--height',str(height),*(['--mobile'] if mobile else []))
        v.cli(page,'reload')
        v.cli(page,'snapshot','--interactive')
        v.js(page,OBSERVE)
        v.click(page,'.drum-card')
        v.click(page,'.song-item:first-child')
        v.js(page,v.OBSERVE)
        deadline=time.monotonic()+20
        while len(v.js(page,'window.__audioEvidence.decodes'))<5:
            assert time.monotonic()<deadline
            time.sleep(.1)
    v.open_song=open_observed
    v.play()
    evidence=v.js(DEV,'window.__audioEvidence')
    save('song-audio',evidence)
    assert not evidence['warnings'] and not evidence['errors'] and not evidence['permissions']
    assert len(evidence['sources'])==47 and all(s['sampleType']==s['pad'] for s in evidence['sources'])
    assert all(s['destinationConnected'] and s['outputPeak']>0 for s in evidence['sources'])
    v.regression()
    piano_supplement()
    print('existing mobile direct completion + keyboard + piano regression PASS',flush=True)


def piano_supplement():
    v.js(DEV,r"""(async()=>{
      window.__pianoAudio=[];
      const url=performance.getEntriesByType('resource').find(r=>r.name.includes('/src/js/pianoRoll.js')).name;
      const {PianoRoll}=await import(url),original=PianoRoll.prototype.playSynthSound;
      PianoRoll.prototype.playSynthSound=function(midi){
        window.__pianoAudio.push({midi,at:performance.now()});return original.call(this,midi);
      };
      return true;
    })()""")
    read="({progress:document.getElementById('stat-progress').textContent,button:document.getElementById('btn-demo-autoplay').textContent,notes:window.__pianoAudio})"
    before=v.js(DEV,read)
    v.click(DEV,'#btn-demo-autoplay')
    time.sleep(2.6)
    playing=v.js(DEV,read)
    v.click(DEV,'#btn-demo-autoplay')
    stopped=v.js(DEV,read)
    time.sleep(1.1)
    later=v.js(DEV,read)
    save('piano-autoplay',{'before':before,'playing':playing,'stopped':stopped,'afterDelay':later})
    assert len(playing['notes'])>=3 and '정지' in playing['button'],playing
    assert int(playing['progress'].split('/')[0])>=2,playing
    assert stopped==later and '▶' in stopped['button'],(stopped,later)
    print('piano autoplay real timer progression and stop PASS',flush=True)


if __name__=='__main__':
    if sys.argv[1]=='baseline':baseline()
    elif sys.argv[1]=='playback':
        playback('after-dev',DEV)
        playback('after-prod',PROD)
        playback('fault-snare-dev',DEV,'snare')
        playback('restored-dev',DEV)
    elif sys.argv[1]=='regression':regression()
    elif sys.argv[1]=='piano':piano_supplement()
