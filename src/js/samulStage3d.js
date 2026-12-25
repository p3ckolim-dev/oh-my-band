// Procedural WebGL display only. No images, models, textures, audio or simulation.
const ROLES = ['kkwaenggwari', 'janggu', 'buk', 'jing'];
const NAMES = ['꽹과리', '장구', '북', '징'];
const X = [-3.45, -1.15, 1.15, 3.45];
const VERTEX = `attribute vec3 aPosition;attribute vec3 aNormal;attribute float aAlpha;
uniform mat4 uVP;uniform mat4 uModel;varying vec3 vWorld;varying vec3 vNormal;varying float vAlpha;
void main(){vec4 w=uModel*vec4(aPosition,1.0);vWorld=w.xyz;vNormal=mat3(uModel)*aNormal;vAlpha=aAlpha;gl_Position=uVP*w;}`;
const FRAGMENT = `precision mediump float;varying vec3 vWorld;varying vec3 vNormal;varying float vAlpha;
uniform vec4 uColor;uniform vec3 uEye;uniform float uSpec;uniform float uUnlit;uniform float uPulse;
void main(){vec3 n=normalize(vNormal),l=normalize(vec3(-0.45,0.9,0.65)),v=normalize(uEye-vWorld);
float diffuse=max(dot(n,l),0.0);float spec=pow(max(dot(n,normalize(l+v)),0.0),28.0)*uSpec;
vec3 lit=uColor.rgb*(0.24+0.76*diffuse)+vec3(spec)+vec3(0.18,0.055,0.012)*uPulse;
vec3 c=mix(sqrt(max(lit,vec3(0.0))),uColor.rgb,uUnlit);gl_FragColor=vec4(c,uColor.a*vAlpha);}`;
const ID = () => new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
export function multiply(a,b) { const r=new Float32Array(16);for(let c=0;c<4;c++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)r[c*4+i]+=a[k*4+i]*b[c*4+k];return r; }
function viewMatrix(eye,target) {
  const norm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const z=norm(eye.map((x,i)=>x-target[i])),x=norm(cross([0,1,0],z)),y=cross(z,x),m=ID();
  [x,y,z].forEach((axis,r)=>{for(let c=0;c<3;c++)m[c*4+r]=axis[c];m[12+r]=-axis.reduce((s,n,i)=>s+n*eye[i],0);});return m;
}
function perspective(aspect) {const f=1/Math.tan(0.68/2),near=.1,far=60;return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]);}
function vertex(p,n=[0,1,0],alpha=1){return [...p,...n,alpha];}
function triangle(data,a,b,c){data.push(...a,...b,...c);}
function revolve(profile,axis='y',segments=24) {
  const data=[];
  const point=(axial,r,a)=> axis==='x'?[axial,r*Math.cos(a),r*Math.sin(a)]:axis==='z'?[r*Math.cos(a),r*Math.sin(a),axial]:[r*Math.cos(a),axial,r*Math.sin(a)];
  for(let j=0;j<profile.length-1;j++)for(let i=0;i<segments;i++){
    const [p,r]=profile[j],[q,s]=profile[j+1],a=i*2*Math.PI/segments,b=(i+1)*2*Math.PI/segments;
    const slope=(r-s)/(q-p||.00001),normal=t=>axis==='x'?[slope,Math.cos(t),Math.sin(t)]:axis==='z'?[Math.cos(t),Math.sin(t),slope]:[Math.cos(t),slope,Math.sin(t)];
    const A=vertex(point(p,r,a),normal(a)),B=vertex(point(q,s,a),normal(a)),C=vertex(point(q,s,b),normal(b)),D=vertex(point(p,r,b),normal(b));triangle(data,A,B,C);triangle(data,A,C,D);
  }return data;
}
function disk(radius,axis='y',position=0,soft=false) {
  const d=[],normal=axis==='x'?[1,0,0]:axis==='z'?[0,0,1]:[0,1,0];
  const point=(a,r)=>axis==='x'?[position,r*Math.cos(a),r*Math.sin(a)]:axis==='z'?[r*Math.cos(a),r*Math.sin(a),position]:[r*Math.cos(a),position,r*Math.sin(a)];
  for(let i=0;i<32;i++)triangle(d,vertex(point(0,0),normal),vertex(point(i*Math.PI/16,radius),normal,soft?0:1),vertex(point((i+1)*Math.PI/16,radius),normal,soft?0:1));return d;
}
function box(w,h,d) {
 const data=[],corners=[[-w/2,0,-d/2],[w/2,0,-d/2],[w/2,h,-d/2],[-w/2,h,-d/2],[-w/2,0,d/2],[w/2,0,d/2],[w/2,h,d/2],[-w/2,h,d/2]];
 for(const [a,b,c,e,n]of[[0,1,2,3,[0,0,-1]],[4,7,6,5,[0,0,1]],[0,4,5,1,[0,-1,0]],[3,2,6,7,[0,1,0]],[0,3,7,4,[-1,0,0]],[1,5,6,2,[1,0,0]]]){triangle(data,vertex(corners[a],n),vertex(corners[b],n),vertex(corners[c],n));triangle(data,vertex(corners[a],n),vertex(corners[c],n),vertex(corners[e],n));}return data;
}
function offset(data,x=0,y=0,z=0){return data.map((v,i)=>v+(i%7===0?x:i%7===1?y:i%7===2?z:0));}
export function createSceneGeometry() {
 const meshes=[],metal=[.58,.31,.07,1],rim=[.28,.13,.035,1],wood=[.23,.065,.025,1],skin=[.65,.53,.35,1];
 const add=(role,name,data,color,spec=.15,unlit=0)=>meshes.push({role,name,data:new Float32Array(data),color,spec,unlit});
 const floor=box(11,.035,4);
 // Reuse the floor buffer's last three vertices for a static, above-instrument pointer.
 triangle(floor,vertex([-.28,3.38,.3],[0,0,1]),vertex([0,3.02,.3],[0,0,1]),vertex([.28,3.38,.3],[0,0,1]));
 add(-1,'floor',floor,[.032,.047,.07,1],.06);
 for(let r=0;r<4;r++)add(r,'contact-shadow',disk(.95,'y',.045,true),[0,0,0,.62],0,1);
 // A small metal plate on a slim stand, with a raised center boss.
 add(0,'small-plate',offset(revolve([[0,.43],[.055,.43],[.1,.32],[.17,.08]],'z'),0,1.05,.05),metal,.65);
 add(0,'plate-back',offset(disk(.43,'z',0),0,1.05,.05),rim,.25);
 add(0,'plate-stand',offset(box(.065,.75,.065),0,.06,0),rim);add(0,'plate-foot',offset(box(.65,.065,.45),0,.04,0),wood);
 // Horizontal hourglass shell and separate skins, hoops and eight tension rods.
 add(1,'hourglass',offset(revolve([[-.78,.45],[-.6,.37],[0,.22],[.6,.37],[.78,.45]],'x'),0,.77,0),wood,.22);
 for(const side of[-1,1]){add(1,'janggu-skin',offset(disk(.45,'x',side*.79),0,.77,0),skin,.12);add(1,'janggu-hoop',offset(revolve([[side*.74,.47],[side*.82,.47]],'x'),0,.77,0),metal,.45);}
 for(let i=0;i<8;i++){const a=i*Math.PI/4;add(1,'tension-rod',offset(box(1.48,.025,.025),0,.77+.43*Math.cos(a),.43*Math.sin(a)),[.5,.39,.20,1]);}
 add(1,'janggu-rest',offset(box(1.3,.18,.65),0,.04,0),rim);
 // Upright barrel with a convex wooden body and a visible upper membrane.
 add(2,'barrel',offset(revolve([[0,.51],[.12,.61],[.6,.66],[1.05,.6],[1.18,.51]]),0,.09,0),[.31,.075,.035,1],.20);
 add(2,'buk-skin',disk(.515,'y',1.28),skin,.15);
 for(const y of[.15,1.20])add(2,'buk-band',revolve([[y,.59],[y+.055,.59]]),rim,.35);
 // Large bronze gong suspended in a wooden frame, not another floating plate.
 add(3,'hanging-gong',offset(revolve([[0,.82],[.055,.82],[.11,.65],[.14,.20],[.22,.08]],'z'),0,1.36,.04),metal,.72);
 add(3,'gong-back',offset(disk(.82,'z',0),0,1.36,.04),rim,.30);
 for(const x of[-.98,.98])add(3,'gong-post',offset(box(.12,2.55,.15),x,.05,0),wood);
 add(3,'gong-crossbar',offset(box(2.1,.13,.17),0,2.60,0),wood);
 for(const x of[-.27,.27])add(3,'gong-cord',offset(box(.026,.52,.026),x,2.13,.02),[.31,.25,.17,1]);
 return meshes;
}
export class SamulStage3d {
 constructor(slot,onError=()=>{},env={}) {
  this.slot=slot;this.onError=onError;this.win=env.window||window;this.doc=env.document||document;this.now=env.now||(()=>performance.now());
  this.raf=env.raf||(fn=>requestAnimationFrame(fn));this.caf=env.caf||(id=>cancelAnimationFrame(id));
  this.metrics={draws:0,frames:0,pending:0,buffers:0,programs:0,shaders:0,contexts:0,listeners:0,vertices:0,disposed:false};this.meshes=[];this.frame=null;this.pulseState=null;
  this.canvas=this.doc.createElement('canvas');this.canvas.setAttribute('role','img');this.canvas.setAttribute('aria-label','꽹과리, 장구, 북, 징 입체 무대');
  this.canvas.style.cssText='display:block;width:100%;height:clamp(160px,22vw,240px);border-radius:10px;pointer-events:none';
  this.caption=this.doc.createElement('p');this.caption.style.cssText='margin:4px 0 0;font-size:12px;color:var(--text-secondary)';
  slot.textContent='';slot.appendChild(this.canvas);slot.appendChild(this.caption);slot.hidden=false;
  try {
   const gl=this.gl=this.canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});if(!gl)throw Error('WebGL unavailable');this.metrics.contexts=1;
   const shader=(type,source)=>{const s=gl.createShader(type);this.metrics.shaders++;gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);this.metrics.shaders--;throw Error('Shader unavailable');}return s;};
   this.shaders=[];this.shaders.push(shader(gl.VERTEX_SHADER,VERTEX));this.shaders.push(shader(gl.FRAGMENT_SHADER,FRAGMENT));
   this.program=gl.createProgram();this.metrics.programs++;for(const s of this.shaders)gl.attachShader(this.program,s);gl.linkProgram(this.program);if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw Error('Link unavailable');
   for(const s of this.shaders){gl.deleteShader(s);this.metrics.shaders--;}this.shaders=[];
   this.locations=Object.fromEntries(['uVP','uModel','uColor','uEye','uSpec','uUnlit','uPulse'].map(n=>[n,gl.getUniformLocation(this.program,n)]));
   this.attributes=['aPosition','aNormal','aAlpha'].map(n=>gl.getAttribLocation(this.program,n));
   for(const mesh of createSceneGeometry()){const buffer=gl.createBuffer();this.metrics.buffers++;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh.data,gl.STATIC_DRAW);this.metrics.vertices+=mesh.data.length/7;this.meshes.push({...mesh,buffer,count:mesh.data.length/7});}
   gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(.018,.028,.046,1);
   this.motion=this.win.matchMedia('(prefers-reduced-motion: reduce)');this.reduced=this.motion.matches;this.onMotion=()=>{this.reduced=this.motion.matches;this.pulseState=null;this.invalidate();};this.motion.addEventListener?.('change',this.onMotion);
   this.onLost=e=>{e.preventDefault();if(!this.metrics.disposed)this.onError();};this.canvas.addEventListener('webglcontextlost',this.onLost);this.metrics.listeners=2;
   this.resize();
  } catch(error){this.dispose();throw error;}
 }
 resize(){if(this.metrics.disposed)return;const width=Math.max(1,this.slot.clientWidth||this.win.innerWidth-50),height=Math.min(240,Math.max(160,this.win.innerWidth*.22)),ratio=Math.min(1.5,960/width,this.win.devicePixelRatio||1);const w=Math.round(width*ratio),h=Math.round(height*ratio);if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;this.vp=multiply(perspective(w/h),viewMatrix([0,4.7,10.8],[0,.9,0]));this.invalidate();}}
 update(s){if(this.metrics.disposed)return;this.state=s;const key=[s?.role?.id,s?.currentRole?.id,s?.myTurn,s?.phase].join('|');if(key===this.key)return;this.key=key;const id=this.currentIndex=['waiting','between','automatic'].includes(s?.phase)?ROLES.indexOf(s?.currentRole?.id):-1;this.caption.textContent=id<0?'준비 · 무대 대기':`${NAMES[id]} · ${s?.myTurn?'내 차례':['idle','preparing'].includes(s?.phase)?'준비':s?.phase==='between'?'확인':'자동'}`;this.invalidate();}
 pulse(role,key){if(this.metrics.disposed||this.lastPulse===key)return;this.lastPulse=key;if(!this.reduced)this.pulseState={role,start:this.now()};this.invalidate();}
 invalidate(){if(this.metrics.disposed||this.frame!==null)return;this.metrics.pending=1;this.frame=this.raf(()=>{this.frame=null;this.metrics.pending=0;try{this.draw();}catch{this.onError();}});}
 draw(){if(this.metrics.disposed)return;const gl=this.gl;this.metrics.frames++;gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.program);gl.uniformMatrix4fv(this.locations.uVP,false,this.vp);gl.uniform3f(this.locations.uEye,0,4.7,10.8);
  const elapsed=this.pulseState?this.now()-this.pulseState.start:999,active=elapsed<180;const amount=active?Math.sin(Math.PI*Math.max(0,elapsed)/180):0;
  for(const mesh of this.meshes){const m=ID();if(mesh.role>=0){m[12]=X[mesh.role];if(mesh.name!=='contact-shadow'&&this.pulseState?.role===ROLES[mesh.role]&&active)m[13]=amount*.07;}
   const current=mesh.role>=0&&mesh.role===this.currentIndex;
   const color=mesh.name==='contact-shadow'&&current?[.6,.21,.025,.5]:mesh.color;
   gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);for(let i=0;i<3;i++){const a=this.attributes[i];gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,i===2?1:3,gl.FLOAT,false,28,i===0?0:i===1?12:24);}
   gl.uniformMatrix4fv(this.locations.uModel,false,m);gl.uniform4fv(this.locations.uColor,color);gl.uniform1f(this.locations.uSpec,mesh.spec);gl.uniform1f(this.locations.uUnlit,mesh.unlit);gl.uniform1f(this.locations.uPulse,this.pulseState?.role===ROLES[mesh.role]&&active?amount:0);
   gl.depthMask(mesh.name!=='contact-shadow');gl.drawArrays(gl.TRIANGLES,0,mesh.name==='floor'?mesh.count-3:mesh.count);this.metrics.draws++;
  }
  if(this.currentIndex>=0){
   const floor=this.meshes[0],m=ID();m[12]=X[this.currentIndex];gl.bindBuffer(gl.ARRAY_BUFFER,floor.buffer);
   for(let i=0;i<3;i++){const a=this.attributes[i];gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,i===2?1:3,gl.FLOAT,false,28,i===0?0:i===1?12:24);}
   gl.uniformMatrix4fv(this.locations.uModel,false,m);gl.uniform4fv(this.locations.uColor,[1,.98,.9,1]);gl.uniform1f(this.locations.uSpec,0);gl.uniform1f(this.locations.uUnlit,1);gl.uniform1f(this.locations.uPulse,0);gl.depthMask(true);gl.drawArrays(gl.TRIANGLES,floor.count-3,3);this.metrics.draws++;
  }
  gl.depthMask(true);if(active&&!this.reduced)this.invalidate();else this.pulseState=null;
 }
 dispose(){if(this.metrics.disposed)return;this.metrics.disposed=true;if(this.frame!==null)this.caf(this.frame);this.frame=null;this.metrics.pending=0;
  this.motion?.removeEventListener?.('change',this.onMotion);this.canvas?.removeEventListener?.('webglcontextlost',this.onLost);this.metrics.listeners=0;
  const gl=this.gl;if(gl){for(const mesh of this.meshes)gl.deleteBuffer(mesh.buffer);this.metrics.buffers=0;for(const s of this.shaders||[])gl.deleteShader(s);this.metrics.shaders=0;if(this.program)gl.deleteProgram(this.program);this.metrics.programs=0;gl.getExtension('WEBGL_lose_context')?.loseContext();this.metrics.contexts=0;}
  this.canvas?.remove();this.caption?.remove();
 }
}
export function createSamulStage(slot,onError){return new SamulStage3d(slot,onError);}
