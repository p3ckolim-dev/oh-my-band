import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync } from 'node:fs';
import { SamulAudio, SAMUL_TIMBRES } from './samulAudio.js';
import { SamulController, SAMUL_ROLES } from './samul.js';
import { samulAudioRig } from './samulAudio.test-fixture.js';
const evidence = {};
after(() => { if (process.env.SAMUL_AUDIO_EVIDENCE) writeFileSync(process.env.SAMUL_AUDIO_EVIDENCE, JSON.stringify(evidence, null, 2)+'\n'); });
const event = (key, role = 'buk', side = 'left', targetAt = 1000) => ({ key, role, side, targetAt });

test('default mute creates no context, nodes or buffers; explicit running enable is immediate without resume', async () => {
 const r=samulAudioRig(),statuses=[],a=new SamulAudio({...r,onStatus:s=>statuses.push(s)});
 for(let i=0;i<16;i++)a.strike(event('muted'+i));
 assert.equal(r.created,0);assert.equal(a.ctx,null);assert.equal(r.trace.length,0);
 const p=a.enable();assert.equal(a.enabled,true);assert.equal(r.created,1);assert.equal(r.trace.filter(e=>e.method==='resume').length,0);await p;
 assert.equal(a.strike(event('muted0')),false);assert.equal(a.strike(event('new')),true);
 a.silence();assert.equal(a.enabled,false);assert.equal(a.voices.size,0);assert.equal(statuses.at(-1),'muted');
 evidence.defaultAndRunning={statuses,trace:r.trace};
});

test('gesture requests one resume synchronously; duplicate shares it, cancel/stale success and rejection never revive sound', async () => {
 const r=samulAudioRig({initial:'suspended'}),statuses=[],a=new SamulAudio({...r,onStatus:s=>statuses.push(s)});
 const first=a.enable();assert.equal(r.pending.length,1);assert.equal(a.status,'pending');assert.equal(a.enable(),first);assert.equal(a.enabled,false);
 assert.equal(a.strike(event('pending')),false);a.silence();r.pending[0].resolve();assert.equal(await first,false);assert.equal(a.enabled,false);
 r.ctx.state='suspended';const second=a.enable();r.pending[1].reject(Error('fake denial'));assert.equal(await second,false);assert.equal(a.status,'retry');
 const third=a.enable();r.pending[2].resolve();assert.equal(await third,true);assert.equal(a.enabled,true);
 r.ctx.state='suspended';a.silence();const old=a.enable();a.silence();const latest=a.enable();r.pending[3].reject(Error('old denial'));await old;assert.equal(a.status,'pending');r.pending[4].resolve();await latest;assert.equal(a.status,'on');
 a.silence();evidence.resume={statuses,trace:r.trace};
});

test('five isolated timbres schedule explicit context times, sides and end cleanup without media/PCM', async () => {
 const records={};
 for(const [role,side,name] of [['buk','left','buk'],['janggu','left','jangguLeft'],['janggu','right','jangguRight'],['kkwaenggwari','left','kkwaenggwari'],['jing','right','jing']]){
  const r=samulAudioRig(),a=new SamulAudio(r);await a.enable();a.strike(event(name,role,side,1200));
  const starts=r.trace.filter(e=>e.method==='start'),stops=r.trace.filter(e=>e.method==='stop');
  assert.equal(starts.length,SAMUL_TIMBRES[name].frequencies.length);assert.ok(starts.every(e=>e.args[0]===1.2));
  assert.ok(stops.every(e=>Math.abs(e.args[0]-(1.2+SAMUL_TIMBRES[name].duration))<1e-9));
  assert.equal(a.strike(event(name,role,side,1200)),false);a.silence();assert.equal(a.voices.size,0);
  assert.ok(r.trace.filter(e=>e.method==='disconnect').length>=starts.length*2);records[name]=r.trace;
 }
 assert.notDeepEqual(SAMUL_TIMBRES.jangguLeft.frequencies,SAMUL_TIMBRES.jangguRight.frequencies);
 assert.ok(SAMUL_TIMBRES.jing.duration>SAMUL_TIMBRES.kkwaenggwari.duration);
 for(const d of Object.values(SAMUL_TIMBRES)){assert.ok(d.levels.reduce((a,b)=>a+b,0)<0.5);assert.ok(d.frequencies.every(Number.isFinite));}
 evidence.timbres=records;
});

