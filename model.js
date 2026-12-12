import * as T from 'three'
import {RoundedBoxGeometry} from './vendor/RoundedBoxGeometry.js'
import {mergeGeometries} from './vendor/BufferGeometryUtils.js'

const V=T.Vector3, PI=Math.PI, loader=new T.TextureLoader()
const materials={}, mats=new Map()
function mat(id,color,roughness=.59,metalness=.06){
 const m=new T.MeshStandardMaterial({color,roughness,metalness})
 m.name=id; materials[id]=m
 return id
}
const black=mat('black',0x141417),ink=mat('ink',0x08080b,.87),plastic=mat('polymer',0x242427,.64),edge=mat('edge',0x38383b,.5,.27),
 steel=mat('steel',0xc9c8c4,.31,.73),foil=mat('foil',0xf6f4ef,.27,.61),tin=mat('tin',0x888889,.39,.74),gold=mat('gold',0xdca25e,.33,.64),brown=mat('brown',0x68442a,.52,.41),graph=mat('graphite',0x262629,.48,.54),al=mat('al',0x3e3e42,.36,.64),
 red=mat('red',0x870b0d),blue=mat('blue',0x236dc5),bronze=mat('bronze',0xac9982,.45,.53),ceramic=mat('ceramic',0x4c4843)
