import * as T from 'three/webgpu'
import {attribute,uniform,vec2,vec3,vec4,float,mix,smoothstep,dot,length,sin,cos,exp,max,min,positionWorld,positionLocal,positionGeometry,normalWorld,cameraPosition,cameraViewMatrix,cameraProjectionMatrix,output,pow,fract,uv,varying,instanceIndex,normalize,abs,mx_noise_float,mx_fractal_noise_float,texture} from 'three/tsl'
import {createGrass,createWildflowers,createWildPlant,createTallGrass,createPlantContacts} from 'weedsjs'
import {ground,B0,B1,DH,ss,clamp,lerp,rng,vnoise,ballRaw,hips,KICK,V,STRIKE,SUN} from './story.js'
import {U,lifeAt,air,repaint,lum,h11} from './light.js'
import {sightCeiling} from './shots.js'

// distance from the played path, for shorter grass where the actors are
const pathPts=[];for(let t=0;t<KICK;t+=.06){const p=ballRaw(t),q=hips(t);pathPts.push([p.x,p.z],[q.x,q.z])}
const cache=new Map()
const pathDist=(x,z)=>{if(x<-11||x>8||z<-5||z>4)return 9;const k=Math.round(x*20)*4096+Math.round(z*20);let d=cache.get(k);if(d!==undefined)return d
  d=9;for(const [a,b] of pathPts)d=Math.min(d,Math.hypot(a-x,b-z));cache.set(k,d);return d}