test('late due clamps to current context, pause/mute interrupts every active tail; partial allocation failure recovers', async () => {
 const r=samulAudioRig(),a=new SamulAudio(r);await a.enable();a.strike(event('late','jing','left',0));assert.ok(r.trace.filter(e=>e.method==='start').every(e=>e.args[0]===1));
 a.silence(false);assert.equal(a.enabled,true);assert.equal(a.voices.size,0);assert.equal(a.strike(event('late','jing','left',0)),false);
 a.silence();await a.enable();assert.equal(a.strike(event('late')),false);
 const f=samulAudioRig({fault:'gain'}),b=new SamulAudio(f);await b.enable();assert.equal(b.strike(event('broken')),false);assert.equal(b.voices.size,0);assert.equal(b.status,'retry');assert.ok(f.trace.some(e=>e.method==='stop'));
 evidence.interrupt={trace:r.trace,failure:f.trace};
});

function controllerRig(role,on){let time=1000,id=0;const jobs=new Map(),states=[],strikes=[];const now=()=>time,r=samulAudioRig({now}),a=new SamulAudio({...r,now});if(on)a.enable();
 const c=new SamulController({now,schedule(fn,ms){jobs.set(++id,{fn,due:time+ms});return id;},cancel:id=>jobs.delete(id),onChange:s=>states.push(s),onStrike:e=>{strikes.push(e);a.strike(e);},onSilence:reset=>a.silence(reset)});
 c.load(role);if(on)a.enable();const tick=()=>{const job=[...jobs].sort((a,b)=>a[1].due-b[1].due)[0];assert.ok(job);jobs.delete(job[0]);time=job[1].due;job[1].fn();};
 return{c,a,r,states,strikes,jobs,tick,finish(){c.start();c.press('●');for(let i=0;i<30&&c.phase!=='finished';i++){if(c.phase==='waiting'){if(c.correct===0)c.press(c.snapshot().target==='●'?'◇':'●');c.press(c.snapshot().target);}else tick();}},};}
for(const role of SAMUL_ROLES)test(`${role.name}: actual controller mute/on score traces equal; auto/user sides, no render/resume replay`,()=>{
 const muted=controllerRig(role.id,false),on=controllerRig(role.id,true);muted.finish();on.finish();assert.deepEqual(on.states,muted.states);assert.equal(on.strikes.length,17);assert.equal(on.strikes.filter(e=>e.kind==='automatic').length,12);assert.equal(on.strikes.filter(e=>e.kind==='user').length,5);assert.equal(on.c.correct,4);assert.equal(on.c.wrong,1);assert.equal(on.a.enabled,false);assert.equal(on.a.voices.size,0);assert.equal(on.jobs.size,0);
 for(const e of on.strikes){assert.equal(e.role===role.id,e.kind==='user');assert.ok(Number.isFinite(e.targetAt));assert.ok(Number.isInteger(e.turn));}
 assert.equal(muted.r.created,0);evidence[role.id]={strikes:on.strikes,final:on.states.at(-1),trace:on.r.trace};
});

test('enable mid-turn never fills a past auto cue; pause/resume does not replay and exit invalidates pending',async()=>{
 const r=controllerRig('buk',false);r.c.start();r.tick();r.tick();r.tick();assert.equal(r.c.phase,'automatic');assert.equal(r.r.created,0);await r.a.enable();assert.equal(r.r.trace.filter(e=>e.method==='start').length,0);
 r.c.emit();assert.equal(r.r.trace.filter(e=>e.method==='start').length,0);r.c.pause();r.c.start();assert.equal(r.r.trace.filter(e=>e.method==='start').length,0);r.tick();assert.ok(r.r.trace.some(e=>e.method==='start'));r.c.stop();assert.equal(r.a.enabled,false);assert.equal(r.a.voices.size,0);
 evidence.midTurn={strikes:r.strikes,trace:r.r.trace};
});

test('synthesis stays in lazy module, keeps one initial CSS and contains no buffer/sample/device APIs',()=>{
 const source=readFileSync(new URL('./samulAudio.js',import.meta.url),'utf8');assert.doesNotMatch(source,/\b(?:fetch|createBuffer|createBufferSource|decodeAudioData|getUserMedia|requestMIDIAccess|OfflineAudioContext)\b/);
 const main=readFileSync(new URL('../main.js',import.meta.url),'utf8');assert.doesNotMatch(main,/import.*samulAudio/);assert.match(main,/import '\.\/css\/samul\.css'/);
});
