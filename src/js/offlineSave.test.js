import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { initOfflineSave } from './offlineSave.js';
import { SamulStageControl } from './samulStageControl.js';
import { resultRetryRig } from './resultRetry.test-fixture.js';
const evidence={};after(()=>{if(process.env.OFFLINE_UI_EVIDENCE)writeFileSync(process.env.OFFLINE_UI_EVIDENCE,JSON.stringify(evidence,null,2)+'\n');});
const flush=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};
function node(extra={}){const events=new Map();return {...extra,textContent:'',setAttribute(){},addEventListener(k,f){events.set(k,f);},removeEventListener(k){events.delete(k);},fire(k,e={}){return events.get(k)?.(e);},events};}
function rig({state='activated',controlled=false,foreign=false,onModeChange=()=>{}}={}){
 const button=node(),status=node(),body={dataset:{}},worker=node({state,scriptURL:'https://offline.invalid/oh-my-band/offline-worker.js'}),requests=[];let registers=0,modeChanges=0,id=0;
 worker.postMessage=(data,ports=[])=>requests.push({data,port:ports[0]});
 class Channel{constructor(){const a={closed:false,close(){this.closed=true;}},b={close(){},postMessage(data){if(!a.closed)a.onmessage?.({data});}};this.port1=a;this.port2=b;}}
 const registration={scope:'https://offline.invalid/oh-my-band/',active:state==='activated'?worker:null,installing:state==='activated'?null:worker};
 const sw={controller:controlled?worker:null,async getRegistration(){return foreign?{scope:'https://offline.invalid/',active:{scriptURL:'https://offline.invalid/other.js'}}:undefined;},async register(){registers++;return registration;}};
 globalThis.document=node({body,hidden:false,getElementById:id=>id==='offline-save'?button:status});globalThis.window=node({isSecureContext:true,innerWidth:390,innerHeight:844});globalThis.location={origin:'https://offline.invalid'};globalThis.MessageChannel=Channel;Object.defineProperty(globalThis,'crypto',{value:{randomUUID:()=>`request-${++id}`},configurable:true});Object.defineProperty(globalThis,'navigator',{value:{serviceWorker:sw},configurable:true});
 const api=initOfflineSave(state=>{modeChanges++;onModeChange(state);});
 return {button,status,worker,requests,registration,api,body,doc:globalThis.document,win:globalThis.window,get registers(){return registers;},get modeChanges(){return modeChanges;},reply(index,data){const r=requests[index];r.port.postMessage({id:r.data.id,...data});}};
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
test('latest confirmed SAVE releases offline mode and existing App/stage gates without navigation',async()=>{
 const r=rig({controlled:true});r.reply(0,{ok:true,ready:true,offline:true});await flush();
 const appRig=resultRetryRig();delete appRig.app.ensureInstrument;appRig.app.offlineSave=r.api;appRig.app.currentInstrument='piano';appRig.app.loadPresetSongsList();assert.match(appRig.app.songsListContainer.textContent,/사물놀이만 저장/);
 await assert.rejects(appRig.app.ensureInstrument('piano'),/연결 필요/);await assert.rejects(appRig.app.ensureInstrument('drum'),/연결 필요/);
 const button=node(),slot={hidden:false};let loads=0;const stage=new SamulStageControl({button,slot,canInput:()=>true,document:r.doc,window:r.win,load:()=>{loads++;return Promise.resolve({createSamulStage:()=>({metrics:{},update(){},dispose(){}})});}});
 stage.update({phase:'waiting'});button.fire('click');assert.equal(loads,0);
 const save=r.button.fire('click');await flush();assert.equal(r.api.offline,true);r.reply(1,{ok:true,ready:true,offline:false});await save;
 assert.equal(r.api.offline,false);assert.equal(r.body.dataset.offlineSamul,'false');assert.equal(r.modeChanges,2);assert.match(r.status.textContent,/저장 완료/);
 for(const instrument of ['piano','drum'])await assert.rejects(appRig.app.ensureInstrument(instrument),error=>error.code==='ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING');
 button.fire('click');await flush();assert.equal(loads,1);assert.equal(stage.requested,true);stage.off();
 evidence.recovered={getter:r.api.offline,dataset:r.body.dataset.offlineSamul,modeChanges:r.modeChanges,AppGate:'both proceed to actual VM dynamic-import boundary,not native import',stageLoadRequests:loads,label:r.status.textContent};
});
test('old STATUS success or rejection cannot write mode or status after newer SAVE or cancellation',async()=>{
 const a=rig({controlled:true}),done=a.button.fire('click');await flush();a.reply(1,{ok:true,ready:true,offline:false});await done;const label=a.status.textContent;
 a.reply(0,{ok:true,ready:true,offline:true});await flush();assert.equal(a.api.offline,false);assert.notEqual(a.body.dataset.offlineSamul,'true');assert.equal(a.status.textContent,label);assert.equal(a.modeChanges,0);
 const b=rig({controlled:true}),saving=b.button.fire('click');await flush();b.reply(1,{ok:true,ready:true,offline:false});await saving;b.reply(0,{ok:false,error:'save'});await flush();assert.match(b.status.textContent,/저장 완료/);assert.equal(b.api.offline,false);
 const c=rig({controlled:true});c.win.fire('pagehide');c.reply(0,{ok:true,ready:true,offline:true});await flush();assert.equal(c.api.offline,false);assert.notEqual(c.body.dataset.offlineSamul,'true');assert.equal(c.modeChanges,0);
 evidence.staleStatus={afterSave:{offline:a.api.offline,label:a.status.textContent,modeChanges:a.modeChanges},afterPagehide:{offline:c.api.offline,modeChanges:c.modeChanges},lateRejectionLabel:b.status.textContent};
});
test('failure, incomplete or unconfirmed reply and cancelled/pagehidden late SAVE never create online success',async()=>{
 const r=rig({controlled:true});r.reply(0,{ok:true,ready:true,offline:true});await flush();
 const failed=r.button.fire('click');await flush();r.reply(1,{ok:false,error:'storage',previousReady:true,offline:false});await failed;assert.equal(r.api.offline,true);assert.match(r.status.textContent,/공간 부족/);
 const incomplete=r.button.fire('click');await flush();r.reply(2,{ok:true,ready:false,offline:false});await incomplete;assert.equal(r.api.offline,true);assert.match(r.status.textContent,/실패/);
 const unconfirmed=r.button.fire('click');await flush();r.reply(3,{ok:true,ready:true});await unconfirmed;assert.equal(r.api.offline,true);
 const pending=r.button.fire('click');await flush();await r.button.fire('click');await pending;r.reply(4,{ok:true,ready:true,offline:false});assert.equal(r.api.offline,true);assert.match(r.status.textContent,/취소/);
 const latest=r.button.fire('click');await flush();r.reply(4,{ok:false,error:'save'});r.reply(6,{ok:true,ready:true,offline:false});await latest;assert.equal(r.api.offline,false);assert.match(r.status.textContent,/완료/);
 const hidden=rig({controlled:true});hidden.reply(0,{ok:true,ready:true,offline:true});await flush();const operation=hidden.button.fire('click');await flush();hidden.win.fire('pagehide');await operation;hidden.reply(1,{ok:true,ready:true,offline:false});await flush();assert.equal(hidden.api.offline,true);assert.equal(hidden.body.dataset.offlineSamul,'true');assert.match(hidden.status.textContent,/취소/);
 const queued=rig({controlled:true});queued.reply(0,{ok:true,ready:true,offline:true});await flush();const completed=queued.button.fire('click');await flush();queued.reply(1,{ok:true,ready:true,offline:false});queued.win.fire('pagehide');await completed;assert.equal(queued.api.offline,true);assert.equal(queued.body.dataset.offlineSamul,'true');assert.match(queued.status.textContent,/취소/);
 evidence.failureLifecycle={afterConfirmedRetry:r.api.offline,modeChanges:r.modeChanges,hiddenAfterLateSuccess:hidden.api.offline,queuedSuccessBeforePagehide:queued.api.offline,label:hidden.status.textContent};
 const other=rig({foreign:true});await other.button.fire('click');assert.equal(other.registers,0);assert.match(other.status.textContent,/실패/);
});
test('cached-mode App blocks unprepared lazy entry/list and stage never loads; online code paths remain available',async()=>{
 const r=resultRetryRig();delete r.app.ensureInstrument;r.app.offlineSave={offline:true};r.app.currentInstrument='piano';r.app.loadPresetSongsList();assert.match(r.app.songsListContainer.textContent,/사물놀이만 저장/);await assert.rejects(r.app.ensureInstrument('piano'),/연결 필요/);await assert.rejects(r.app.ensureInstrument('drum'),/연결 필요/);
 const button=node(),slot={hidden:false},doc={body:{dataset:{offlineSamul:'true'}}};let imports=0;const control=new SamulStageControl({button,slot,canInput:()=>true,window:{},document:doc,load:()=>{imports++;throw Error('not allowed');}});assert.equal(button.textContent,'3D 연결 필요');button.fire('click');assert.equal(imports,0);assert.equal(control.requested,false);
 r.app.offlineSave.offline=false;await assert.rejects(r.app.ensureInstrument('piano'),error=>error.code==='ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING');evidence.boundary={unpreparedEntriesRejected:2,stageImports:imports,onlineReachedDynamicImportBoundary:true};
});

function lobbyRig(){
 const model=resultRetryRig(),app=model.app,cards=["piano","drum","samul"].map(name=>{const card=model.node("card-"+name);card.dataset.instrument=name;card.attrs={};card.setAttribute=(key,value)=>card.attrs[key]=value;return card;});
 app.instrumentTabs.querySelectorAll=()=>cards;app.currentSong=null;app.currentInstrument="piano";app.practiceRequest=0;
 let roleRenders=0,loads=0,roles=[],content='';const list=app.songsListContainer;
 // A node-lifetime model, not native DOM focus evidence (covered by browser records).
 const clear=()=>{for(const n of roles)n.isConnected=false;if(roles.includes(model.environment.document.activeElement))model.environment.document.activeElement=model.environment.document.body;roles=[];};
 for(const property of ['innerHTML','textContent'])Object.defineProperty(list,property,{configurable:true,get:()=>content,set:value=>{content=value;clear();}});
 list.querySelector=selector=>selector==='[data-samul-role]'?roles.find(n=>n.dataset.samulRole)??null:null;
 list.appendChild=n=>{n.isConnected=true;roles.push(n);};
 model.environment.document.createElement=()=>model.node('role-retry');
 app.ensureInstrument=async name=>{assert.equal(name,"samul");loads++;};
 app.samulView={releaseInputs(){},renderRoles(){roleRenders++;list.textContent='';roles=['kkwaenggwari','janggu','buk','jing'].map(id=>({dataset:{samulRole:id},isConnected:true}));}};
 const client=rig({controlled:true,onModeChange:state=>app.handleOfflineMode(state)});app.offlineSave=client.api;
 return{...model,cards,client,get roles(){return roles;},get loads(){return loads;},get roleRenders(){return roleRenders;}};
}
test("confirmed ready offline first lobby selects Samul through shared selection with no focus or early module request",async()=>{
 const m=lobbyRig();assert.equal(m.app.currentInstrument,"piano");assert.equal(m.loads,0);const active=m.environment.document.activeElement;m.client.reply(0,{ok:true,ready:true,offline:true});await flush();assert.equal(m.app.currentInstrument,"samul");assert.equal(m.loads,1);assert.equal(m.roleRenders,1);assert.equal(m.environment.document.activeElement,active);assert.equal(m.cards[2].attrs["aria-pressed"],"true");assert.equal(m.cards[0].attrs["aria-disabled"],"true");assert.equal(m.cards[0].querySelector(".active-badge").textContent,"연결 필요");
 const save=m.client.button.fire("click");await flush();m.client.reply(1,{ok:true,ready:true,offline:false,reused:true});await save;assert.equal(m.app.currentInstrument,"samul");assert.equal(m.cards[0].attrs["aria-disabled"],"false");evidence.firstLobby={selected:m.app.currentInstrument,initialRequests:0,selectedRequests:1,focusUnchanged:true,recoveryKeepsChoice:true};
});
test("late offline status cannot override actual user choice, preparation, active practice or unready first document",async()=>{
 for(const condition of ["user","preparing","playing","unready"]){const m=lobbyRig();if(condition==="user"){m.app.selectInstrument("samul");await flush();}if(condition==="preparing")m.app.practiceRequest=1;if(condition==="playing")m.app.practiceView.classList.add("active");const current=m.app.currentInstrument,loads=m.loads,active=m.environment.document.activeElement;m.client.reply(0,{ok:true,ready:condition!=="unready",offline:true});await flush();assert.equal(m.app.currentInstrument,current);assert.equal(m.environment.document.activeElement,active);if(condition!=="user")assert.equal(m.loads,loads);if(condition==="playing")assert.equal(m.roleRenders,0);}
 evidence.lateLobby={userChoicePreserved:true,preparationPreserved:true,playingNotReplaced:true,unreadyNoAutoChoice:true};
});

test('SAVE recovery preserves existing role object and modeled keyboard focus while clearing card restrictions',async()=>{
 const m=lobbyRig();m.client.reply(0,{ok:true,ready:true,offline:true});await flush();
 const original=m.roles[2];m.environment.document.activeElement=original;
 const renders=m.roleRenders,save=m.client.button.fire('click');await flush();
 m.client.reply(1,{ok:true,ready:true,offline:false,reused:true});await save;
 assert.equal(m.roles[2],original);assert.equal(original.isConnected,true);
 assert.equal(m.environment.document.activeElement,original);assert.equal(m.roleRenders,renders);
 assert.equal(m.cards[0].attrs['aria-disabled'],'false');assert.equal(m.cards[2].attrs['aria-pressed'],'true');
 evidence.roleRecovery={sameObject:true,connected:true,modeledFocusPreserved:true,nativeFocus:'separate real App browser evidence'};
});

test('late initial STATUS preserves roles selected by the user',async()=>{
 const m=lobbyRig();m.app.selectInstrument('samul');await flush();
 const original=m.roles[2];m.environment.document.activeElement=original;
 m.client.reply(0,{ok:true,ready:true,offline:true});await flush();
 assert.equal(m.roles[2],original);assert.equal(original.isConnected,true);
 assert.equal(m.environment.document.activeElement,original);assert.equal(m.cards[0].attrs['aria-disabled'],'true');
});

test('missing/loading/failed roles still render or retry; other instruments retain their reload path',async()=>{
 const m=lobbyRig();m.app.currentInstrument='samul';m.app.instrumentChoiceMade=true;
 m.app.ensureInstrument=async()=>{throw Error('fixture module failure');};
 m.app.handleOfflineMode({offline:false,ready:true});await flush();
 assert.match(m.roles[0].textContent,/역할 준비 실패/);assert.equal(m.app.songsListContainer.querySelector('[data-samul-role]'),null);
 m.app.ensureInstrument=async()=>{};await m.roles[0].fire('click');await flush();
 assert.equal(m.roles.length,4);assert.equal(m.roles[2].dataset.samulRole,'buk');
 m.app.songsListContainer.textContent='역할 준비 중';const renders=m.roleRenders;
 m.app.handleOfflineMode({offline:false,ready:true});await flush();assert.equal(m.roleRenders,renders+1);
 m.app.currentInstrument='piano';let reloads=0;m.app.loadPresetSongsList=()=>reloads++;
 m.app.handleOfflineMode({offline:false,ready:true});assert.equal(reloads,1);
});
