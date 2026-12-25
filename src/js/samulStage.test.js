import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync } from 'node:fs';
import { SamulStageControl } from './samulStageControl.js';
import { SamulStage3d, createSceneGeometry } from './samulStage3d.js';
import { SamulController, SAMUL_ROLES } from './samul.js';
const evidence = {};
after(() => { if (process.env.SAMUL_STAGE_EVIDENCE) writeFileSync(process.env.SAMUL_STAGE_EVIDENCE, JSON.stringify(evidence, null, 2) + '\n'); });
const flush = async () => { for (let i=0;i<10;i++) await Promise.resolve(); };
function target(extra={}) { return { phase:'waiting', role:SAMUL_ROLES[2], currentRole:SAMUL_ROLES[2], myTurn:true, ...extra }; }
function emitter(extra={}) { const events=new Map(); return { ...extra, events, addEventListener(k,f){if(!events.has(k)) events.set(k,new Set());events.get(k).add(f);}, removeEventListener(k,f){events.get(k)?.delete(f);}, fire(k,e={}){for(const f of [...(events.get(k)||[])])f(e);} }; }
function rig({ reduced=false, supported=true, fragmentFail=false }={}) {
 let time=0,id=0,compile=0;const frames=new Map(),calls=[];
 const gl=new Proxy({COMPILE_STATUS:1,LINK_STATUS:2,VERTEX_SHADER:3,FRAGMENT_SHADER:4,FLOAT:5,TRIANGLES:6,
   createShader:()=>({id:++id}),getShaderParameter:()=>!(fragmentFail&&++compile===2), createProgram:()=>({id:++id}),getProgramParameter:()=>true,
   createBuffer:()=>({id:++id}),getUniformLocation:(_,s)=>s,getAttribLocation:(_,s)=>['aPosition','aNormal','aAlpha'].indexOf(s),getExtension:()=>({loseContext:()=>calls.push('loseContext')})
 },{get(o,k){return k in o?o[k]:(...args)=>calls.push([k,...args.map(v=>typeof v==='object'?'object':v)]);}});
 const node=tag=>emitter({tag,style:{},children:[],clientWidth:330,width:300,height:150,hidden:false,textContent:'',setAttribute(k,v){this[k]=v;},appendChild(n){this.children.push(n);n.parent=this;},remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);},getContext:()=>supported?gl:null});
 const motion=emitter({matches:reduced}),win=emitter({innerWidth:390,innerHeight:844,devicePixelRatio:2,matchMedia:()=>motion}),doc=emitter({hidden:false,createElement:node}),slot=node('div'),button=node('button');
 const env={window:win,document:doc,now:()=>time,raf:fn=>{frames.set(++id,fn);return id;},caf:key=>frames.delete(key)};
 const make=()=>new SamulStage3d(slot,()=>control.fail(),env);let loads=0;
 const control=new SamulStageControl({button,slot,canInput:()=>true,window:win,document:doc,load:()=>{loads++;return Promise.resolve({createSamulStage:make});}});
 return {control,button,slot,win,doc,motion,env,calls,frames,loads:()=>loads,step(ms=16){time+=ms;const batch=[...frames.values()];frames.clear();for(const fn of batch)fn(time);},now:()=>time};
}
test('off does not load/create a renderer; enable renders real 3D buffers once and idle has no frame loop',async()=>{
 const r=rig();r.control.update(target());r.control.strike({role:'buk',key:'off'});assert.equal(r.loads(),0);assert.equal(r.calls.length,0);assert.equal(r.frames.size,0);
 r.control.enable();await flush();assert.equal(r.loads(),1);assert.equal(r.control.readout.renderer.contexts,1);r.step();assert.equal(r.frames.size,0);
 const before=r.control.readout.renderer.frames;r.control.update(target());r.step();assert.equal(r.control.readout.renderer.frames,before);
 const meshes=createSceneGeometry();assert.equal(meshes.filter(m=>m.name==='contact-shadow').length,4);
 for(const role of [0,1,2,3]){const coords=meshes.filter(m=>m.role===role&&m.name!=='contact-shadow').flatMap(m=>[...m.data].filter((_,i)=>i%7<3));assert.ok(coords.every(Number.isFinite));}
 assert.ok(meshes.some(m=>m.name==='hourglass'));assert.ok(meshes.some(m=>m.name==='hanging-gong'));assert.ok(r.calls.some(c=>c[0]==='enable'));
 evidence.idle={loads:r.loads(),metrics:{...r.control.readout.renderer},meshes:meshes.map(m=>({name:m.name,role:m.role,vertices:m.data.length/7}))};r.control.off();
 assert.equal(r.frames.size,0);for(const key of ['buffers','programs','shaders','contexts','listeners','pending'])assert.equal(r.control.readout.renderer[key],0);
});
test('only current strike pulses; dedupe and reduced motion, pulse ends without permanent rendering',async()=>{
 const r=rig();r.control.update(target());r.control.enable();await flush();r.step();r.control.strike({role:'buk',key:'one'});r.step();assert.equal(r.frames.size,1);const start=r.control.renderer.pulseState.start;
 r.control.strike({role:'buk',key:'one'});assert.equal(r.control.renderer.pulseState.start,start);r.step(200);assert.equal(r.frames.size,0);assert.equal(r.control.renderer.pulseState,null);
 r.motion.matches=true;r.motion.fire('change');r.step();r.control.strike({role:'jing',key:'two'});r.step();assert.equal(r.frames.size,0);assert.equal(r.control.renderer.pulseState,null);
 evidence.pulse={durationMs:180,metrics:{...r.control.readout.renderer}};r.control.off();
});
test('pending load off/on races never create a stale renderer or replay past strikes',async()=>{
 const r=rig();let resolve,created=0;const deferred=new Promise(yes=>resolve=yes);r.control.load=()=>deferred;r.control.update(target());r.control.enable();r.control.strike({role:'buk',key:'past'});r.control.off();r.control.enable();r.control.off();
 resolve({createSamulStage(){created++;throw Error('must not create');}});await flush();assert.equal(created,0);assert.equal(r.frames.size,0);assert.equal(r.control.readout.managingEvents,0);
 r.control.enable();await flush();assert.equal(created,1);assert.equal(r.control.requested,false);assert.match(r.button.textContent,/재시도/);
 evidence.late={created,dropped:r.control.readout.droppedPulses,requested:r.control.requested};
});
test('module rejection retries on same button; unsupported/context loss clean up without touching practice',async()=>{
 const r=rig();let tries=0;r.control.load=()=>++tries===1?Promise.reject(Error('load')):Promise.resolve({createSamulStage:()=>new SamulStage3d(r.slot,()=>r.control.fail(),r.env)});
 r.control.update(target());r.control.enable();await flush();assert.equal(r.control.requested,false);assert.equal(r.control.pending,null);r.button.fire('click');await flush();r.step();assert.equal(tries,2);assert.equal(r.control.requested,true);
 r.control.renderer.canvas.fire('webglcontextlost',{preventDefault(){}});assert.equal(r.frames.size,0);assert.equal(r.control.requested,false);assert.equal(r.control.readout.renderer.contexts,0);
 const u=rig({supported:false});u.control.update(target());u.control.enable();await flush();assert.equal(u.control.requested,false);assert.match(u.slot.textContent,/연습은 계속/);assert.equal(u.frames.size,0);
 const f=rig({fragmentFail:true});f.control.update(target());f.control.enable();await flush();assert.equal(f.control.requested,false);assert.equal(f.calls.filter(c=>c[0]==='deleteShader').length,2);
 evidence.failure={retryRequests:tries,unsupportedRequested:u.control.requested,fragmentDeleted:2};
});
test('pause/background/landscape dispose GPU; resume recreates current state only; retry/exit turn off',async()=>{
 const r=rig();r.control.update(target());r.control.enable();await flush();r.step();let old=r.control.readout.renderer;
 r.control.update(target({phase:'paused'}));assert.equal(old.disposed,true);assert.equal(r.frames.size,0);assert.equal(r.control.requested,true);
 r.control.update(target({currentRole:SAMUL_ROLES[3],myTurn:false,phase:'automatic'}));await flush();r.step();assert.equal(r.control.renderer.state.currentRole.id,'jing');assert.equal(r.control.renderer.pulseState,null);assert.equal(r.loads(),1);
 old=r.control.readout.renderer;r.doc.hidden=true;r.doc.fire('visibilitychange');assert.equal(old.contexts,0);assert.equal(r.frames.size,0);r.doc.hidden=false;r.doc.fire('visibilitychange');await flush();r.step();
 old=r.control.readout.renderer;r.win.innerWidth=844;r.win.innerHeight=390;r.win.fire('resize');assert.equal(old.contexts,0);assert.match(r.slot.textContent,/패드 우선/);assert.equal(r.frames.size,0);
 r.win.innerWidth=390;r.win.innerHeight=844;r.win.fire('resize');await flush();r.step();r.control.update(target({phase:'idle'}));assert.equal(r.control.requested,false);assert.equal(r.frames.size,0);assert.equal(r.control.readout.managingEvents,0);
 evidence.lifecycle={requests:r.loads(),last:{...r.control.readout.renderer}};
});
for(const role of SAMUL_ROLES)test(`${role.name}: stage on/off leaves actual controller score/clock/strike/result trace identical`,async()=>{
 async function flow(enabled){const r=rig();let now=1000,id=0;const jobs=new Map(),states=[],strikes=[],results=[];
 const c=new SamulController({now:()=>now,schedule:(fn,ms)=>{jobs.set(++id,{fn,due:now+ms});return id;},cancel:key=>jobs.delete(key),onChange:s=>{states.push(s);r.control.update(s);},onStrike:e=>{strikes.push(e);r.control.strike(e);return false;},onSilence:reset=>reset?r.control.off():r.control.suspend(),onFinish:s=>results.push(s)});
 c.load(role.id);c.start();if(enabled){r.control.enable();await flush();}
 let wrong=false;for(let i=0;i<40&&c.phase!=='finished';i++){if(c.phase==='waiting'){if(!wrong){c.press(c.snapshot().target==='●'?'◇':'●');wrong=true;}c.press(c.snapshot().target);}else{const [key,job]=[...jobs][0];jobs.delete(key);now=job.due;job.fn();}r.step();}
 assert.equal(jobs.size,0);assert.equal(r.frames.size,0);assert.equal(r.control.readout.managingEvents,0);return {states,strikes,results};}
 const off=await flow(false),on=await flow(true);assert.deepEqual(on,off);assert.equal(on.results.length,1);assert.equal(on.results[0].score,400);assert.equal(on.results[0].accuracy,80);evidence[role.id]={strikes:on.strikes.length,results:on.results,states:on.states.length};
});
test('display module cannot call audio/controller; only stage module is dynamic and no new runtime dependency',()=>{
 const render=readFileSync(new URL('./samulStage3d.js',import.meta.url),'utf8'),adapter=readFileSync(new URL('./samulStageControl.js',import.meta.url),'utf8');
 assert.doesNotMatch(render,/AudioContext|createOscillator|fetch\(|\.press\(|setInterval|setTimeout/);assert.match(adapter,/import\('\.\/samulStage3d\.js'\)/);assert.doesNotMatch(adapter,/\.start\(|\.press\(|AudioContext/);
});

test('caption follows preparation/confirmation and capped drawing buffer preserves CSS aspect',async()=>{
 const r=rig();r.slot.clientWidth=1206;r.win.innerWidth=1280;r.win.innerHeight=800;r.control.update(target({phase:'preparing',myTurn:false}));r.control.enable();await flush();
 assert.match(r.control.renderer.caption.textContent,/준비/);const c=r.control.renderer.canvas;assert.equal(c.width,960);assert.ok(Math.abs(c.width/c.height-1206/240)<.02);
 r.control.update(target({phase:'between',myTurn:false}));assert.equal(r.control.renderer.caption.textContent,'북 · 확인');
 r.control.update(target());assert.equal(r.control.renderer.caption.textContent,'북 · 내 차례');r.control.off();
 const source=readFileSync(new URL('./samul.js',import.meta.url),'utf8');assert.match(source,/const HELP = '내 차례 F\/J: 원\/마름모 · Enter: 시작\/정지 · 소리: 전자 합성음';/);assert.match(source,/const HELP_TOUCH = '내 차례: 같은 모양 탭 · 소리: 전자 합성음';/);
 evidence.captionProjection={buffer:[c.width,c.height],CSS:[1206,240],help:'baseline strings restored after first UI clipping sample;final DOM not rerun'};
});

test('above-instrument pointer reuses the floor buffer, tracks confirmation and has no preparation/reduced-motion loop',async()=>{
 const r=rig({reduced:true});r.control.update(target({phase:'preparing',myTurn:false}));r.control.enable();await flush();r.step();const s=r.control.renderer;
 assert.equal(s.currentIndex,-1);assert.equal(s.metrics.buffers,34);assert.equal(s.metrics.draws,34);assert.match(s.caption.textContent,/준비/);assert.equal(r.calls.filter(c=>c[0]==='drawArrays'&&c[2]===36&&c[3]===3).length,0);
 const trace=[];for(const state of [target(),target({phase:'between',myTurn:false}),target({phase:'automatic',myTurn:false,currentRole:SAMUL_ROLES[3]})]){
  const before=s.metrics.draws;r.control.update(state);r.step();assert.equal(s.metrics.draws-before,35);trace.push({phase:state.phase,currentIndex:s.currentIndex,caption:s.caption.textContent});assert.equal(r.frames.size,0);
 }
 assert.deepEqual(trace.map(x=>x.currentIndex),[2,2,3]);assert.match(trace[1].caption,/확인/);assert.equal(s.metrics.buffers,34);assert.equal(s.metrics.vertices,4215);
 const frames=s.metrics.frames;r.control.update(target({phase:'automatic',myTurn:false,currentRole:SAMUL_ROLES[3]}));r.step();assert.equal(s.metrics.frames,frames);r.control.off();assert.equal(s.metrics.buffers,0);assert.equal(r.frames.size,0);evidence.pointer={trace,bufferCount:34,vertices:4215,preparationDraws:34,activeDraws:35,extraRequests:0,afterOff:{...s.metrics}};
});
