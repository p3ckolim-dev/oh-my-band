import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { initOfflineSave } from './offlineSave.js';
import { SamulStageControl } from './samulStageControl.js';
import { resultRetryRig } from './resultRetry.test-fixture.js';
const evidence={};after(()=>{if(process.env.OFFLINE_UI_EVIDENCE)writeFileSync(process.env.OFFLINE_UI_EVIDENCE,JSON.stringify(evidence,null,2)+'\n');});
const flush=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};
function node(extra={}){const events=new Map();return {...extra,textContent:'',setAttribute(){},addEventListener(k,f){events.set(k,f);},removeEventListener(k){events.delete(k);},fire(k,e={}){return events.get(k)?.(e);},events};}
function rig({state='activated',controlled=false,foreign=false}={}){
 const button=node(),status=node(),body={dataset:{}},worker=node({state,scriptURL:'https://offline.invalid/oh-my-band/offline-worker.js'}),requests=[];let registers=0,modeChanges=0,id=0;
 worker.postMessage=(data,ports=[])=>requests.push({data,port:ports[0]});
 class Channel{constructor(){const a={closed:false,close(){this.closed=true;}},b={close(){},postMessage(data){if(!a.closed)a.onmessage?.({data});}};this.port1=a;this.port2=b;}}
 const registration={scope:'https://offline.invalid/oh-my-band/',active:state==='activated'?worker:null,installing:state==='activated'?null:worker};
 const sw={controller:controlled?worker:null,async getRegistration(){return foreign?{scope:'https://offline.invalid/',active:{scriptURL:'https://offline.invalid/other.js'}}:undefined;},async register(){registers++;return registration;}};
 globalThis.document={body,getElementById:id=>id==='offline-save'?button:status};globalThis.window=node({isSecureContext:true});globalThis.location={origin:'https://offline.invalid'};globalThis.MessageChannel=Channel;Object.defineProperty(globalThis,'crypto',{value:{randomUUID:()=>`request-${++id}`},configurable:true});Object.defineProperty(globalThis,'navigator',{value:{serviceWorker:sw},configurable:true});
 const api=initOfflineSave(()=>modeChanges++);
 return {button,status,worker,requests,registration,api,body,get registers(){return registers;},get modeChanges(){return modeChanges;},reply(index,data){const r=requests[index];r.port.postMessage({id:r.data.id,...data});}};
}
test('only explicit save registers; first install waits for activation and complete acknowledgement',async()=>{
 const r=rig({state:'installing'});assert.equal(r.registers,0);assert.equal(r.requests.length,0);const done=r.button.fire('click');await flush();assert.equal(r.registers,1);assert.equal(r.requests.length,0);r.worker.state='installed';r.worker.fire('statechange');await flush();assert.equal(r.requests.length,0);assert.match(r.status.textContent,/저장 중/);
 r.worker.state='activated';r.worker.fire('statechange');await flush();assert.equal(r.requests[0].data.type,'SAVE');assert.doesNotMatch(r.status.textContent,/완료/);r.reply(0,{ok:true,ready:true});await done;assert.match(r.status.textContent,/저장 완료/);evidence.complete={registers:r.registers,label:r.status.textContent};
});
test('same button cancels pending save and rejects stale result; quota failure retries without deleting old resources',async()=>{
 const r=rig();const first=r.button.fire('click');await flush();assert.equal(r.requests.length,1);await r.button.fire('click');await first;assert.equal(r.requests[1].data.type,'CANCEL');r.reply(0,{ok:true,ready:true});assert.match(r.status.textContent,/취소/);
 const retry=r.button.fire('click');await flush();r.reply(2,{ok:false,error:'storage',previousReady:true});await retry;assert.match(r.status.textContent,/공간 부족.*이전 저장본/);assert.equal(r.button.textContent,'저장 재시도');
 const next=r.button.fire('click');await flush();r.reply(3,{ok:true,ready:true});await next;assert.match(r.status.textContent,/완료/);evidence.cancelQuota={registers:r.registers,cancelMessages:1,finally:r.status.textContent};
});
test('owned controller reports cached mode without registration; late status cannot overwrite save status',async()=>{
 const r=rig({controlled:true});assert.equal(r.requests[0].data.type,'STATUS');const save=r.button.fire('click');await flush();r.reply(0,{ok:true,ready:true,offline:true});await flush();assert.equal(r.api.offline,true);assert.equal(r.body.dataset.offlineSamul,'true');assert.match(r.status.textContent,/저장 중/);r.reply(1,{ok:true,ready:true});await save;assert.equal(r.modeChanges,1);evidence.offline={mode:true,registrationWasExplicit:r.registers===1};
 const other=rig({foreign:true});await other.button.fire('click');assert.equal(other.registers,0);assert.match(other.status.textContent,/실패/);
});
test('cached-mode App blocks unprepared lazy entry/list and stage never loads; online code paths remain available',async()=>{
 const r=resultRetryRig();delete r.app.ensureInstrument;r.app.offlineSave={offline:true};r.app.currentInstrument='piano';r.app.loadPresetSongsList();assert.match(r.app.songsListContainer.textContent,/사물놀이만 저장/);await assert.rejects(r.app.ensureInstrument('piano'),/연결 필요/);await assert.rejects(r.app.ensureInstrument('drum'),/연결 필요/);
 const button=node(),slot={hidden:false},doc={body:{dataset:{offlineSamul:'true'}}};let imports=0;const control=new SamulStageControl({button,slot,canInput:()=>true,window:{},document:doc,load:()=>{imports++;throw Error('not allowed');}});assert.equal(button.textContent,'3D 연결 필요');button.fire('click');assert.equal(imports,0);assert.equal(control.requested,false);
 r.app.offlineSave.offline=false;await assert.rejects(r.app.ensureInstrument('piano'),error=>error.code==='ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING');evidence.boundary={unpreparedEntriesRejected:2,stageImports:imports,onlineReachedDynamicImportBoundary:true};
});
