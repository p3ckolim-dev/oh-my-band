import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {SamulController} from './samul.js';
import {SamulAudio,SAMUL_ENDING_MS} from './samulAudio.js';
import {samulAudioRig} from './samulAudio.test-fixture.js';
const evidence={};after(()=>{if(process.env.SAMUL_ENDING_EVIDENCE)writeFileSync(process.env.SAMUL_ENDING_EVIDENCE,JSON.stringify(evidence,null,2)+'\n');});
function rig(role='jing',mode='on',failLast=false){let time=1000,id=0,c;const jobs=new Map(),results=[],requests=[];
 const clock={now:()=>time,schedule(fn,ms){jobs.set(++id,{fn,due:time+ms});return id;},cancel:id=>jobs.delete(id),run(until){for(let i=0;i<100;i++){const j=[...jobs].sort((a,b)=>a[1].due-b[1].due)[0];if(!j||j[1].due>until)break;jobs.delete(j[0]);time=Math.max(time,j[1].due);j[1].fn();}time=Math.max(time,until);},late(until){time=until;const j=[...jobs].sort((a,b)=>a[1].due-b[1].due)[0];jobs.delete(j[0]);j[1].fn();},tick(){clock.run(Math.min(...[...jobs.values()].map(x=>x.due)));}};
 const f=samulAudioRig({now:clock.now,initial:mode==='pending'?'suspended':'running'}),a=new SamulAudio({...f,onStatus:s=>{if(s!=='on')c?.cancelEnding();}});
 c=new SamulController({...clock,onStrike:e=>{if(failLast&&e.ending)f.ctx.createGain=()=>{throw Error('last allocation');};const from=f.trace.length,ok=a.strike(e);requests.push({e,at:time,from,ok});return ok;},onSilence:reset=>a.silence(reset),onFinish:s=>results.push({at:time,stats:s})});c.load(role);if(mode!=='muted')a.enable();c.start();
 return{c,a,f,clock,jobs,results,requests,last(){for(let i=0;i<40&&c.turn<15;i++){if(c.phase==='waiting')c.press(c.snapshot().target);else clock.tick();}assert.equal(time,15400);},finish(){for(let i=0;i<20&&c.phase!=='finished';i++)clock.tick();assert.equal(c.phase,'finished');}};
}

test('last valid jing at grid-1/grid/grid+1 preserves attack/release with only119ms max extra',()=>{
 const rows=[];for(const [at,finish]of[[15400,16200],[16199,16319],[16200,17000],[16201,17000]]){
  const r=rig();r.last();r.clock.run(at);r.c.press(r.c.snapshot().target);const req=r.requests.at(-1);assert.equal(req.ok,true);assert.equal(req.e.ending,true);
  const trace=r.f.trace.slice(req.from);assert.equal(trace.filter(e=>e.method==='start').length,4);
  assert.ok(trace.filter(e=>e.method==='stop').every(e=>Math.abs(e.args[0]-(at+120)/1000)<1e-8));
  assert.ok(trace.some(e=>e.method==='ramp'&&e.args[0]===0.0001&&Math.abs(e.args[1]-(at+120)/1000)<1e-8));
  r.finish();assert.equal(r.results[0].at,finish);assert.equal(r.results.length,1);assert.equal(r.jobs.size,0);assert.equal(r.a.voices.size,0);assert.equal(r.a.enabled,false);assert.equal(r.c.correct,4);assert.equal(r.c.snapshot().score,400);assert.equal(r.results[0].stats.usedSynth,true);rows.push({at,finish,trace,stats:r.results[0].stats});
 }assert.equal(SAMUL_ENDING_MS,120);evidence.boundaries=rows;
});

test('last automatic jing delivered late gets the same short floor without moving earlier cues',()=>{
 const r=rig('buk');for(let i=0;i<30&&r.c.turn<14;i++){if(r.c.phase==='waiting')r.c.press(r.c.snapshot().target);else r.clock.tick();}assert.equal(r.clock.now(),14600);r.c.press(r.c.snapshot().target);r.clock.late(16199);assert.equal(r.c.turn,15);assert.equal(r.requests.at(-1).e.kind,'automatic');assert.equal(r.requests.at(-1).e.targetAt,15400);r.finish();assert.equal(r.results[0].at,16319);assert.equal(r.results.length,1);assert.equal(r.jobs.size,0);evidence.automatic={requests:r.requests,finish:r.results[0].at};
});

test('muted,pending and failed last sound keep the original result grid without extra hold',async()=>{
 const rows=[];for(const mode of['muted','pending','failure']){
  const r=rig('jing',mode==='failure'?'on':mode,mode==='failure');r.last();r.clock.run(16199);r.c.press(r.c.snapshot().target);assert.equal(r.requests.at(-1).ok,false);r.finish();assert.equal(r.results[0].at,16200);assert.equal(r.jobs.size,0);assert.equal(r.a.voices.size,0);if(mode==='pending'){r.f.pending[0].resolve();await Promise.resolve();await Promise.resolve();assert.equal(r.a.enabled,false);}rows.push({mode,finish:r.results[0].at});
 }evidence.noHold=rows;
});

test('explicit mute during ending cancels tails immediately, finishes once and rejects stale finish',()=>{
 const r=rig();r.last();r.clock.run(16199);r.c.press(r.c.snapshot().target);r.clock.run(16200);assert.equal(r.results.length,0);const stale=[...r.jobs.values()][0].fn;r.a.silence();assert.equal(r.results[0].at,16200);assert.equal(r.jobs.size,0);assert.equal(r.a.voices.size,0);stale();assert.equal(r.results.length,1);assert.equal(r.c.phase,'finished');evidence.mute={result:r.results,trace:r.f.trace.slice(-16)};
});

test('pause cancels ending sound and resume finishes without replay; stop/load reject old completion',()=>{
 for(const action of['pause','stop','load']){
  const r=rig();r.last();r.clock.run(16199);r.c.press(r.c.snapshot().target);r.clock.run(16200);const stale=[...r.jobs.values()][0].fn,starts=r.f.trace.filter(e=>e.method==='start').length;
  if(action==='load')r.c.load('buk');else r.c[action]();assert.equal(r.a.voices.size,0);assert.equal(r.jobs.size,0);r.clock.run(20000);stale();assert.equal(r.results.length,0);
  if(action==='pause'){assert.equal(r.c.phase,'paused');r.c.start();assert.equal(r.results.length,1);assert.equal(r.results[0].at,20000);}else{assert.equal(r.c.phase,'idle');assert.equal(r.a.enabled,false);}
  assert.equal(r.f.trace.filter(e=>e.method==='start').length,starts);
 }evidence.cancel='pause,resume,stop,load,stale completion;no extra strike';
});

test('wrong final input remains immediate and correctable; nonfinal jing retains1.6s design',()=>{
 const r=rig();r.last();r.clock.run(16198);r.c.press(r.c.snapshot().target==='●'?'◇':'●');assert.equal(r.c.wrong,1);assert.equal(r.c.correct,3);assert.equal(r.requests.at(-1).e.ending,false);r.clock.run(16199);r.c.press(r.c.snapshot().target);r.finish();assert.equal(r.c.snapshot().accuracy,80);assert.equal(r.results[0].at,16319);
 const normal=r.requests.find(x=>x.e.role==='jing'&&x.e.turn<15),stops=r.f.trace.slice(normal.from).filter(x=>x.method==='stop'&&x.args.length);assert.ok(Math.abs(stops[0].args[0]-normal.at/1000-1.6)<1e-8);evidence.wrong={stats:r.results[0].stats,requests:r.requests.slice(-2)};
});
