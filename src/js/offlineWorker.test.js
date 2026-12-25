import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash, webcrypto } from 'node:crypto';
const template=readFileSync(new URL('../../build/samulOfflineWorker.js',import.meta.url),'utf8');
const sha=x=>createHash('sha256').update(x).digest('hex'),base='https://offline.invalid/oh-my-band/';
const evidence={};after(()=>{if(process.env.OFFLINE_WORKER_EVIDENCE)writeFileSync(process.env.OFFLINE_WORKER_EVIDENCE,JSON.stringify(evidence,null,2)+'\n');});
function release(tag){const bodies=new Map([['index.html',`<script src="assets/index-${tag}.js"></script>`],['favicon.svg','<svg/>'],['icons.svg','<svg/>'],['app.webmanifest','{}'],['offline-icon.svg','<svg/>'],[`assets/index-${tag}.js`,`/* symbol ${tag} */`],[`assets/index-${tag}.css`,'.symbol{}'],[`assets/samul-entry-${tag}.js`,`/* shapes ${tag} */`]]);const data={protocol:'omb-samul-offline-v1',workerHash:sha(template),files:[...bodies].sort().map(([path,text])=>({path,bytes:Buffer.byteLength(text),sha256:sha(text)}))};return {data:{...data,version:sha(JSON.stringify(data))},bodies};}
function storage(){const maps=new Map();let quota=false;return {maps,get quota(){return quota;},set quota(x){quota=x;},async open(name){if(!maps.has(name))maps.set(name,new Map());const map=maps.get(name);return {async match(key){return map.get(typeof key==='string'?key:key.url)?.clone();},async put(key,response){if(quota&&name.startsWith('omb-samul-offline-v1-'))throw new DOMException('full','QuotaExceededError');map.set(typeof key==='string'?key:key.url,response.clone());},async delete(key){return map.delete(typeof key==='string'?key:key.url);},async keys(){return [...map.keys()].map(x=>new Request(x));}};},async delete(name){return maps.delete(name);},async keys(){return [...maps.keys()];}};}
function worker(rel,cache=storage(),net={offline:false}){
 const events={},requests=[];let held;
 const fetch=async(input,options={})=>{const href=typeof input==='string'?input:input.url;const path=href.slice(base.length);requests.push({path,method:options.method||input.method||'GET'});assert.ok(href.startsWith(base));assert.ok(!path.includes('audio/'));
  if(net.offline)throw Error('network unavailable');if(options.method==='HEAD')return new Response('');if(net.fail===path)throw Error('download failed');
  if(net.hold===path)await new Promise((resolve,reject)=>{held=resolve;options.signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true});});
  const body=rel.bodies.get(path);if(body===undefined)return new Response('missing',{status:404});return new Response(net.corrupt===path?'corrupt':body);};
 const context=vm.createContext({self:{location:{origin:'https://offline.invalid'},addEventListener:(k,f)=>events[k]=f},crypto:webcrypto,Response,Request,Headers,URL,TextEncoder,Uint8Array,AbortController,caches:cache,fetch,console});
 vm.runInContext(template.replace('/* RELEASE */null',JSON.stringify(rel.data)),context);
 const message=async(type,id='save-1',client={id:'client',url:base})=>{let promise=Promise.resolve(),answer;events.message({data:{type,id},source:client,ports:type==='CANCEL'?[]:[{postMessage:x=>answer=x}],waitUntil:x=>promise=x});await promise;return answer;};
 const read=async(path='',navigate=false)=>{let response;events.fetch({request:{url:base+path,method:'GET',mode:navigate?'navigate':'cors',headers:new Headers()},resultingClientId:'new-client',clientId:'client',respondWith:p=>response=p});return response?await response:undefined;};
 return {message,read,events,requests,cache,net,releaseHeld:()=>held?.()};
}
test('registration context alone stores no files; explicit SAVE verifies complete unit and offline navigation/assets',async()=>{
 const a=release('A'),w=worker(a);assert.equal((await w.cache.keys()).length,0);assert.equal(w.requests.length,0);assert.equal(w.events.install,undefined);assert.equal(w.events.activate,undefined);
 const saved=await w.message('SAVE');assert.equal(saved.ok,true);assert.equal(saved.ready,true);assert.equal(saved.files,8);assert.equal(w.requests.length,8);w.net.offline=true;
 assert.equal(await(await w.read('',true)).text(),a.bodies.get('index.html'));assert.equal(await(await w.read('assets/index-A.js')).text(),a.bodies.get('assets/index-A.js'));const state=await w.message('STATUS','status-1',{id:'new-client',url:base});assert.equal(state.offline,true);assert.equal(state.ready,true);
 evidence.saved={saved,requestPaths:w.requests.map(x=>x.path),cacheNames:await w.cache.keys(),offlineState:state};
});
test('failed download/hash/quota never publishes partial version and keeps previous complete version',async()=>{
 for(const failure of ['network','hash','quota']){
  const cache=storage(),a=release('A'),old=worker(a,cache);await old.message('SAVE');const b=release('B'),net={},next=worker(b,cache,net);
  if(failure==='network')net.fail='assets/index-B.js';if(failure==='hash')net.corrupt='assets/index-B.js';if(failure==='quota')cache.quota=true;
  const value=await next.message('SAVE');assert.equal(value.ok,false);if(failure==='quota')assert.equal(value.error,'storage');cache.quota=false;net.offline=true;old.net.offline=true;
  assert.equal(await(await old.read('',true)).text(),a.bodies.get('index.html'));assert.equal((await cache.keys()).filter(x=>x.startsWith('omb-samul-offline-v1-')).length,1);
  evidence[failure]={result:value,remainingCaches:await cache.keys()};
 }
});
test('successful update is a complete unit even under old active worker; old hashed assets remain available',async()=>{
 const cache=storage(),a=release('A'),old=worker(a,cache);await old.message('SAVE');const b=release('B'),next=worker(b,cache);await next.message('SAVE');old.net.offline=true;
 assert.equal(await(await old.read('',true)).text(),b.bodies.get('index.html'));assert.equal(await(await old.read('assets/index-A.js')).text(),a.bodies.get('assets/index-A.js'));assert.equal(await(await old.read('assets/index-B.js')).text(),b.bodies.get('assets/index-B.js'));
 const bcache=[...cache.maps].find(([,m])=>m.has(base+'assets/index-B.js'))[1];bcache.set(base+'assets/index-B.js',new Response('tampered'));
 assert.equal(await(await old.read('',true)).text(),a.bodies.get('index.html'));evidence.update={completeVersions:2,oldActiveServesNew:true,tamperedLatestFallsBack:true};
});
test('cancel before validation or during download deletes only its pending cache; duplicate request cannot start twice',async()=>{
 const early=worker(release('A'));const pending=early.message('SAVE');await early.message('CANCEL');assert.equal((await pending).ok,false);assert.equal(early.requests.length,0);
 const r=release('B'),net={hold:'app.webmanifest'},w=worker(r,storage(),net),first=w.message('SAVE');for(let i=0;i<200&&!w.requests.length;i++)await new Promise(resolve=>setImmediate(resolve));
 assert.equal((await w.message('SAVE')).ok,false);await w.message('CANCEL');assert.equal((await first).ok,false);assert.equal((await w.cache.keys()).filter(x=>x.startsWith('omb-samul-offline-v1-')).length,0);evidence.cancel={earlyRequests:early.requests.length,duringDownload:w.requests.length,completePublished:false};
});
test('ownership, unsafe inventory and nonapp/query/range/media fetches cannot cache arbitrary responses',async()=>{
 const a=release('A');a.data.files[0].path='audio/drums/not-allowed.wav';const bad=worker(a);assert.equal((await bad.message('SAVE')).ok,false);assert.equal(bad.requests.length,0);
 const w=worker(release('B'));assert.equal(await w.message('SAVE','owned',{id:'other',url:'https://other.invalid/oh-my-band/'}),undefined);assert.equal(w.requests.length,0);
 for(const href of ['https://other.invalid/x',base+'audio/drums/sentinel',base+'../private',base+'assets/index-B.js?q=1']){let called=false;w.events.fetch({request:{url:href,method:'GET',mode:'cors',headers:new Headers()},respondWith(){called=true;}});assert.equal(called,false);}
 let called=false;w.events.fetch({request:{url:base+'assets/index-B.js',method:'GET',mode:'cors',headers:new Headers({Range:'bytes=0-1'})},respondWith(){called=true;}});assert.equal(called,false);assert.equal(w.requests.length,0);evidence.scope={unsafeInventoryRefused:true,foreignClientIgnored:true,unownedFetchNotIntercepted:true};
});

test('overlapping workers publish complete markers without losing either version or old-page assets',async()=>{
 const cache=storage(),a=worker(release('A'),cache),b=worker(release('B'),cache);const values=await Promise.all([a.message('SAVE','one'),b.message('SAVE','two')]);assert.ok(values.every(x=>x.ok&&x.ready));a.net.offline=true;
 assert.equal(await(await a.read('assets/index-A.js')).text(),'/* symbol A */');assert.equal(await(await a.read('assets/index-B.js')).text(),'/* symbol B */');evidence.concurrent={completeVersions:2,olderAssetsRetained:true};
});