async function loadMaps(){
 await Promise.all(Object.entries({pcb:[.67,.04,.65],rear:[.68,.04,.5],upper:[.58,.03,.4],lower:[.58,.03,.45],aero:[.39,.32,.18],top:[.54,.23],ridge:[.4,.3],crest:[.43,.3],flat:[.55,.28],tag:[.45,.22],pch:[.5,.22],bottom:[.5,.25],frame:[.44,.33],debug:[.46,0],cell:[.37,.35],slot:[.54,.15],silver:[.36,.38],rearArmor:[.59,.17],rearCPU:[.43,.34],io:[.63,.07,0]}).map(async ([key,[r,m,k=.22]])=>{
  const material=materials[mat(key,0xffffff,r,m)]
  async function get(suffix){
   const tex=await loader.loadAsync('./textures/'+key+suffix+'.png')
   tex.anisotropy=8
   return tex
  }
  material.map=await get('')
  material.map.colorSpace=T.SRGBColorSpace
  if(k){material.normalMap=await get('-n');material.normalScale.setScalar(k)}
 }))
}
// Coordinates within a part: right, down, out of the board. Convert to right-handed space before batching.
let group,turn=0
function put(g,m,x=0,y=0,z=0,rot=0){
 if(g.index)g=g.toNonIndexed()
 if(rot)g.rotateZ(rot)
 g.translate(x,-y,z)
 if(turn)g.rotateZ(turn)
 if(!mats.has(m))mats.set(m,[])
 mats.get(m).push(g)
}
function box(m,x,y,z,w,d,h,r=0,angle=0){
 put(r?new RoundedBoxGeometry(w,d,h,1,Math.min(r,w*.48,d*.48,h*.48)):new T.BoxGeometry(w,d,h),m,x,y,z+h/2,angle)
}
function cyl(m,x,y,z,r,h,n=28,rt=r){
 put(new T.CylinderGeometry(rt,r,h,n).rotateX(PI/2),m,x,y,z+h/2)
}
function ring(m,x,y,z,r,t){
 put(new T.TorusGeometry(r,t,6,36),m,x,y,z)
}
function wire(m,points,r){
 const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>new V(x,-y,z)))
 put(new T.TubeGeometry(path,points.length*5,r,10,false),m)
}
function rr(w,d,r=.25,x=0,y=0){
 let p=new T.Shape(),l=x-w/2,t=-y-d/2,a=x+w/2,b=-y+d/2
 r=Math.min(r,w*.5,d*.5)
 p.moveTo(l+r,t);p.lineTo(a-r,t);p.quadraticCurveTo(a,t,a,t+r);p.lineTo(a,b-r);p.quadraticCurveTo(a,b,a-r,b);p.lineTo(l+r,b);p.quadraticCurveTo(l,b,l,b-r);p.lineTo(l,t+r);p.quadraticCurveTo(l,t,l+r,t)
 return p
}
function poly(points){return new T.Shape(points.map(([x,y])=>new T.Vector2(x,-y)))}
function circle(x,y,r){const p=new T.Shape();p.absarc(x,-y,r,0,PI*2);return p}
function ex(m,s,z,h,b=0){
 const g=new T.ExtrudeGeometry(s,{steps:1,depth:h-2*b,bevelEnabled:!!b,bevelSegments:2,bevelThickness:b,bevelSize:b,curveSegments:8})
 put(g,m,0,0,z+b)
}
function skin(m,s,z,w,d,x=0,y=0,flip=false){
 const g=new T.ShapeGeometry(s,14),{position:p,uv}=g.attributes
 for(let i=0;i<p.count;i++)uv.setXY(i,.5+(p.getX(i)-x)/w,.5+(p.getY(i)+y)/d)
 if(flip){g.scale(-1,1,1);g.rotateY(PI);const a=g.index.array;for(let i=0;i<a.length;i+=3)[a[i+1],a[i+2]]=[a[i+2],a[i+1]]}
 put(g,m,0,0,z)
}
function panel(m,x,y,z,w,d,r=.2){skin(m,rr(w,d,r,x,y),z+.014,w,d,x,y)}
function screw(x,y,z,r=2.6,m=steel){
 cyl(tin,x,y,z,r,.36,24,r*.94);cyl(m,x,y,z+.36,r*.94,.59,28,r*.83)
 ring(foil,x,y,z+.85,r*.78,.085)
 for(let i=0;i<2;i++)box(black,x,y,z+.95,r*1.24,r*.22,.06,0,i*PI/2+.18)
}
function makePCB(p){
 const s=rr(244,305,5.7)
 for(const [u,v] of p.holes){
  const x=u-122,y=v-152.5
  s.holes.push(circle(x,y,p.holeDiameter/2))
  for(const z of [-.09,1.61]){
   const a=circle(x,y,4.48);a.holes.push(circle(x,y,2.01));ex(graph,a,z,.08)
   ring(steel,x,y,z+.055,4.46,.105);ring(tin,x,y,z+.055,2.02,.1)
   for(let j=0;j<8;j++){
    let ang=j*PI/4
    cyl(steel,x+Math.cos(ang)*3.23,y+Math.sin(ang)*3.23,z,.82,.14,10,.6)
   }
  }
 }
 ex(black,s,0,1.6)
 skin('pcb',s,1.612,244,305)
 // Visible small packages along the DIMM power rail and service headers (image 02).
 for(const [u,v,w,d] of [[1561,181,42,41],[1605,358,56,36],[1693,293,51,38],[1690,339,29,37],[1419,187,41,26],[1366,144,29,27],[1428,144,29,27],[1609,982,22,50],[928,1776,26,25],[494,1770,42,17],[1645,813,20,22],[1669,813,19,22],[1645,838,20,21],[1669,838,19,21]]){
  const x=(u-265)/6.119-122,y=(v-75)/6.118-152.5
  box(black,x,y,1.61,w/6.12,d/6.12,.86,.12)
  for(let j of [-1,1])for(let i=-1;i<=1;i++)box(tin,x+j*w/12.24,y+i*d/20,1.61,.48,.43,.33)
 }
 for(let j=0;j<2;j++)for(let i=0;i<9;i++)box(plastic,(1601+j*22-265)/6.119-122,(448+i*26-75)/6.118-152.5,1.61,3.25,3.85,1.4,.18)
 for(let i=0;i<2;i++)for(let j=0;j<2;j++){
  const x=(1707+i*19-265)/6.119-122,y=(167+j*20-75)/6.118-152.5
  box(bronze,x,y,1.61,1.08,2.12,.5,.13)
  box(steel,x,y,2.11,.81,1.44,.12)
 }
 skin('rear',s,-.012,-1493/5.972,1846/5.972,(1462-746.5)/5.972-122,(923-23)/5.972-152.5,true)
}
function makeBack(cpu){
 const k=5.972,ox=cpu?701:733,oy=cpu?585:933
 const X=x=>(x-ox)/k,Y=y=>(y-oy)/k
 const outline=arr=>poly(arr.map(([x,y])=>[X(x),Y(y)]))
 let s=cpu?outline([[520,276],[851,276],[891,310],[891,882],[882,893],[547,893],[510,859],[510,286]]):
 outline([[5,101],[55,101],[139,22],[431,22],[431,101],[492,101],[573,22],[1166,22],[1265,118],[1455,118],[1455,904],[1360,904],[1360,1099],[1460,1099],[1460,1685],[1358,1685],[1358,1843],[70,1843],[70,1686],[5,1686],[5,1044],[102,1044],[102,941],[5,941]])
 if(cpu){
  for(const [x,y,w,h] of [[620,505,161,159],[714,360,28,90],[650,432,28,37],[809,349,22,28],[806,432,36,60],[559,676,37,61],[660,718,28,91],[724,700,28,38],[570,791,23,29]])s.holes.push(rr(w/k,h/k,Math.min(3,w/k/4),X(x+w/2),Y(y+h/2)))
 }else{
  s.holes.push(outline([[336,211],[1018,211],[1018,933],[593,933],[540,1055],[336,1055]]),rr(17,17,1.4,X(483),Y(1738)))
 }
 ex(cpu?steel:graph,s,0,cpu?3:3.5,.14)
 skin(cpu?'rearCPU':'rearArmor',s,(cpu?3:3.5)+.02,(cpu?384:1458)/k,(cpu?620:1824)/k)
 if(!cpu){
  for(const [x,y] of [[119,103],[1088,126],[1292,476],[1096,854],[247,1220],[487,1550],[119,1698],[1328,1698]])screw(X(x),Y(y),3.53,2.85,al)
  for(const [x,t,b] of [[1189,50,1840],[1260,119,1840],[1320,120,1840],[1354,120,1684],[1384,120,904],[1413,120,904],[1440,120,904],[1384,1100,1684],[1413,1100,1684],[1440,1100,1684]])box(black,X(x),Y((t+b)/2),3.5,1.9,(b-t)/k,.48,.18)
 }
}
function socket(w,d){
 box(black,0,0,0,w,d,2.4,.65)
 const s=rr(w-1,d-1,2)
 s.holes.push(rr(37.5,37.5,2))
 ex(plastic,s,2.4,1.9,.13)
 box(ink,0,0,2.4,37.6,37.6,.25)
 const pin=new T.BoxGeometry(.29,.52,.85).rotateX(-.49).rotateZ(.42)
 for(let i=0;i<42;i++)for(let j=0;j<42;j++){
  if((i<3||i>38)&&(j===0||j===41)||i>3&&i<38&&j===20)continue
  const x=(i-20.5)*.865,y=(j-20.5)*.86+(j===19?.16:0)
  put(pin.clone(),j<21?bronze:tin,x,y,3.15)
  box(j<21?foil:steel,x-.08,y+.19,3.49,.29,.21,.1)
 }
}
function frame(w,d){
 const s=poly([[-26,-34],[-19,-34],[-17,-30],[-7,-30],[-6,-33],[6,-33],[7,-30],[17,-30],[19,-34],[26,-34],[27,-25],[27,34],[18,34],[16,31],[10,31],[8,34],[-8,34],[-10,31],[-16,31],[-18,34],[-27,34],[-27,-25]])
 s.holes.push(rr(39.6,39.6,4.1))
 ex(steel,s,0,1.74,.27);skin('frame',s,1.76,w,d)
 for(const a of [-1,1]){
  box(foil,19*a,0,.15,1.9,9,1.5,.35)
  box(tin,27.8*a,0,0,1.15,52,1.75,.41)
  box(steel,a*13.9,-35.5,0,4.65,4.6,2.8,.8)
  box(steel,a*12,35.2,0,6,3,2.4,.65)
  for(const b of [-1,1]){
   const x=a*21.5,y=b*30
   cyl(graph,x,y,1.74,3.37,.22);cyl(foil,x,y,1.96,2.94,.68,32,2.5)
   ring(tin,x,y,2.65,1.9,.14);cyl(tin,x,y,2.63,1.45,.055,6)
  }
 }
 wire(foil,[[-25,-35.2,.7],[-15,-35.2,.7],[0,-35.2,.7],[16,-35.2,.7],[25,-35.2,.7]],.65)
 wire(foil,[[-24,35,.7],[0,35.6,.7],[23,35.6,.7],[28,35.5,.7],[30,33,.7],[30,25,.7],[30,0,1],[30,-22,1],[30.6,-26,1],[37,-33,1.6],[36,-39,2.3]],.89)
 box(steel,29.6,-17.5,-1,3.2,3.2,3.65,.5)
}
function bracket(lower){
 turn=lower?PI:0
 const s=poly([[-27,-5],[-19,-3],[-5,-3],[-3,-3],[19,-3],[27,-5],[27,5],[-27,5]])
 ex(plastic,s,0,6,.27)
 for(const a of [-27,27]){cyl(plastic,a,0,0,5.32,6.4);cyl(ink,a,0,6.4,3.72,.3);screw(a,0,6.7,3.05)}
 box(edge,0,1,6,37,5,1,.33);box(plastic,0,-1.1,6,6,9,3,.4)
 box(edge,0,-4.4,8,6.2,3.8,2,.25)
}
function dimm(w,d){
 const len=d-15
 box(black,0,0,0,w,len,4,.24)
 for(let a of [-1,1]){
  box(plastic,a*2.45,0,3.95,1.87,len,9.5,.25)
  box(black,a*1.19,0,3.95,.63,len,9.15,.11)
  for(let i=0;i<144;i++){
   let y=(i-71.5)*.88+(i>73?1.5:-1.5)
   box(edge,a*1.82,y,12.81,1.14,.39,.78)
   box(tin,a*.87,y,5,.26,.32,6.5)
  }
  box(black,0,a*(len/2+2.6),0,w,5.4,12,.32)
  box(edge,0,a*(len/2+3.7),9,w-.38,7.1,5,.5)
  box(plastic,0,a*(len/2+.4),10,w*.62,3.8,5.6,.32)
  for(let j=0;j<4;j++)box(plastic,0,a*(len/2+4+j*.85),13.88,w-.42,.38,.4)
 }
 box(plastic,0,1.76,4,2.5,2.55,9.5)
}
function pci(j,w,d,h){
 const c=j===0?plastic:j===1?steel:black,x=j?-7.8:-5.1,L=j?89:96
 box(black,x,0,0,L,d,3,.23)
 if(j===1)for(let a of [-1,1]){
  box(tin,x,a*d/2,3.9,L-.8,.23,h-5.4,.08)
  for(let i=0;i<18;i++)box(graph,x-41+4.8*i,a*(d/2+.12),5.4,2.9,.14,1.85,.06)
 }
 for(let i of [-1,1]){
  box(c,x,i*(d/4+.65),3,L,d/2-1.3,h-3,.24)
  box(j===2?edge:foil,x,i*1.37,h-.32,86,.31,.36)
  for(let k=0;k<82;k++){
   let f=x-41.8+k*1.015+(k>=11?1.8:0)
   box(tin,f,i*.94,3,.35,.3,h-4.5)
   box(j===1?tin:edge,f,i*1.98,h-.3,.44,.76,.31)
  }
  box(c,x+i*(L/2-.8),0,3,1.6,3.5,h-3)
 }
 if(j<2){
  const s=rr(L-.45,d-.5,.45,x,0)
  s.holes.push(rr(87,3.25,.24,x,0))
  skin(j?'silver':'slot',s,h+.02,L,d,x,0)
 }
 box(c,x-30.4,0,3,1.3,2.9,h-3)
 box(black,w/2-7.5,0,0,13,6,8,.5)
 for(let a of [-1,1]){
  let t=w/2
  ex(edge,poly([[t-12,a*2],[t-4,a*.6],[t-4,0],[t,0],[t,a*6.4],[t-12,a*6]]),7,6,.12)
  box(plastic,t-2,3*a,13,2.2,6,.5,.22)
 }
}
function power(n){
 if(n===12)turn=PI/2
 const w=n*4.2+1.1
 box(black,0,0,0,w,9.7,3,.26)
 const s=rr(w,9.7,.46)
 for(let j=0;j<2;j++)for(let i=0;i<n;i++){
  let x=(i-(n-1)/2)*4.2,y=(j-.5)*4.2
  s.holes.push((i+j)%3?rr(3.55,3.55,.1,x,y):poly([[-1.76,-1.76],[1.76,-1.76],[1.76,1],[1,1.76],[-1,1.76],[-1.76,1]].map(([a,b])=>[a+x,b+y])))
  box(foil,x,y,3,.77,.77,7.1,.09)
 }
 ex(plastic,s,3,9.5,.065)
 box(black,0,-5.12,3,10.5,1.4,8,.28)
}

