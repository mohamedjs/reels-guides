import * as T from 'three/webgpu'
import {getPlantData} from 'weedsjs/geometry'
import {action,scene,v,s,mix,TAU,PI,rng,K,day,sun,camera} from './stage.js'
const {cos,sin,min}=Math
const rand=rng(8521),white=new T.Color(1,1,1)
const lift=v(0,1,0)
const form=new T.Object3D()
function particles(geometry,size,glow){
 const m=new T.MeshBasicMaterial({transparent:glow,depthWrite:!glow,side:T.DoubleSide,forceSinglePass:true,blending:glow?T.AdditiveBlending:T.NormalBlending})
 const model=new T.InstancedMesh(geometry,m,size)
 model.frustumCulled=false
 model.instanceMatrix.setUsage(T.DynamicDrawUsage)
 model.setColorAt(0,white)
 scene.add(model)
 model.count=0
 return model
}
function put(model,p,w,h,c,axis){
 if(w<.0007||p.y<0)return
 form.position.copy(p)
 if(axis)form.quaternion.setFromUnitVectors(lift,axis.normalize())
 form.scale.set(w,h,w)
 form.updateMatrix()
 model.setMatrixAt(model.count,form.matrix);model.setColorAt(model.count++,c)
}
const flake=new T.BufferGeometry()
const ox=getPlantData('oxeyeDaisy',{lod:'near',maturity:.75})
flake.setAttribute('position',new T.BufferAttribute(ox.attributes.position.slice(108,126),3))
flake.setIndex(Array.from(ox.index.filter(i=>i>=36&&i<42),i=>i-36))
flake.center()
const petals=particles(flake,560,false)
const sparks=particles(new T.OctahedronGeometry(1),2200,true)
// Additive blending rounds to half precision. Keep the order independent of
// the first frame on which Three computed each dynamic mesh’s bounding sphere.
sparks.renderOrder=-10
const seeds=Array.from({length:640},()=>Array.from({length:8},rand))
const water=new T.Color(.212,.499,.86),fire=new T.Color(4,1.48,.087),star=new T.Color(3.67,3.02,.94)
const dyes=[0xff3e57,0xffb711,0xffecbf,0xffffff,0xaea1ff].map(c=>new T.Color(c))
// The sun leaves several coiling ribbons of incandescent air in its wake.
const stream=Array.from({length:6},(_,j)=>{
 let mesh=new T.Mesh(new T.PlaneGeometry(1,1,72,1),new T.MeshBasicMaterial({
   color:new T.Color(2.36,j===0?.59:1.19,.075),side:T.DoubleSide,blending:T.AdditiveBlending,
   transparent:true,depthWrite:false,forceSinglePass:true}))
 mesh.renderOrder=-9+j;mesh.frustumCulled=false;scene.add(mesh)
 return mesh
})
const axis=v().crossVectors(sun,lift).normalize(),across=axis.clone().cross(sun)
function flight(t){
 for(let [j,m] of stream.entries()){
   m.visible=t>K&&t<11.89
   if(!m.visible)continue
   m.material.opacity=(j===0?.59:.76)*(1-s(11.39,11.87,t))
   const pos=m.geometry.attributes.position
   for(let i=0;i<=72;i++){
    let u=i/72,sec=t-(1-u)*min(.62,t-K),{p,range}=action(sec)
    let r=(.31+.017*range),q=(sec-K)*15+j*1.256
    let width=r*u*(j===0?.66:.048)
    if(j>0){
     let arc=r*(1-u)*1.9
     p.addScaledVector(axis,arc*sin(q)).addScaledVector(across,arc*cos(q))
    }
    let b=p.clone().sub(camera.position).cross(sun).normalize().multiplyScalar(width)
    pos.setXYZ(i,...p.clone().add(b));pos.setXYZ(i+73,...p.sub(b))
   }
   pos.needsUpdate=true
 }
}
export function gust(t){
 sparks.count=petals.count=0
 flight(t)
 const lit=day.value
 // Tiny wakes of water and seed heads following the feet.
 if(t<3.83||t>9.21&&t<10.77)for(let i=0;i<134;i++){
  const [a,b,c,d,e,f]=seeds[i]
  const age=(t*2.6+a)%1,dt=age*.385,sec=t-dt
  const {body,x,u}=action(sec)
  if(sec>3.5&&sec<9.23||sec>K)continue
  let toe=i%4!==0
  let h=(toe?.29:.156)*b*4*age*(1-age)
  let q=toe?(u<.5?1:-1):1
  let p=v((toe?body-.04:x-.06)-dt*(1+c)+.3*(f-.5),.091+h,q*.18+(d-.5)*(.22+dt*2))
  let w=(.004+.01*e)*(1-age)
  put(sparks,p,w,w*2.3,sec<5?water:star,v(-.61,1-age*2,d-.5))
 }
 // Sparks split off on the return stroke, then settle into slow orbits.
 for(let i=0;i<144;i++){
   let [a,b,c,d,e,f,g]=seeds[i]
   let theta=a*TAU,dir=v(cos(theta),.36+1.76*c,sin(theta)).normalize()
   for(let j=0;j<2;j++){
    let u=(t-(j?K:3.5)-.092*e)/(.29+.54*d)
    if(u<=0||u>=1)continue
    let p=v(j?3.35:0,.42,.185).addScaledVector(dir,(.6+2.39*b)*u*(1.57-.57*u))
    p.y-=u*u*1.87
    let w=(.004+.019*f)*(1-u)
    put(sparks,p,w,w*(1+g*6),j?fire:water.clone().multiplyScalar(2),dir.clone().addScaledVector(lift,-u*1.44))
   }
   if(t>4.39&&t<10.74){
    let u=(t*(.47+.57*d)+a)%1,h=mix(.24,1.24,c),start=t-u*h
    if(start<4.37||start>K)continue
    let center=action(start).p
    let turn=theta+u*2.7,radius=(.31+.51*u)*(.49+e)
    let p=center.clone().add(v(radius*sin(turn)-u*.37,u*1.1+b*.28-.17,radius*cos(turn)))
    let w=(.004+.012*f)*sin(u*PI)*s(4.38,5.21,t)
    put(sparks,p,w,w*(1.+g*1.23),i%4?fire:star,lift)
   }
 }
 if(t>K&&t<12.31)for(let i=0;i<608;i++){
   let [a,b,c,d,e,f,g]=seeds[i]
   let sec=K+a*1.14,age=(t-sec)/(.32+d*.61)
   if(age<0||age>=1)continue
   let {p,range}=action(sec)
   let r=(1+range*.16)*(.32+age*(1.46+f)),theta=b*TAU
   p.addScaledVector(axis,r*sin(theta)).addScaledVector(across,r*cos(theta)-age*age)
   let w=(1-age)*(.011+.021*g)*(1+range*.16)
   put(sparks,p,w,w*(1+4*e),i%3?fire:star,sun.clone())
 }
 // Loose petals blow toward the lens as sunshine arrives.
 for(let i=0;i<530;i++){
  let [a,b,c,d,e,f,g,h]=seeds[i]
  let storm=t<10.7
  if(storm&&i>=55)break
  let u=storm?t:t-11.74
  let age=storm?1:s(.14,1.28,u-.89*f)
  if(age===0)continue
  let w=t*(1.8+b)+e*TAU,twist=sin(w*2.1)
  let x=storm?((a*50-5.4*t+100)%50-29):mix(-9,22,a)-u*(1.82+e)
  let z=storm?-1.21-c*7:mix(-14,9,g)+u*1.77
  let y=storm?b*3.6+.34*sin(w):.38+age*age*(3.15*b+.55*cos(w))+.25*twist
  let p=v(x,y,z)
  form.rotation.set(w*2,twist+h*TAU,f*TAU+w*1.7)
  let scale=age*(.65+1.4*d)
  if(i%3===0||storm)put(petals,p,scale,scale,dyes[i%5].clone().multiplyScalar(storm?.31:1.29))
  else {
   let size=age*(.008+.021*f)*(.67+.32*twist)
   put(sparks,p,size,size,star)
  }
 }
 for(const model of [petals,sparks]){
   model.instanceColor.needsUpdate=true
   model.instanceMatrix.needsUpdate=true
 }
}
