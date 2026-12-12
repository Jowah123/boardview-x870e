import * as T from 'three'
import {RoomEnvironment} from './vendor/RoomEnvironment.js'
import {contactMap} from './occlusion.js'
import {build} from './model.js'
const $=s=>document.querySelector(s),id=s=>document.getElementById(s),canvas=id('model')
const V=T.Vector3,Q=T.Quaternion,vec=(...a)=>new V(...a),clamp=T.MathUtils.clamp
const icons=new Map()
function icon(name){return '<i data-icon="'+name+'"></i>'}
function decorate(root=document){
 root.querySelectorAll('button[data-icon]').forEach(b=>{
  b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon));delete b.dataset.icon
  if(b.title)b.setAttribute('aria-label',b.title)
 })
 root.querySelectorAll('i[data-icon]:empty').forEach(el=>{
  const key=el.dataset.icon
  if(!icons.has(key))icons.set(key,fetch('./icons/'+key+'.svg').then(r=>r.text()))
  icons.get(key).then(s=>el.innerHTML=s)
 })
}
decorate()
const json=key=>fetch('./data/'+key+'.json').then(r=>r.json())
try{await start()}catch(error){
 console.error(error);id('loading').hidden=false;id('loading').textContent='载入失败，请通过本地 HTTP 服务打开并启用 WebGL 2。'
}
async function start(){
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate=false
const scene=new T.Scene(),pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment()
scene.environment=pmrem.fromScene(room,.032).texture;scene.environmentIntensity=.46
pmrem.dispose();room.dispose()
const key=new T.DirectionalLight(0xfffaf4,1.39)
key.position.set(-120,200,430);key.castShadow=true
Object.assign(key.shadow.camera,{left:-255,right:255,top:255,bottom:-255,near:60,far:900})
key.shadow.camera.updateProjectionMatrix()
key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.00013;key.shadow.normalBias=.21
const fill=new T.DirectionalLight(0xf3f6ff,1.62);fill.position.set(120,-60,-140)
scene.add(key,fill,new T.HemisphereLight(0xffffff,0xe9ecf2,.48))
const [coords,info]=await Promise.all([json('coordinates'),json('components')])
const {board,objects}=await build(coords,info)
scene.add(board)
const updateAO=contactMap(objects)
 const exclusions={
 AM5:['ILM'],M2A_CPU:['GUARD_A'],M2B_CPU:['GUARD_B','AUDIO_COVER'],M2C_SB:['GUARD_B'],M2D_SB:['GUARD_B'],
 M_BIOS:['GUARD_B'],PHASE0:['VRM_L'],PHASE1:['VRM_T'],PCH0:['PCH_COVER'],PCH1:['PCH_COVER'],BAT:['PCH_COVER'],HUB:['PCH_COVER'],ITE:['GUARD_B'],LAN1:['VRM_L'],LAN2:['AUDIO_COVER'],ASMEDIA:['VRM_L'],CODEC:['AUDIO_COVER'],CAP24:['PCH_COVER'],CAP25:['PCH_COVER']
 }
 let reveal=[]
 function restore(){
  if(reveal.length){reveal=[];renderer.shadowMap.needsUpdate=true}
 }
const ray=new T.Raycaster(),persp=new T.PerspectiveCamera(26,1,.4,3500),ortho=new T.OrthographicCamera(-1,1,1,-1,.4,3500)
let camera=persp,width,height,ratio,dirty=true,animation=null,selected=null,hover=null
let amount=0,goal=0,preset='自由视角',target=vec(),distance=880,q=new Q(),pending=null
const tan=Math.tan(13*Math.PI/180),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
function look(x,y,z,roll=0){
 return new Q().setFromRotationMatrix(new T.Matrix4().lookAt(vec(x,y,z),vec(),Math.abs(x)+Math.abs(z)<.001?vec(0,0,y>0?-1:1):vec(0,1,0))).multiply(new Q().setFromAxisAngle(vec(0,0,1),roll))
}
const views={'自由视角':look(-.64,-.78,1,-.746),'俯视图':look(0,0,1),'正面':look(0,-1,.36),'背面':look(0,0,-1),'I/O 侧面':look(-1,0,0,-Math.PI/2),'右侧面':look(1,0,0,Math.PI/2),'45° 视角':look(-Math.SQRT1_2,-Math.SQRT1_2,1,-.73)}
function resized(){
 width=canvas.clientWidth;height=canvas.clientHeight;ratio=width/height
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(width,height,false)
 dirty=true
}
function updateCamera(){
 camera.position.copy(vec(0,0,camera===ortho?1050:distance).applyQuaternion(q).add(target))
 camera.quaternion.copy(q)
 let t=distance*tan
 if(camera===ortho)Object.assign(camera,{left:-t*ratio,right:t*ratio,top:t,bottom:-t})
 else camera.aspect=ratio
 camera.near=camera===ortho?1:Math.max(2,distance*.24)
 camera.updateProjectionMatrix();camera.updateMatrixWorld()
 document.body.classList.toggle('closeup',distance<460)
}
const bounds=new Map()
board.updateMatrixWorld(true)
for(const o of objects){
 const b=new T.Box3().setFromObject(o)
 const corners=[]
 for(let k=0;k<8;k++)corners.push(vec(k&1?b.max.x:b.min.x,k&2?b.max.y:b.min.y,k&4?b.max.z:b.min.z).sub(o.position))
 bounds.set(o,corners)
}
function explodeVector(o){
 const {type,id,origin,io}=o.userData
 if(io)return vec(type==='shield'?-111:-56,0,0)
 if(type==='back'||type==='retention')return vec(0,0,type==='back'?-115:-55)
 if(type==='pcb')return vec()
 const z=({wood:183,vrm:147,top:145,guard:130,chipCover:130,audioWood:130,frame:112,socket:56,dimm:75,pcie:70,bracket:84,phase:58})[type]||38
 return vec(origin.x*.11,origin.y*.09,z)
}
function liftVector(o){
 return o.userData.io?vec(-76,0,0):vec(0,0,['back','retention','pcb'].includes(o.userData.type)?-70:82)
}
function position(o,a=goal,l=Number(o.userData.removed)){
 return o.userData.origin.clone().addScaledVector(explodeVector(o),a).addScaledVector(liftVector(o),l)
}
function frame(rot,only=null){
 if(!only&&ratio<.91&&rot===views['自由视角'])rot=look(-.52,-.58,1,.32)
 const inv=rot.clone().invert(),b=new T.Box3(),points=[]
 for(const o of only?[only]:objects){
  if(!o.visible)continue
  const pos=position(o)
  for(const v of bounds.get(o)){
   const p=v.clone().add(pos).applyQuaternion(inv)
   b.expandByPoint(p);points.push(p)
  }
 }
 const center=b.getCenter(vec()),mobile=width<690,small=height<550
 let d=70
 const fh=only?.67:mobile||small?.68:Math.min(.8,1-(goal>0?218:162)/height),fw=only?.74:mobile?.79:Math.min(.865,1-180/width)
 for(const p of points){
  p.sub(center)
  d=Math.max(d,Math.max(Math.abs(p.x)/ratio/fw,Math.abs(p.y)/fh)/tan+(camera===ortho?0:p.z))
 }
 if(!only){
  const safe=(goal>0?172:116)/height
  const label=width>1100&&!document.body.classList.contains('open')&&height>580&&Math.abs(rot.dot(views['I/O 侧面']))<.999&&Math.abs(rot.dot(views['右侧面']))<.999
  const reserve=label?Math.min(.26,(id('product').offsetWidth+width*.028+32)/width):0
  const freeWidth=label?1-reserve-.091:fw
  const bias=mobile&&!small?.035:Math.min(.18,.06-safe)
  const py=mobile&&!small?.72:Math.min(.8,1-safe-.08)
  for(let n=0;n<5;n++){
   let lo=Infinity,hi=-Infinity,left=Infinity,right=-Infinity
   for(const p of points){
    const z=tan*(d-(camera===ortho?0:p.z)),u=p.x/z,v=p.y/z
    lo=Math.min(lo,v);hi=Math.max(hi,v);left=Math.min(left,u);right=Math.max(right,u)
   }
   const off=vec((left+right)/2-(label?ratio*Math.max(0,Math.min(reserve-.091,reserve*2-1+(right-left)/(2*ratio))):0),(lo+hi)/2+bias,0).multiplyScalar(tan*d)
   center.add(off)
   for(const p of points)p.sub(off)
   d*=Math.max(.82,1+.8*(Math.max((hi-lo)/(2*py),(right-left)/(2*ratio*freeWidth))-1))
  }
 }
 return {q:rot.clone(),target:center.applyQuaternion(rot),distance:d}
}
function move(to,instant=false){
 const start={q:q.clone(),target:target.clone(),distance},t0=performance.now()
 animation=t=>{
  let l=instant||reduced?1:clamp((t-t0)/570,0,1)
  l=l*l*(3-2*l)
  q.slerpQuaternions(start.q,to.q,l);target.lerpVectors(start.target,to.target,l);distance=T.MathUtils.lerp(start.distance,to.distance,l)
  dirty=true
  if(l===1)animation=null
 }
 animation(t0)
}
function setName(name){preset=name;$('#view b').textContent=name}
function setView(name,instant=false){
 setName(name);move(frame(views[name]),instant);id('views').hidden=true
}
function fit(instant=false){move(frame(q),instant)}
function focus(o){
 if(!o)return
 reveal=exclusions[o.name]||[]
 setHidden(o,false)
 const t=o.userData.type
 const rot=o.userData.io?views['I/O 侧面']:['back','retention'].includes(t)?views['背面']:look(-.19,-.28,1,.09)
 setName('自由视角')
 move(frame(rot,o))
}
function highlight(){
 for(const o of objects){
  const d=o.userData
  o.visible=!d.hidden&&!reveal.includes(o.name)
  for(const mesh of o.children){
   const m=mesh.material
   m.emissive.set(o===hover?0x483424:o===selected?0x392619:0)
   if(m.transparent!==d.ghost){
    m.opacity=d.ghost?.24:1;m.transparent=d.ghost;m.depthWrite=!d.ghost;m.needsUpdate=true
   }
   mesh.castShadow=!d.ghost
  }
 }
 dirty=true
}
function setHidden(o,value){
 o.userData.hidden=value;highlight();renderer.shadowMap.needsUpdate=true
}
function hoverOn(o,e){
 if(hover!==o){hover=o;highlight()}
 id('tip').hidden=!o
 canvas.style.cursor=o?'pointer':'grab'
 if(o&&e){
  id('tip').textContent=o.userData.name
  id('tip').style.left=Math.min(width-id('tip').offsetWidth-7,e.clientX+17)+'px'
  id('tip').style.top=Math.max(5,e.clientY-39)+'px'
 }
}
function hit(e){
 const r=canvas.getBoundingClientRect()
 ray.setFromCamera({x:(e.clientX-r.left)*2/r.width-1,y:1-(e.clientY-r.top)*2/r.height},camera)
 const hits=ray.intersectObjects(objects.filter(o=>o.visible),true)
 return (hits.find(h=>!h.object.parent.userData.ghost)||hits[0])?.object.parent
}
let axisPoints=[]
function drawAxis(){
 const c=id('axis').getContext('2d')
 c.setTransform(2,0,0,2,108,108);c.clearRect(-54,-54,108,108)
 const inv=q.clone().invert()
 axisPoints=[['X',vec(1,0,0),'#c65e59'],['Y',vec(0,1,0),'#46946d'],['Z',vec(0,0,1),'#4e80c8']].flatMap(([label,v,color])=>[-1,1].map(s=>{
  const a=v.clone().applyQuaternion(inv).multiplyScalar(s*36)
  return {label,x:a.x,y:-a.y,z:a.z,color,s}
 })).sort((a,b)=>a.z-b.z)
 for(const {x,y,color,s} of axisPoints){
  c.beginPath();c.moveTo(0,0);c.lineTo(x,y);c.lineWidth=1.65;c.strokeStyle=color+(s===-1?'68':'cb');c.stroke()
 }
 for(const {label,x,y,color,s} of axisPoints){
  c.beginPath();c.arc(x,y,s===1?9:4,0,Math.PI*2);c.fillStyle=s===1?color:color+'82';c.fill()
  if(s===1){c.fillStyle='white';c.textAlign='center';c.font='600 10px Arial';c.fillText(label,x,y+3.5)}
 }
}
id('axis').onclick=e=>{
 const el=e.currentTarget,k=108/el.clientWidth
 const a=axisPoints.slice().reverse().find(p=>Math.hypot(p.x-e.offsetX*k+54,p.y-e.offsetY*k+54)<14)
 if(a){
  const dir=vec();dir[a.label.toLowerCase()]=a.s
  setName('自由视角');move(frame(look(...dir.toArray())))
 }else setView('自由视角')
}
function zoom(factor){
 move({target:target.clone(),q:q.clone(),distance:clamp(distance*factor,38,2500)})
}
function rotate(x,y){
 q.premultiply(new Q().setFromAxisAngle(vec(0,1,0).applyQuaternion(q),-x*.006))
 q.multiply(new Q().setFromAxisAngle(vec(1,0,0),-y*.006)).normalize()
 setName('自由视角');dirty=true
}
function pan(x,y){target.add(vec(-x,y,0).multiplyScalar(2*distance*tan/height).applyQuaternion(q));dirty=true}
const pointers=new Map()
let down,lastTap=null
function pinch(){
 const [a,b]=pointers.values()
 return [(a.x+b.x)/2,(a.y+b.y)/2,Math.hypot(a.x-b.x,a.y-b.y)||1]
}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
 animation=null;pending=null;hoverOn(null);id('views').hidden=id('guide').hidden=true
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 down={x:e.clientX,y:e.clientY,moved:pointers.size>1||e.button!==0,pan:e.button!==0||e.shiftKey}
 canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
 const a=pointers.get(e.pointerId)
 if(!a){if(e.pointerType==='mouse'&&e.clientX>70&&e.clientY>25)pending=e;else hoverOn(null);return}
 const before=pointers.size===2?pinch():null
 const dx=e.clientX-a.x,dy=e.clientY-a.y
 a.x=e.clientX;a.y=e.clientY
 if(Math.hypot(a.x-down.x,a.y-down.y)>4)down.moved=true
 if(before){
  const b=pinch();pan(b[0]-before[0],b[1]-before[1]);distance=clamp(distance*before[2]/b[2],38,2500)
 }else if(down.moved){if(down.pan)pan(dx,dy);else rotate(dx,dy)}
}
canvas.onpointerup=e=>{
 if(!pointers.delete(e.pointerId)||!down||down.moved)return
 const now=performance.now()
 if(lastTap&&now-lastTap.time<480&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<8&&selected){
  focus(selected);showDetail(selected);lastTap=null;return
 }
 const o=hit(e)
 if(o){
  lastTap={x:e.clientX,y:e.clientY,time:now}
  showDetail(o)
 }else closePanel()
}
canvas.onpointercancel=e=>pointers.delete(e.pointerId)
canvas.onpointerleave=()=>{pending=null;hoverOn(null)}
canvas.onwheel=e=>{
 e.preventDefault();animation=null;hoverOn(null)
 distance=clamp(distance*Math.exp(clamp(e.deltaY,-200,200)*.00135),38,2500);dirty=true
}