// Fluted end of each storage cover. A sampled cosine cross section gives continuous highlights.
function flute(x,w,d,z,m){
 const N=112,g=new T.PlaneGeometry(w,d,N,1),p=g.attributes.position
 for(let i=0;i<p.count;i++){
  const u=(i%(N+1))/N
  p.setZ(i,(.5+.5*Math.cos(u*PI*16))*.67*Math.min(1,(1-u)*4))
 }
 g.computeVertexNormals()
 put(g,m,x,0,z+.02)
}
function guard(w,d,h,large){
 const q=w*.302,x=(q-w)/2
 box(graph,0,0,0,w-.8,d-.5,h-1,.74)
 for(const a of [-1,1])box(black,a*(w/2-1.36),large&&a<0?-11:0,-5.3,2.15,d-(large&&a<0?28:5.5),5.5,.39)
 for(let j=0;j<(large?3:7);j++)box(al,0,0,.35+j*(h-2)/(large?3:7),w,d,.55,.18)
 box(graph,0,0,h-1,w,d,1,.4)
 flute(x,q,d-.52,h,large?'crest':'ridge')
 panel('flat',q*.5,0,h,w-q-.5,d-.5)
 box(al,x+q/2,0,h-.1,1.08,d,.38,.18)
 if(!large){
  cyl(gold,w/2-7.8,1,h,2.3,.66);ring(foil,w/2-7.8,1,h+.55,2.15,.11)
  tag(w/2+7.8,1,h-3.2)
 }
}
function tag(x,y,z){
 box(brown,x,y,z,16.3,10.3,1.6,.51)
 panel('tag',x,y,z+1.6,15.7,9.9,.52)
 box(brown,x+7,y,z-2,2.3,10.1,3,.53)
}
function cover(w,d,h){
 const a=w/2,b=d/2,y=-5.9
 const s=poly([[-a,-b],[a,-b],[a,y-8.6],[a-4,y-5.4],[a-9,y-5.4],[a-12,y-4.5],[a-13.5,y-2],[a-13.5,y+2],[a-12,y+4.5],[a-9,y+5.4],[a-4,y+5.4],[a,y+8.6],[a,b-9],[-a,b-9]])
 ex(graph,s,3.4,h-3.4,.24)
 box(graph,-7,-8,0,45,d-28,3.5,.32)
 skin('pch',s,h+.02,w,d-9,0,-4.5)
 box(black,0,b-4.6,3.45,w,9.2,h-5.45,.37)
 panel('bottom',0,b-4.6,h-2,w-.6,8.7)
 for(let a of [-1,1])box(al,a*(w/2-.8),-6,3.5,1,d-14,1.8,.3)
 const xx=a-7.8
 cyl(tin,xx,y,0,5.18,4);cyl(ink,xx,y,4,4.6,1.9);screw(xx,y,5.9,1.86,al)
 box(black,xx+3,y,5.6,7,1.5,1.2,.35)
 cyl(gold,xx,-b+19,h,2.32,.55)
 ring(steel,xx,-b+19,h+.44,2.21,.09)
 tag(a+7.8,-b+19,h-2.5)
}
function sink(w,d,h,top){
 if(top){
  box(graph,0,5,4,w-1,d-14,1.8,.5)
  box(tin,8,5.75,-.4,83,6.6,4.5,.22)
  for(let i=0;i<8;i++)box(al,0,5.3,4.5+i*2.1,w-.6,d-13.5,.82,.33)
  for(let i=0;i<18;i++)box(graph,(i-8.5)*5.6,4,4,2.6,18,16,.42)
  box(graph,0,6,19.3,w,20,h-19.3,.71)
  box(graph,-3.5,-11,6,w-23,14.8,14,.83)
  panel('top',0,6,h,w-.7,18.5)
  panel('top',-3.5,-11,20,w-23.8,14)
  for(let i of [-3.4,15.45])box(al,0,i,h-.22,w-.4,.61,.56,.17)
  box(al,-3.5,-17.9,19.7,w-24,.72,.8,.2)
 }else{
  box(graph,-5,0,4,w-14,d-1,1,.37)
  box(tin,14.1,13,-.4,6.4,104,4.6,.18)
  for(let i=0;i<11;i++)box(graph,-5.8,0,4.25+i*2.14,w-12,d-.52,.84,.3)
  for(let i=0;i<11;i++)box(al,-5.8,(i-5)*12.6,4.9,w-15,5,21,.32)
  box(black,-5.8,0,25,w-11.8,d,5,.74)
  box(graph,20.4,11.8,4,11.35,d-24,26.5,.54)
  box(bronze,-5.91,0,29.7,w-11.9,d,4.3,.37)
  panel('aero',-5.91,0,h,w-12.3,d-.5)
  box(graph,20.5,11.8,29.7,11.5,d-24,1,.34)
  box(al,15.4,0,30,1,d,1.5,.26)
 }
}
function wood(w,d,h){
 box(black,.8,0,.24,w-1,d,6.66,1)
 box(black,1,d/2-1.3,-35,w-2,2.55,36,.5)
 box(black,1,-d/2+1.3,-35,w-2,2.55,36,.5)
 box(brown,0,0,6.3,w,d,1.7,.82)
 panel('upper',0,0,h,w-.72,d-.6,1.25)
 for(let i of [-1,1])box(black,w/2-1,i*60,-34,1.8,8,33,.36)
}
function woodLower(w,d){
 const a=w/2-.3,b=d/2-.4
 const s=poly([[-a,-b],[a,-b],[a,52],[1,52],[1,63],[-1,65],[-5,65],[-5,b],[-a+4,b],[-a,b-4]])
 for(const v of [1077,1838])s.holes.push(circle(-3.078,(v-1486)/6.118,4.9))
 ex(graph,s,9.5,1.5,.16)
 box(graph,-a+1.42,0,0,2.72,d-6,9.55,.46)
 for(const v of [1077,1838]){const ringShape=circle(-3.078,(v-1486)/6.118,5.73);ringShape.holes.push(circle(-3.078,(v-1486)/6.118,4.91));ex(black,ringShape,0,9.51)}
 box(brown,1.7,-1.4,10.9,w-4,108.6,1.4,.5)
 panel('lower',1.7,-1.4,12.3,w-4.35,108.1,.58)
}
function chip(p,w,d,h){
 box(black,0,0,0,w,d,h*.85,.22)
 if(p.id.startsWith('PCH')){
  box(edge,0,0,h*.84,w*.72,d*.72,h*.16,.18)
 }else{
  box(plastic,0,0,h*.8,w-.4,d-.4,h*.2,.1)
  cyl(black,w*.3,-w*.3,h,.29,.045)
  for(let i=0;i<(p.id==='M_BIOS'?4:12);i++)for(let a of [-1,1])box(tin,a*w/2,(-.44+i*.88/(p.id==='M_BIOS'?3:11))*d,.1,.78,.27,.5)
 }
}
function phase(horizontal){
 turn=horizontal?-PI/2:0
 let n=horizontal?9:11
 for(let i=0;i<n;i++){
  const y=(i-(n-1)*.5)*9.36
  box(black,-4,y,0,6.2,6.3,2.6,.36)
  box(edge,3.8,y,0,7.9,8.4,6.5,.43)
  box(ceramic,3.8,y,6.45,7.45,7.82,.5,.19)
  for(let j of [-1,1])box(tin,3.8,y+j*4,0,5,1,1.8)
 }
}
function cap(w,h,g){
 box(black,0,0,0,w+.24,w+.24,.84,.33)
 cyl(g?gold:graph,0,0,.6,w/2,h-.7,28)
 ring(g?gold:tin,0,0,h-.15,w*.45,.18)
 cyl(g?foil:steel,0,0,h-.1,w*.46,.14)
 if(!g){
  const s=new T.Shape()
  s.absarc(0,0,w*.46,.39,PI-.39,false)
  skinColor(black,s,h+.056)
 }
}
function skinColor(m,s,z){put(new T.ShapeGeometry(s),m,0,0,z)}
function battery(w){
 cyl(black,0,0,0,w/2,.98)
 cyl(tin,0,0,.97,9.8,3.2)
 ring(steel,0,0,4.1,9.43,.3)
 skin('cell',circle(0,0,9.33),4.22,20,19)
 for(let a of [-1,1])box(plastic,a*9.8,0,0,2.3,7,4.78,.51)
 box(steel,-8.9,0,4.35,2.5,2.2,.43)
}
function m2(p){
 const dir=p.dir
 box(black,0,0,0,8.5,21,2.24,.32)
 box(plastic,-dir*3.1,0,2.2,2.1,21,2.8,.14)
 box(plastic,0,0,3.65,8.45,21,1.35,.21)
 for(let i=0;i<38;i++)if(i!==30&&i!==31){
  for(let a of [-1,1])box(gold,dir*a*4,(i-18.5)*.51,a===1?2.25:.22,2,.22,.32)
 }
 box(black,dir*3,6,2,2,1,2.5)
 for(const n of (p.id==='M2A_CPU'?[80]:[80,110])){
  cyl(tin,n*dir,0,0,2.64,3.5);ring(steel,n*dir,0,3.6,1.6,.29)
  cyl(ink,n*dir,0,3.49,1.1,.05)
  if(n===80)box(plastic,n*dir+dir*2,0,3.62,5,2.4,1.1,.38)
 }
}
function header(p,w,d){
 if(p.side){turn=PI/2;[w,d]=[d,w]}
 const n=p.n,k=p.rows,c=p.id==='CPU_FAN'?foil:black
 box(c,0,0,0,w,d,2,.28)
 if(k===2||p.id.includes('FAN')||p.id==='CPU_OPT'){
  box(c,0,-d/2+.31,2,w,.64,5.65,.16)
  if(k===2)box(c,0,d/2-.31,2,w,.64,5.65,.14)
  for(let a of [-1,1])box(c,(w/2-.26)*a,0,2,.55,d,5.65,.11)
 }
 for(let i=0;i<n;i++)for(let j=0;j<k;j++){
  if(i===1&&p.id.startsWith('ARGB')||i===n-1&&j===1&&p.id.includes('USB'))continue
  const x=(i-(n-1)/2)*Math.min(2.54,(w-2)/(n-1)),y=(j-(k-1)/2)*2.54
  box(steel,x,y,2,.61,.61,5.82)
  cyl(foil,x,y,7.82,.41,.3,4,.17)
 }
}
function sidePort(p,w,d,h){
 const sata=p.type==='sata',hd=p.type==='hdmi',m=hd?steel:plastic
 box(m,-w/2+1,0,0,2,d,h,.24)
 const n=sata?2:1
 for(let j=0;j<n;j++){
  const z=j*h/n,H=h/n
  for(let a of [-1,1])box(m,0,a*(d/2-.6),z,w,1.2,H,.28)
  for(let a of [0,1])box(m,0,0,z+(H-.77)*a,w,d,.77,.19)
  box(ink,-w/2+2,0,z+.6,.2,d-1.9,H-1.3)
  if(sata||hd)box(black,.35,0,z+H/2,w-3,d-5,1.3,.2)
  let k=sata?7:hd?19:10
  for(let i=0;i<k;i++)for(let a of (sata?[1]:[-1,1]))box(gold,0,(i-(k-1)/2)*(d-6)/k,z+H/2+a*(sata||hd?.67:1.24),w-3,.26,.26)
  if(sata)box(black,0,4,z+H/2,w-3,1.2,2.1)
 }
}
function little(p,w,d,h){
 if(p.type==='debug'){
  box(black,0,0,0,w,d,h,.31);panel('debug',0,0,h,w-.29,d-.29)
 }else if(p.type==='button'){
  box(plastic,0,0,0,w,d,h-3,.7);box(ink,-2.7,1,h-3,8.3,8.3,1,.68)
  box(black,-2.7,1,h-2,6.4,6.4,2.5,.5)
 }else{
  box(black,0,0,0,w,d,2,.4)
  const s=rr(w,d,.58);s.holes.push(rr(w-1.63,d-1.9,.32))
  ex(tin,s,2,6,.09)
  box(black,0,0,2,1.43,d-2.6,5.82,.27)
  for(let i=0;i<10;i++)for(let a of [-1,1])box(gold,a*.76,i-4.5,3,.2,.32,4)
 }
}

