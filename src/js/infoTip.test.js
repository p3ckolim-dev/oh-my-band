import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { initInfoTip } from './infoTip.js';
const evidence={};
after(()=>{if(process.env.INFO_TIP_EVIDENCE)writeFileSync(process.env.INFO_TIP_EVIDENCE,JSON.stringify(evidence,null,2)+'\n');});
function events(extra={}){const listeners=new Map();return {...extra,listeners,addEventListener(k,f){if(!listeners.has(k))listeners.set(k,new Set());listeners.get(k).add(f);},removeEventListener(k,f){listeners.get(k)?.delete(f);},fire(k,e={}){const v={preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;},...e};for(const f of [...listeners.get(k)||[]])f(v);return v;}};}
function rig(mode='samul'){
 let width=1280,coarse=false,releases=0,focusCalls=0,text='',writes=0;const classes=new Set([mode+'-mode', 'practice-active']);
 const tip=events({hidden:true,contains:n=>n===tip});Object.defineProperty(tip,'textContent',{get:()=>text,set:v=>{text=v;writes++;}});
 const trigger=events({dataset:{samulHelp:'내 차례 F/J: 원/마름모 · Enter: 시작/정지 · 소리: 전자 합성음',samulHelpTouch:'내 차례: 같은 모양 탭 · 소리: 전자 합성음'},setAttribute(k,v){this[k]=v;},contains:n=>n===trigger,focus(){focusCalls++;doc.activeElement=trigger;trigger.fire('focus');}});
 const doc=events({body:{dataset:{},classList:{contains:k=>classes.has(k)}},activeElement:trigger,hidden:false,getElementById:id=>id==='play-help'?trigger:tip}),win=events({});
 const media=events({});Object.defineProperty(media,'matches',{get:()=>coarse||width<=900});
 globalThis.document=doc;globalThis.window=win;globalThis.matchMedia=q=>q==='(hover: hover)'?{matches:true}:media;
 const help=initInfoTip(()=>releases++);
 return {tip,trigger,doc,win,media,help,classes,get releases(){return releases;},get focusCalls(){return focusCalls;},get writes(){return writes;},change(w,c=false){const before=media.matches;width=w;coarse=c;if(media.matches!==before)media.fire('change');}};
}
test('opened help switches only at device predicate changes without closing/releasing/focusing or repeated writes',()=>{
 const r=rig();r.trigger.fire('click');assert.match(r.tip.textContent,/F\/J.*Enter/);const initial={releases:r.releases,focus:r.focusCalls,writes:r.writes};
 r.change(390);assert.equal(r.tip.hidden,false);assert.equal(r.trigger['aria-expanded'],'true');assert.doesNotMatch(r.tip.textContent,/F\/J|Enter/);assert.equal(r.releases,initial.releases);assert.equal(r.focusCalls,initial.focus);
 const n=r.writes;r.change(844);assert.equal(r.writes,n);r.change(1280);assert.match(r.tip.textContent,/F\/J.*Enter/);r.change(1280,true);assert.doesNotMatch(r.tip.textContent,/F\/J|Enter/);
 evidence.samul={initial,narrow:'내 차례: 같은 모양 탭 · 소리: 전자 합성음',writes:r.writes,releaseUnchanged:r.releases===initial.releases,focusUnchanged:r.focusCalls===initial.focus};r.help.close();assert.equal(r.media.listeners.get('change').size,0);const closedWrites=r.writes;r.change(1280);assert.equal(r.writes,closedWrites);
});
for(const mode of ['piano','drum'])test(`${mode} retains original text and close/focus/key/dismiss contracts across widths`,()=>{
 const r=rig(mode);r.trigger.fire('click');const pc=r.tip.textContent;r.change(390);const touch=r.tip.textContent;assert.notEqual(pc,touch);r.change(1280);assert.equal(r.tip.textContent,pc);
 if(mode==='piano'){assert.equal(pc,'건반에서 Enter/Space: 연주. Space: 메트로놈.');assert.match(touch,/주황색 건반/);}else{assert.match(pc,/S\/D\/J\/K\/Space/);assert.match(touch,/같은 박자/);}
 assert.equal(r.doc.fire('keydown',{key:'Tab'}).stopped,undefined);assert.equal(r.doc.fire('keydown',{key:'F'}).stopped,true);
 const e=r.doc.fire('keydown',{key:'Escape'});assert.equal(e.prevented,true);assert.equal(r.help.isOpen,false);assert.equal(r.focusCalls,1);assert.equal(r.media.listeners.get('change').size,0);
 r.trigger.fire('click');assert.equal(r.help.isOpen,true);const dismiss=r.doc.fire('pointerdown',{target:{}});assert.equal(dismiss.prevented,true);assert.equal(dismiss.stopped,true);assert.equal(r.help.isOpen,false);
 assert.equal(r.doc.fire('pointerup').prevented,true);assert.equal(r.doc.fire('click').prevented,true);evidence[mode]={pc,touch,focusCalls:r.focusCalls};
});
test('focus/hover pinning and blur/visibility cleanup keep the one device watcher scoped to open help',()=>{
 const r=rig();r.trigger.fire('focus');r.trigger.fire('pointerenter',{pointerType:'mouse'});assert.equal(r.media.listeners.get('change').size,1);r.trigger.fire('blur');assert.equal(r.help.isOpen,false);
 r.trigger.fire('click');r.doc.hidden=true;r.doc.fire('visibilitychange');assert.equal(r.help.isOpen,false);assert.equal(r.media.listeners.get('change').size,0);
 r.doc.hidden=false;r.trigger.fire('click');r.win.fire('blur');assert.equal(r.help.isOpen,false);assert.equal(r.media.listeners.get('change').size,0);
});

test("lobby help describes the actual selection and keeps keyboard dismissal separate from playing help",()=>{
 const rows=[];for(const mode of ["piano","drum","samul"]){const r=rig(mode);r.classes.delete("practice-active");r.trigger.fire("click");if(mode==="samul")assert.match(r.tip.textContent,/역할.*기본 무음/);else assert.match(r.tip.textContent,/곡 선택.*마이크.*입력 장치/);r.change(390);if(mode!=="samul")assert.match(r.tip.textContent,/곡을 탭.*마이크/);const text=r.tip.textContent;assert.equal(r.doc.fire("keydown",{key:"Tab"}).stopped,undefined);assert.equal(r.doc.fire("keydown",{key:"F"}).stopped,true);r.doc.fire("keydown",{key:"Escape"});assert.equal(r.help.isOpen,false);assert.equal(r.focusCalls,1);rows.push({mode,text,escapeFocusCalls:r.focusCalls});}evidence.lobby=rows;
 const saved=rig("samul");saved.classes.delete("practice-active");saved.doc.body.dataset.offlineSamul="true";saved.trigger.fire("click");assert.match(saved.tip.textContent,/사물놀이만 저장됨.*연결 필요/);saved.help.close();
});