function panelOpen(value){
 document.body.classList.toggle('open',value)
 id('panel').hidden=!value;id('guide').hidden=true;id('library').classList.toggle('active',value)
 if(value)id('views').hidden=true
}
function closePanel(){
 restore();selected=null;highlight();panelOpen(false)
}
function showList(){
 panelOpen(true)
 restore();selected=null;hover=null;highlight();id('detail').hidden=id('back').hidden=true;id('listing').hidden=false
 id('heading').textContent='组件列表'
 const groups=id('groups'),query=id('search').value.trim().toLowerCase()
 const opened=[...groups.querySelectorAll('details[open]')].map(el=>el.dataset.cat)
 groups.innerHTML=''
 for(const cat of new Set(objects.map(o=>o.userData.category))){
  const list=objects.filter(o=>o.userData.category===cat&&(o.userData.name+' '+o.name).toLowerCase().includes(query))
  if(!list.length)continue
  const el=document.createElement('details')
  el.dataset.cat=cat;el.open=!!query||opened.includes(cat)
  el.innerHTML='<summary>'+cat+'<span>'+list.length+'</span></summary>'
  for(const o of list){
   const row=document.createElement('div'),d=o.userData
   row.className='item'
   row.innerHTML='<button class="'+(d.hidden?'muted':'')+'">'+d.name+'</button><button title="'+(d.hidden?'显示':'隐藏')+'">'+icon(d.hidden?'eye-off':'eye')+'</button>'
   row.firstChild.onclick=()=>showDetail(o)
   row.lastChild.onclick=()=>{setHidden(o,!d.hidden);showList()}
   row.onmouseenter=()=>{hover=o;highlight()}
   row.onmouseleave=()=>{hover=null;highlight()}
   el.append(row)
  }
  groups.append(el)
 }
 if(!groups.children.length)groups.textContent='未找到匹配的组件'
 decorate(groups)
}
function showDetail(o){
 if(selected!==o)restore()
 panelOpen(true);selected=o;hoverOn(null);highlight()
 id('detail').hidden=id('back').hidden=false;id('listing').hidden=true;id('panel').scrollTop=0
 const d=o.userData
 id('heading').textContent=d.category
 const fmt=(a,sep)=>a.map(v=>+v.toFixed(1)).join(sep)
 id('detail').innerHTML='<small>'+o.name+'</small><h2>'+d.name+'</h2><p>'+d.description+'</p><dl><dt>定位点 XYZ</dt><dd>'+fmt(d.pos,' / ')+' mm</dd><dt>估计外形</dt><dd>'+fmt(d.size,' × ')+' mm</dd><dt>定位依据</dt><dd>'+d.source+'</dd></dl><small>'+d.accuracy+'</small><div class="actions"></div>'
 function action(label,key,fn,active=false){
  const b=document.createElement('button')
  b.innerHTML=icon(key)+label;b.classList.toggle('active',active)
  b.onclick=()=>{fn();showDetail(o)}
  $('.actions').append(b)
 }
 action('聚焦','zoom-in',()=>focus(o))
 action(d.hidden?'显示':'隐藏',d.hidden?'eye-off':'eye',()=>setHidden(o,!d.hidden),d.hidden)
 action(d.ghost?'恢复实体':'透明','contrast',()=>{d.ghost=!d.ghost;setHidden(o,false)},d.ghost)
 action(d.removed?'安装':'拆卸',d.removed?'arrow-down':'arrow-up',()=>{setHidden(o,false);d.removed=!d.removed;move(frame(q))},d.removed)
 if(reveal.length){
  const clear=document.createElement('button')
  clear.textContent='恢复临时隐藏的遮挡件 ('+reveal.length+')'
  clear.className='restore'
  clear.onclick=()=>{restore();showDetail(o)}
  id('detail').append(clear)
 }
 decorate(id('detail'))
}
id('search').oninput=showList
id('library').onclick=()=>id('panel').hidden||selected?showList():closePanel()
id('close').onclick=closePanel;id('back').onclick=showList
id('help').onclick=()=>{const open=id('guide').hidden;closePanel();id('guide').hidden=!open}
id('dismiss').onclick=()=>id('guide').hidden=true
id('fullscreen').onclick=async()=>{
 if(document.fullscreenElement)await document.exitFullscreen()
 else await document.documentElement.requestFullscreen()
}
document.onfullscreenchange=()=>{
 const b=id('fullscreen')
 b.title=document.fullscreenElement?'退出全屏':'全屏展示'
 b.setAttribute('aria-label',b.title);b.innerHTML=icon(document.fullscreenElement?'arrows-minimize':'arrows-maximize');decorate(b)
}
id('plus').onclick=()=>zoom(.78)
id('minus').onclick=()=>zoom(1.28)
id('fit').onclick=()=>fit()
for(const name in views){
 const b=document.createElement('button')
 b.textContent=name;b.onclick=()=>setView(name);id('views').append(b)
}
id('view').onclick=()=>{
 id('views').hidden=!id('views').hidden
 for(const b of id('views').children)b.classList.toggle('active',b.textContent===preset)
}
function projection(isOrtho){
 camera=isOrtho?ortho:persp
 $('#proj b').textContent=isOrtho?'正交':'透视'
 $('#proj i').remove();id('proj').dataset.icon=isOrtho?'square':'perspective'
 decorate(id('toolbar'));dirty=true
}
id('proj').onclick=()=>projection(camera===persp)
function explode(n){
 goal=n;id('explode').classList.toggle('active',n>0)
 if(n>0&&Math.abs(vec(0,0,1).applyQuaternion(q).z)>.74){
  setName('自由视角');move(frame(look(-1,-.72,.7,.37)))
 }else fit()
}
id('explode').onclick=()=>{
 id('views').hidden=true
 const open=id('explodePanel').hidden
 if(reveal.length){restore();showDetail(selected)}
 id('explodePanel').hidden=!open
 if(open&&+id('spacing').value===0){id('spacing').value=70;$('output').textContent='70%'}
 explode(open?id('spacing').value/100:0)
}
id('spacing').oninput=e=>{$('output').textContent=e.target.value+'%';explode(e.target.value/100)}
function reset(){
 for(const o of objects)Object.assign(o.userData,{hidden:false,removed:false,ghost:false})
 hoverOn(null);closePanel();goal=0;id('explodePanel').hidden=true;id('explode').classList.remove('active')
 id('search').value='';projection(false);resized();setView('自由视角');renderer.shadowMap.needsUpdate=true
}
id('reset').onclick=reset
window.onkeydown=e=>{
 if(e.target.tagName==='INPUT')return
 if(e.key==='Escape'){closePanel();id('guide').hidden=id('views').hidden=true}
 if(e.key.toLowerCase()==='r'&&!e.ctrlKey&&!e.metaKey)reset()
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#views,#view'))id('views').hidden=true})
let last=performance.now()
function tick(t){
 const dt=Math.min(.085,Math.max(.001,(t-last)/1000));last=t
 const step=(a,b)=>Math.abs(a-b)<.001||reduced?b:T.MathUtils.lerp(a,b,1-Math.exp(-dt*8))
 if(animation)animation(t)
 const moving=goal!==amount
 amount=step(amount,goal)
 let change=moving
 for(const o of objects){
  const d=o.userData
  if(!moving&&d.lift===+d.removed)continue
  d.lift=step(d.lift,+d.removed);o.position.copy(position(o,amount,d.lift));change=true
 }
 if(change){dirty=true;renderer.shadowMap.needsUpdate=true}
 if(pending&&!moving&&!animation){const e=pending;pending=null;hoverOn(hit(e),e)}
 if(dirty){
  updateAO(amount);updateCamera();renderer.render(scene,camera);drawAxis();dirty=false
  canvas.dataset.rendered='true'
 }
 requestAnimationFrame(tick)
}
resized();setView('自由视角',true);renderer.shadowMap.needsUpdate=true
id('loading').hidden=true
new ResizeObserver(()=>{
 const old=width,prevH=height;resized()
 if((width!==old||prevH!==height)&&!animation&&distance>460){
  if(!selected&&preset==='自由视角'&&goal===0&&(old/prevH<.91)!==(ratio<.91))setView(preset,true)
  else fit(true)
 }
}).observe(canvas)
requestAnimationFrame(tick)
}