export function createWorld(scene){
  const contacts=createPlantContacts({capacity:2,recovery:.42,maxTrail:1.5,teleportDistance:3})
  // plants never grow through a shot: their tops stay under every line of sight
  const GH=.46,open=h=>(x,z)=>ss(h*.72,h*1.02,sightCeiling(x,z))
  const heightScaleAt=(x,z)=>Math.min(lerp(.48,1,ss(.12,.80,pathDist(x,z)))*(.84+.36*vnoise(x*.35+4,z*.35)),Math.max(.16,sightCeiling(x,z)/GH*.92))
  const hayOpen=open(1.0),floOpen=open(.27),burOpen0=open(.13),burOpen=(x,z)=>{const f=(x-B1.x)*DH.x+(z-B1.z)*DH.z,l=Math.abs((x-B1.x)*DH.z-(z-B1.z)*DH.x);return burOpen0(x,z)*(f>-2.5&&f<.5?lerp(.12,1,ss(.32,.75,l)):1)},low=(h,m=.42)=>(x,z)=>clamp(sightCeiling(x,z)/h,m,1)
  const common={heightAt:ground,contacts,extent:62,distance:46,receiveShadow:true}
  const layers=[]
  const keep=(f,opts)=>{layers.push({f,done:new Set(),...opts});scene.add(f.group);return f}
  keep(createGrass({...common,style:'painterly',height:GH,width:.026,seed:144,heightScaleAt,seedHeads:.03,
    root:0x14402c,fresh:0x4d9c3e,dry:0xd8c04a}),{})
  keep(createTallGrass({...common,species:'hay',seed:51,height:.74,distance:30,density:.5,densityAt:(x,z)=>hayOpen(x,z)*ss(.75,1.5,pathDist(x,z))*ss(.42,.7,vnoise(x*.5,z*.5+9))}),{})
  // the storm meadow already has flowers, only shut and dull
  keep(createWildflowers({...common,seed:77,height:.50,heightScaleAt:low(.52),distance:26,density:.55,maturity:.5,densityAt:(x,z)=>floOpen(x,z)*ss(.45,.95,pathDist(x,z))*ss(.40,.66,vnoise(x*.42+3,z*.42))}),{flower:1})
  // these only exist where the sun has been
  keep(createWildflowers({...common,seed:901,height:.46,heightScaleAt:low(.48,.68),distance:34,density:2.1,maturity:.5,densityAt:(x,z)=>burOpen(x,z)*(.45+.70*ss(.35,.65,vnoise(x*.5+13,z*.5)))}),{flower:1,burst:1})
  keep(createWildPlant({...common,species:'oxeyeDaisy',seed:33,height:.38,heightScaleAt:low(.40,.78),distance:24,density:.8,maturity:.5,densityAt:(x,z)=>burOpen(x,z)*(.35+.85*ss(.45,.62,vnoise(x*.7+31,z*.7)))}),{flower:1,burst:1})
  function patch(mat,o){
    const root=attribute('root','vec4')
    const life=lifeAt(root.xz)
    if(o.burst){
      const r=vec3(root.x,root.y,root.z),j=h11(root.x.mul(3.1).add(root.z.mul(7.7)))
      const s=max(0,life.z.sub(j.mul(.35))).div(.75)
      const pop=float(1).sub(exp(s.mul(-5.5)).mul(cos(s.mul(8.5))))
      const day=life.y.mul(sin(life.y.mul(Math.PI)).mul(.35).add(1))
      const g=max(pop.mul(life.x.greaterThan(.001).select(1,0)),day)
      mat.positionNode=r.add(mat.positionNode.sub(r).mul(g))
    }
    mat.colorNode=repaint(mat.colorNode.rgb,varying(life),o)
    const L=varying(life)
    // a freshly touched plant glows for a moment
    const fresh=exp(max(0,L.z).mul(-1.3)).mul(L.x).mul(L.y.oneMinus())
    const own=mat.colorNode
    mat.outputNode=air(output.rgb.add(own.mul(fresh.mul(.9).add(L.x.mul(L.y.oneMinus()).mul(.22)))),L.y)
    mat.needsUpdate=true
  }
  const seen=new WeakSet()
  function patchAll(){for(const o of layers)o.f.group.traverse(m=>{if(m.isMesh&&!seen.has(m.material)){seen.add(m.material);patch(m.material,o)}})}
  // ---------- terrain, polar grid from the meadow to the far ridges
  const rings=230,segs=360,pos=[],idx=[]
  for(let i=0;i<=rings;i++){const r=i/rings,rad=.0+34*r+2600*Math.pow(r,4.2);for(let j=0;j<=segs;j++){const a=j/segs*Math.PI*2,x=4+Math.sin(a)*rad,z=-1+Math.cos(a)*rad;pos.push(x,ground(x,z),z)}}
  for(let i=0;i<rings;i++)for(let j=0;j<segs;j++){const a=i*(segs+1)+j,b=a+segs+1;idx.push(a,b,a+1,a+1,b,b+1)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals()
  const m=new T.MeshStandardNodeMaterial({roughness:1})
  {const p=positionWorld,d=length(p.sub(cameraPosition))
   const n1=mx_fractal_noise_float(p.xz.mul(.045),4).mul(.5).add(.5)
   const n2=mx_noise_float(p.xz.mul(vec2(.55,.9))).mul(.5).add(.5),n3=mx_noise_float(p.xz.mul(2.6)).mul(.5).add(.5)
   const life=lifeAt(p.xz)
   let c=mix(vec3(.026,.110,.040),vec3(.120,.300,.045),smoothstep(.3,.72,n1.mul(.6).add(n2.mul(.4))))
   c=mix(c,vec3(.40,.44,.06),smoothstep(.5,.75,n1.mul(.45).add(n3.mul(.3)).add(n2.mul(.25))).mul(.75))
   c=c.mul(mix(.62,1.35,smoothstep(4,70,d)))
   // drifts of blossom too far away for single plants
   const f1=smoothstep(.60,.74,mx_noise_float(p.xz.mul(vec2(.10,.16)).add(9)).mul(.5).add(.5).mul(.6).add(n3.mul(.4)))
   const f2=smoothstep(.62,.76,mx_noise_float(p.xz.mul(vec2(.08,.13)).add(31)).mul(.5).add(.5).mul(.6).add(n2.mul(.4)))
   const bloom=smoothstep(18,45,d).mul(max(life.y,.12))
   // dark woods on the hills
   const wood=smoothstep(.53,.60,mx_fractal_noise_float(p.xz.mul(.011),3).mul(.5).add(.5)).mul(smoothstep(110,190,d))
   c=mix(c,mix(vec3(.012,.055,.040),vec3(.045,.15,.055),n3),wood.mul(.85))
   m.colorNode=mix(mix(repaint(c,life),vec3(1.0,.62,.10),f1.mul(bloom).mul(wood.oneMinus()).mul(.75)),vec3(.95,.55,.66),f2.mul(bloom).mul(wood.oneMinus()).mul(.6))
   const cs=smoothstep(.42,.62,mx_fractal_noise_float(p.xz.mul(.0052).add(vec2(U.time.mul(.02),3)),3).mul(.5).add(.5)).mul(smoothstep(60,140,d))
   m.outputNode=air(output.rgb.mul(mix(vec3(1),vec3(.42,.58,.80),cs.mul(life.y))).mul(mix(1,1.25,life.y)),life.y)}
  const land=new T.Mesh(g,m);land.receiveShadow=true;land.frustumCulled=false;scene.add(land)
  // ---------- anime trees: puffs shaded by one shared crown normal
  const rand=rng(5),puff=new T.IcosahedronGeometry(1,3),trees=[]
  for(let i=0;i<2600&&trees.length<420;i++){const a=(rand()-.5)*2.6+Math.PI+.28*-1,r=62+Math.pow(rand(),1.35)*520,x=4+Math.sin(a)*r,z=Math.cos(a)*r
    const c=vnoise(x*.022+50,z*.022);if(c<.5)continue
    const off=Math.abs(Math.atan2(Math.sin(a-Math.atan2(DH.x,DH.z)),Math.cos(a-Math.atan2(DH.x,DH.z))));if(off<.24&&r<130)continue
    trees.push([x,ground(x,z),z,3.6+rand()*4.4])}
  const per=9,im=new T.InstancedMesh(puff,null,trees.length*per),cn=new Float32Array(trees.length*per*4),M=new T.Matrix4()
  trees.forEach(([x,y,z,s],i)=>{for(let k=0;k<per;k++){const a=k*2.4+i,h=k/(per-1),w=(1-h*.75)*.62*(k?1:0)
    const c=V(x+Math.cos(a)*w*s*.55,y+s*(.38+h*.62),z+Math.sin(a)*w*s*.55),q=s*(.40-.16*h)*(.85+.3*rand())
    M.makeScale(q*1.1,q*.86,q*1.1).setPosition(c);im.setMatrixAt(i*per+k,M);cn.set([x,y+s*.55,z,s],4*(i*per+k))}})
  im.geometry.setAttribute('crown',new T.InstancedBufferAttribute(cn,4))
  const tm=new T.MeshBasicNodeMaterial()
  {const cr=attribute('crown','vec4'),p=positionWorld,life=lifeAt(cr.xz)
   tm.positionNode=positionLocal.mul(mx_noise_float(positionGeometry.mul(2.6).add(cr.x)).mul(.30).add(1.0))
   const nn=normalize(normalize(p.sub(cr.xyz)).add(normalWorld.mul(.65))),leaf=mx_noise_float(p.mul(2.1)).mul(.42).add(mx_noise_float(p.mul(4.3)).mul(.34))
   const lit=smoothstep(-.05,.30,dot(nn,normalize(vec3(SUN.x*.7+.35,.75,SUN.z*.35))).sub(.12).add(leaf))
   const hi=smoothstep(.45,.8,dot(nn,normalize(vec3(.55,.8,-.2))).add(leaf).sub(.15))
   const dayc=mix(mix(vec3(.030,.105,.095),vec3(.17,.36,.06),lit),vec3(.72,.74,.16),hi.mul(.8))
   const st=mix(vec3(.006,.014,.020),vec3(.020,.042,.046),lit).add(vec3(.10,.14,.22).mul(U.flash.mul(lit).mul(.5)))
   tm.colorNode=air(mix(st,dayc,life.y),life.y).rgb;tm.outputNode=vec4(output.rgb,.85)}
  im.material=tm;im.frustumCulled=false;scene.add(im)
  // ---------- far blossoms as painted flecks
  const FN=26000,q=new T.PlaneGeometry(1,1),fa=new Float32Array(FN*4),fc=new Float32Array(FN*4),pal=['#ffffff','#fff3d0','#ffd23e','#ffb02e','#ff7fa3','#ff5c4d','#b99bff','#7fa8ff'].map(c=>new T.Color(c))
  let n=0;while(n<FN){const a=rand()*Math.PI*2,r=9+Math.pow(rand(),1.35)*125,x=4+Math.sin(a)*r,z=Math.cos(a)*r;if(z>18)continue
    const v=vnoise(x*.16+7,z*.16);if(rand()>ss(.34,.68,v))continue
    const kind=Math.floor(clamp(vnoise(x*.07+70,z*.07)*1.5-.25,0,.99)*6+rand()*2.2)%8,c=pal[kind]
    fa.set([x,ground(x,z)+.36+.26*rand(),z,(.045+.05*rand())*(1+r*.022)],4*n);fc.set([c.r,c.g,c.b,rand()],4*n);n++}
  const fg=new T.InstancedBufferGeometry().copy(q);fg.instanceCount=FN;fg.setAttribute('at',new T.InstancedBufferAttribute(fa,4));fg.setAttribute('tone',new T.InstancedBufferAttribute(fc,4))
  const fm=new T.MeshBasicNodeMaterial({side:T.DoubleSide})
  {const at=attribute('at','vec4'),tone=attribute('tone','vec4'),life=lifeAt(at.xz)
   const sway=sin(U.time.mul(1.7).add(at.x.mul(.8)).add(tone.w.mul(6))).mul(.05)
   const grow=max(max(life.y,smoothstep(0,.5,life.z)),smoothstep(.93,.95,tone.w).mul(.6)).mul(smoothstep(8,14,length(at.xyz.sub(cameraPosition))))
   const cv=cameraViewMatrix.mul(vec4(at.xyz.add(vec3(sway,0,0)),1))
   const ang=tone.w.mul(6.28),c2=vec2(positionGeometry.x.mul(cos(ang)).sub(positionGeometry.y.mul(sin(ang))),positionGeometry.x.mul(sin(ang)).add(positionGeometry.y.mul(cos(ang))))
   fm.vertexNode=cameraProjectionMatrix.mul(cv.add(vec4(c2.mul(at.w).mul(vec2(1,.72)).mul(grow),0,0)))
   const L=varying(life),d=varying(length(at.xyz.sub(cameraPosition)))
   const r=length(uv().sub(.5)).mul(2);fm.alphaTestNode=float(.5);fm.opacityNode=smoothstep(1,.9,r)
   const day=tone.rgb.mul(mix(.62,1.12,varying(tone.w))),st=mix(vec3(lum(tone.rgb)),tone.rgb,.4).mul(vec3(.045,.06,.085))
   const hz=float(1).sub(exp(d.negate().div(1500))).mul(.86)
   fm.outputNode=vec4(mix(st,mix(day,DAY,hz),L.y),.5)}
  const flecks=new T.Mesh(fg,fm);flecks.frustumCulled=false;scene.add(flecks)

  // ---------- lights
  const waveSun=lifeAt(positionWorld.xz).y
  const sun=new T.DirectionalLight(0xffffff,1);sun.position.copy(SUN).multiplyScalar(30).add(B1);sun.target.position.copy(B1)
  sun.colorNode=vec3(1.0,.80,.50).mul(7.5).mul(waveSun)
  sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:70});sun.shadow.mapSize.set(1536,1536);sun.shadow.bias=-.0006;sun.shadow.normalBias=.02
  // cool break in the cloud behind the storm, so leaves keep a readable edge
  const key=new T.DirectionalLight(0xffffff,1);key.position.set(-14,11,-24);
  key.colorNode=mix(vec3(.62,.86,1.25).mul(1.05),vec3(.55,.70,1.0).mul(.8),waveSun)
  const fl=new T.DirectionalLight(0xc8d6ff,0);fl.position.set(1,9,-6)
  const hemi=new T.HemisphereLight(0xffffff,0xffffff,1)
  const sky=uniform(new T.Color()),gnd=uniform(new T.Color());hemi.color.set('#8fb0dc');hemi.groundColor.set('#2c4a48')
  const lamp=new T.PointLight(0xffa038,0,14,1.6)
  scene.add(sun,sun.target,key,fl,hemi,lamp)
  return {contacts,layers,patchAll,sun,key,fl,hemi,lamp,land,
    update(camera,t,wind,wet){for(const o of layers){o.f.setConditions({wetness:wet});o.f.update(camera,t,wind)}patchAll()}}
}
const DAY=vec3(.62,.78,.98)