function rearIO(p,parts){
 const [dep,w,d]=p.size
 if(p.type==='shield'){
  const s=rr(w,d,1.96)
  for(const q of parts.filter(q=>q.io&&q!==p)){
   const [u,v,a,b]=q.io
   const x=(u+a/2-846.5)/10.55,y=(v+b/2-257)/10.55
   s.holes.push(rr(a/10.55+.16,b/10.55+.16,q.type==='key'||q.type==='jack'?4:q.id==='WIFI'?5:.26,x,y))
  }
  for(let i=0;i<7;i++)for(let j=0;j<2;j++){
   const x=(94+50*i-846.5)/10.55,y=(123+47*j-257)/10.55
   s.holes.push(poly([[-1.26,.92],[.55,.92],[1.31,-.92],[-.5,-.92]].map(([a,b])=>[a+x,b+y])))
  }
  ex(tin,s,-.7,.69)
  skin('io',s,0,w,d)
  for(const a of [-1,1])box(steel,0,a*(d/2-.28),-2.6,w-4,.5,2.63,.12)
  for(let j=0;j<5;j++)box(steel,-64+j*32,-d/2+1.09,-1,14,1.6,1.1,.4)
  return
 }
 if(p.type==='key'){
  cyl(black,0,0,-dep,w/2-.1,dep);ring(steel,0,0,0,w/2-.14,.17);cyl(plastic,0,0,0,w*.4,p.id==='KEY1'||p.id==='KEY3'?1.32:.38);return
 }
 if(p.type==='jack'){
  cyl(black,0,0,-dep,w/2,dep);ring(tin,0,0,.14,w*.46,.19)
  let a=circle(0,0,w*.46);a.holes.push(circle(0,0,1.75));ex(black,a,0,1.28,.12);cyl(ink,0,0,.04,1.74,.08);return
 }
 const lan=p.id.startsWith('RJ'),usb=p.id.startsWith('USB'),typeC=p.id.startsWith('TYPE'),wifi=p.id==='WIFI',hd=p.id==='HDMI'
 const s=rr(w-.24,d-.24,wifi?w/2:.28)
 const r=typeC?1.47:hd?.6:.13,a=typeC?8.91:w-1.8,b=typeC?3.48:d-1.41
 if(lan)s.holes.push(poly([[-6,4.85],[6,4.85],[6,-2.74],[4,-2.74],[4,-4.5],[2.4,-4.5],[2.4,-5.77],[-2.4,-5.77],[-2.4,-4.5],[-4,-4.5],[-4,-2.74],[-6,-2.74]]))
 else if(hd)s.holes.push(poly([[-2.2,-5],[-.7,-6.9],[2.2,-6.9],[2.2,6.9],[-.7,6.9],[-2.2,5]]))
 else s.holes.push(rr(a,b,wifi?4.4:r,0,typeC?.14:0))
 ex(wifi?graph:steel,s,-dep,dep+.05,.086)
 box(ink,0,0,-dep,w-1,d-1,dep-5,.15)
 // Stacked ports share a metal carrier behind the receptacles.
 if(['USB0','USB3','RJ45_0','RJ45_1','WIFI','LINE_OUT','HDMI'].includes(p.id)){
  const high=p.pos[2]+d*.5
  box(tin,0,high/2-d/2,-dep-1.05,w-.48,high,1.05,.25)
 }
 if(usb||typeC||hd){
  const c=typeC||hd?black:+p.id.slice(3)<5?red:blue
  box(c,0,usb?-.88:0,-5,hd?.85:a-1,hd?10.5:typeC?.78:1.56,4.49,.19)
  for(let j=0;j<(usb?5:12);j++)box(steel,hd?.49:(j-(usb?2:5.5))*(usb?2.22:.54),hd?(j-5.5)*.72:usb?-.06:.38,-4,hd?.12:.3,hd?.24:.11,3)
 }else if(lan){
  box(red,0,0,-5,12,10,.36)
  for(let i=0;i<8;i++)box(gold,(i-3.5)*1.07,3.7,-5,.39,.65,4)
  for(let i of [-1,1])box(black,i*5.64,-4.16,.05,2.32,1.3,.12)
 }else if(wifi){
  for(let i of [-1,1]){cyl(black,0,i*5.36,-5,3.6,6.5);ring(steel,0,i*5.36,1.52,1.46,.25);cyl(gold,0,i*5.36,1.51,.54,.58)}
 }else box(plastic,0,0,-5,8.3,7.8,4.4,.48)
}
export async function build(parts,info){
 await loadMaps()
 const board=new T.Group(),objects=[]
 for(const p of parts){
  const {id,type,pos:[x,y,z],size:[w,d,h]}=p
  group=new T.Group();group.name=id
  group.position.set(x-122,152.5-y,z)
  turn=0
  if(p.io){
   group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new V(0,-1,0),new V(0,0,1),new V(-1,0,0)))
   rearIO(p,parts)
  }else switch(type){
   case 'pcb':makePCB(p);break
   case 'back':case 'retention':group.rotation.y=PI;group.position.z+=h;makeBack(type==='retention');break
   case 'socket':socket(w,d);break
   case 'frame':frame(w,d);break
   case 'bracket':bracket(p.lower);break
   case 'dimm':dimm(w,d);break
   case 'pcie':pci(p.j,w,d,h);break
   case 'power':power(p.count);break
   case 'guard':guard(w,d,h,p.large);break
   case 'chipCover':cover(w,d,h);break
   case 'top':case 'vrm':sink(w,d,h,type==='top');break
   case 'wood':wood(w,d,h);break
   case 'audioWood':woodLower(w,d);break
   case 'chip':chip(p,w,d,h);break
   case 'phase':phase(p.horizontal);break
   case 'cap':cap(w,h,p.gold);break
   case 'battery':battery(w);break
   case 'm2':m2(p);break
   case 'header':header(p,w,d);break
   case 'sata':case 'hdmi':case 'sideusb':sidePort(p,w,d,h);break
   case 'debug':case 'button':case 'usbc':little(p,w,d,h);break
   default:throw Error(id)
  }
  group.rotation.x+=p.rotation[0];group.rotation.y+=p.rotation[1];group.rotation.z+=p.rotation[2]
  for(const [name,arr] of mats){
   const geo=arr.length===1?arr[0]:mergeGeometries(arr)
   const surface=materials[name].clone()
   if(surface.metalness<.6){
    surface.onBeforeCompile=shader=>{
     shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.38;')
    }
   }
   const mesh=new T.Mesh(geo,surface)
   mesh.name=id+'.'+name;mesh.castShadow=true;mesh.receiveShadow=true
   group.add(mesh)
  }
  mats.clear()
  group.userData={...p,...info[id],origin:group.position.clone(),orientation:group.quaternion.clone(),hidden:false,ghost:false,lift:0,removed:false}
  objects.push(group);board.add(group)
 }
 return {board,objects}
}
