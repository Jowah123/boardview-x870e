import * as T from 'three'

// Project local contact shadows into the board UVs. Rebuild only after a visibility or assembly change.
export function contactMap(objects){
 const board=objects.find(o=>o.name==='PCB')
 const surface=board.children.find(m=>m.material.name==='pcb').material
 const map=document.createElement('canvas')
 map.width=976;map.height=1220
 const ctx=map.getContext('2d'),tex=new T.CanvasTexture(map)
 surface.aoMap=tex;surface.aoMapIntensity=.92;surface.needsUpdate=true
 let state=''
 return function update(separation){
  const key=objects.map(o=>o.visible&&!o.userData.ghost&&!o.userData.removed?1:0).join('')+(separation>.02)
  if(key===state)return
  state=key
  ctx.fillStyle='white';ctx.fillRect(0,0,map.width,map.height)
  if(separation<=.02){
   ctx.save();ctx.fillStyle='#000';ctx.filter='blur(7px)'
   for(const o of objects){
    const {pos:[x,y],size:[w,d],type,ghost,removed,io}=o.userData
    if(io||!o.visible||ghost||removed||['pcb','back','retention','frame','phase'].includes(type))continue
    ctx.globalAlpha=['guard','vrm','chipCover','audioWood','top','wood'].includes(type)?.47:.73
    ctx.beginPath();ctx.roundRect((x-w/2)*4,(y-d/2)*4,w*4,d*4,type==='cap'?13:4);ctx.fill()
   }
   ctx.restore()
  }
  tex.needsUpdate=true
 }
}
