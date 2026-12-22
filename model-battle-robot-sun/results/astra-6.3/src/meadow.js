import {footAt} from './robot.js'
import * as T from 'three/webgpu'
import {wgslFn,positionLocal,positionGeometry,positionWorld,normalWorld,cameraPosition,attribute,varying,uniform} from 'three/tsl'
import {getPlantData} from 'weedsjs/geometry'
import {createPlantContacts} from '../vendor/weedsjs/src/contacts.js'
import {contactPose,contactUniforms} from '../vendor/weedsjs/src/contact-node.js'
import {scene,action,time,day,wake,flash,bot,ball,fbm,rng,s,mix,v,TAU} from './stage.js'
const {abs,sin,hypot,floor}=Math,random=rng(739)
const field=Float32Array.from({length:65536},random)
function noise(x,z){
 let a=floor(x),b=floor(z),u=s(0,1,x-a),w=s(0,1,z-b)
 const f=(i,j)=>field[((a+i)&255)+((b+j)&255)*256]
 return mix(mix(f(0,0),f(1,0),u),mix(f(0,1),f(1,1),u),w)
}
function hills(x,z){
 let r=hypot(x,z)
 let d=hypot(Math.max(0,-17-x,x-5),Math.max(0,abs(z)-1.7))
 let n=noise(x*.053+38,z*.053+59)
 let f=noise(x*.014+8,z*.014+5)
 let rolling=(n-.45)*3.45+.24*sin(z*.76+x*.48)-.038*d
 let peaks=(2.8+f*16+n*6+2*noise(x*.2,z*.2))*s(29,90,r)
 let alps=(noise(x*.008,z*.008)*55+f*14+noise(x*.042,z*.042)*7+noise(z*.17,x*.17)*2)*s(85,210,r)
 return rolling*s(0,10,d)+peaks*.55+alps*.42+s(69,185,r)*(noise(x*.061+7,z*.061)*3.6+1.5*noise(x*.21,z*.21))
}
// Propagation measured on the terrain, from the far side of the valley to the lens.
const lightField=wgslFn(`fn season(x:vec3f,t:f32,b:vec3f)->vec3f{
 let k=smoothstep(11.68,13.86,t);
 let advance=1.-pow(1.-k,1.47);
 let radius=dot(x.xz,vec2f(.976,.081))+.135*abs(x.z);
 let edge=mix(59.,-16.,advance);
 let sun=smoothstep(edge-3.,edge+3.,radius)*smoothstep(11.32,11.71,t);
 let start=clamp(b.x,0.,3.35);
 let trail=length(vec2f(x.x-clamp(x.x,0.,start),x.z-.185));
 let gold=(1.-smoothstep(.48,1.16,trail))*smoothstep(4.98,5.94,t);
 let burn=exp(-abs(radius-edge)*.36)*smoothstep(11.32,11.68,t);
 return vec3f(sun,gold,burn);
}`)
const haze=wgslFn(`fn air(c:vec3f,p:vec3f,eye:vec3f,d:f32,f:f32)->vec3f{
 let dist=length(p-eye);
 let fog=1.-exp(-max(0.,dist-5.)*mix(.032,.008,d));
 let a=smoothstep(22.,166.,dist);
 let sh=mix(vec3f(.038,.088,.172),vec3f(.133,.132,.264),a);
 let lit=mix(vec3f(.096,.415,.55),vec3f(.461,.697,.91),a);
 let tint=mix(sh,lit,d)+f*vec3f(.34,.41,.65);
 return mix(c,tint,fog*.858);
}`)
const feet=uniform(new T.Vector4())
const shade=wgslFn(`fn contact(x:vec3f,b:vec3f,r:vec3f,feet:vec4f,day:f32)->f32{
 let l=length((x.xz-vec2f(feet.x,.185))*vec2f(.69,1.))+.61*feet.y;
 let h=length((x.xz-vec2f(feet.z,-.185))*vec2f(.69,1.))+.61*feet.w;
 let q=distance(x.xz,b.xz)+max(0.,b.y-.355);
 let falloff=smoothstep(.06,.57,min(l,h))*smoothstep(.0,.52,q);
 let offsetXZ=x.xz-r.xz;
 let penumbra=length(offsetXZ-vec2f(-1.92,.33)*clamp(-offsetXZ.x*.52,0.,1.));
 let shade=day*(1.-smoothstep(.286,.79,penumbra));
 return (.234+.766*falloff)*(1.-.68*shade);
}`)
const groundLight=wgslFn(`fn ground(x:vec3f,n:vec3f,eye:vec3f,b:vec3f,r:vec3f,t:f32,f:f32,d:f32,w:f32,feet:vec4f)->vec3f{
 let q=x.xz;let dist=length(x-eye);
 let a=season(x,t,b);
 let patches=fb(q*.165);
 let brush=fb(q*vec2f(1.4,4.6));
 let fleck=fb(q*vec2f(8.,18.));
 let shade=dot(n,vec3f(.68,.6,-.39))-.47+(brush-.5)*.53;
 let bright=smoothstep(.04,.11,shade);
 let far=smoothstep(19.,104.,dist);
 let rough=patches*.83+.5*brush+fleck*.39;
 var night=mix(vec3f(.004,.009,.027),vec3f(.017,.103,.129),rough*.62)*(.44+.52*bright);
 var noon=mix(vec3f(.012,.185,.154),vec3f(.54,.72,.063),smoothstep(.46,1.23,rough))*(.52+bright*.6);
 noon=mix(noon,mix(vec3f(.032,.102,.247),vec3f(.217,.398,.502),bright),far);
 let ledges=fb(q*.58+patches*2.4);
 let summit=smoothstep(19.,25.,x.y+ledges*4.8)*smoothstep(.08,.31,shade);
 noon*=1.-.27*smoothstep(.39,.68,ledges)*far;
 noon=mix(noon,vec3f(1.,.91,.86),summit);
 let sun=distance(x,b);
 let heat=w*exp(-sun*1.65);
 let shadow=1.-.68*exp(-distance(x,r)*2.7)-.8*exp(-sun*5.);
 var col=mix(mix(night,vec3f(.37,.079,.009),a.y),noon,a.x)*shadow;
 col+=vec3f(1.,.45,.063)*(heat+a.z*.74)+f*vec3f(.095,.19,.34);
 return air(col*contact(x,b,r,feet,a.x),x,eye,d,f);
}`,[fbm,lightField,haze,shade])
// Exponentially spaced rows keep the foreground dense without losing the skyline.
let geo=new T.PlaneGeometry(2,2,446,446),p=geo.attributes.position
const stretch=x=>25*x+343*x**5
for(let i=0;i<p.count;i++){
 let x=stretch(p.getX(i)),z=stretch(p.getY(i))
 p.setXYZ(i,x,hills(x,z)-.017,z)
}
geo.index.array.reverse()
geo.computeVertexNormals()
let gm=new T.MeshBasicNodeMaterial({side:T.DoubleSide})
gm.colorNode=groundLight(positionWorld,normalWorld,cameraPosition,ball,bot,time,flash,day,wake,feet)
scene.add(new T.Mesh(geo,gm))
const contacts=createPlantContacts({capacity:3,recovery:.145,maxTrail:.85})
const shared=contactUniforms(contacts,new T.Matrix4())
export function bend(t){
 let {p}=action(t)
 const l=footAt(t,1),r=footAt(t,-1)
 feet.value.set(l.x,l.y,r.x,r.y)
 contacts.advance(1/30,[{id:1,x:l.x,y:l.y-.162,z:l.z,radius:.277,height:.78},
 {id:3,x:r.x,y:r.y-.162,z:r.z,radius:.277,height:.78},
 {id:2,x:p.x,y:p.y-.368,z:p.z,radius:.368,height:.736}])
 shared.update(new T.Matrix4())
}
export const resetPlants=()=>contacts.clear()
const wind=wgslFn(`fn wind(pos:vec3f,root:vec4f,prop:vec4f,t:f32,d:f32,b:vec3f)->vec3f{
 let h=pos.y;
 let u=season(root.xyz,t,b);
 let wave=sin(root.x*1.66+root.z*1.3+t*5.75)+.46*sin(root.z*4.6+root.x*4.+t*9.4);
 let behind=smoothstep(-.09,.49,b.x-root.x+(smoothstep(7.48,7.98,t)*.48));
 let flush=smoothstep(.07,.87,u.y)*behind;
 let open=max(prop.z,max(u.x,flush));
 
 let sc=mix(.095,1.,open)+.17*sin(3.14159*open);
 let sway=(.4+.146*wave)*mix(1.,.63,prop.y)*(1.-d*.58);
 let downstage=smoothstep(.04,1.54,root.z)*(1.-smoothstep(10.69,10.7,t));
 let heel=1.-smoothstep(.35,1.,distance(root.xz,vec2f(2.51,.24)));
 let reduce=mix(1.,.205+.28*flush,downstage)*(1.-.67*heel*smoothstep(9.7,10.44,t));
 let rise=h*root.w*mix(1.,sc,prop.y)*reduce;
 let lean=rise*sway*(.26+h*1.2);
 let a=vec2f(cos(prop.x),sin(prop.x));
 let xz=vec2f(dot(a,pos.xz),dot(vec2f(-a.y,a.x),pos.xz))*root.w*reduce*mix(1.,sc,prop.y);
 return root.xyz+vec3f(xz.x-lean,rise-.34*lean,xz.y+.23*lean*wave);
}`,[lightField])
const shadePlant=wgslFn(`fn petals(pos:vec3f,at:vec3f,root:vec4f,prop:vec4f,tint:vec4f,eye:vec3f,t:f32,d:f32,f:f32,w:f32,b:vec3f,r:vec3f,feet:vec4f)->vec3f{
 let a=season(root.xyz,t,b);
 let h=clamp(pos.y*2.47,0.,1.);
 let grad=h*(.72+.56*prop.w);
 let speck=sin(root.x*1.57+root.z*2.1)+sin(root.x*3.2-root.z*1.8+t*3.);
 let tip=grad*.86+speck*.078;
 let lum=smoothstep(.66,.84,tip);
 let shadow=.31+.69*smoothstep(.17,.94,distance(at,r));
 let deep=mix(vec3f(.003,.009,.032),vec3f(.007,.106,.144),tip*tip);
 var dark=deep+vec3f(.033,.14,.13)*lum;
 let green=mix(vec3f(.009,.125,.093),vec3f(.246,.529,.048),tip);
 let sunny=green+vec3f(.354,.267,.038)*lum;
 var c=mix(mix(dark,vec3f(1.25,.536,.022)*(.13+tip),a.y),sunny,a.x);
 let heat=w*exp(-1.15*distance(at,b));
 if(tint.w>.5){
   var flower=tint.xyz*(.87+prop.w*.74);
   if(tint.b>.4 && tint.r>.6 && prop.w<.39){flower*=vec3f(1.17,.117,.24);}
   let lit=max(a.x,a.y);
   c=flower*mix(vec3f(.29,.34,.55),vec3f(1.22,1.1,.94),lit)+lit*vec3f(.065,.028,.014);
   c+=flower*vec3f(3.,1.8,.4)*heat;
 }
 c+=vec3f(1.84,.72,.07)*heat*(.19+grad*.74)+vec3f(1.,.6,.094)*a.z;
 c=(c+vec3f(.19,.34,.56)*f*(.19+tip))*shadow;
 c*=.36+.64*smoothstep(.32,.63,distance(at,b));
 return air(c*contact(at,b,r,feet,a.x),at,eye,d,f);
}`,[haze,lightField,shade])
function bed(species,count,x0,x1,z0,z1,near,variant){
 const grass=species==='painterly'
 const g=new T.InstancedBufferGeometry(),data=getPlantData(species,{lod:near?grass?'mid':'near':'far',variant,maturity:grass?1:.78})
 const {position,color,organ}=data.attributes,roots=[],props=[],tints=[]
 // Expand each flower about its own receptacle, preserving the stem attachment.
 if(grass){
  let len=near?6:4
  for(let i=len-2;i<organ.length;i+=len){
    for(let j of [0,1,2]){
      let k=i*3+j
      position[k]=position[k+3]=(position[k]+position[k+3])*.5+(j===1?.04:0)
    }
  }
 }
 const petals=[]
 for(let i=0;i<organ.length;i++)if(organ[i]===3)petals.push(i)
 const heads=[]
 for(const i of petals){
  let pt=v().fromArray(position,i*3),head=heads.find(j=>pt.distanceTo(j.base)<.093)
  if(!head){head={base:pt,sum:v(),ids:[]};heads.push(head)}
  head.sum.add(pt);head.ids.push(i)
 }
 for(let {sum,ids} of heads){
  sum.divideScalar(ids.length)
  for(let i of ids){
    const pt=v().fromArray(position,i*3).sub(sum)
    pt.applyAxisAngle(v(1,0,0),.56);pt.multiplyScalar(near?1.36:1.41).add(sum).toArray(position,i*3)
  }
 }
 for(let i=0;i<organ.length;i++){
   let [r,g,b]=color.subarray(i*3,i*3+3)
   if(species==='poppy'){r*=1.64;b+=r*.043}
   if(species==='cornflower'){b*=2.6;r+=b*.13;g+=b*.14}
   if(species==='chamomile'&&variant===1){b*=.09;g*=.8;r*=1.8}
   tints.push(r,g,b,organ[i]===3?1:0)
 }
 for(let j=0;j<count;j++){
   let x=mix(x0,x1,random()),z=mix(z0,z1,random())
   const trail=!grass&&near&&j<17
   if(trail){x=mix(-.21,2.86,random());z=random()<.58?-.25-random()*.32:.63+random()*.22}
   const path=s(.43,1.48,abs(z)) 
   const patch=noise(x*.62,z*.62)
   if(!near&&x>-19&&x<9&&z>-5&&z<5)continue
   let h=(.88+.85*random())*(.7+.67*patch)
   if(grass){
    h*=mix(.31,1.117,path)
   }else{
    if(!trail&&(abs(z)<.41||random()>.38+patch*.83))continue
    h*=mix(.76,1.08,path)
   }
   if(!near)h*=grass?1.12:1.48
   if(trail)h=.48+random()*.31
   if(!grass&&!trail&&z>.15&&z<5&&near)h*=.61
   if(!grass&&x>-1&&x<6&&z>-.4&&z<2.65&&!trail)h*=.52
   if(!grass&&!near)h*=.87
   roots.push(x,hills(x,z),z,h)
   props.push(TAU*random(),grass?0:1,trail?0:random()<(near?.22:.064)?1:0,random())
 }
 g.setIndex(new T.BufferAttribute(data.index,1))
 g.setAttribute('position',new T.BufferAttribute(position,3))
 g.setAttribute('tint',new T.Float32BufferAttribute(tints,4))
 for(let [name,arr] of [['anchor',roots],['prop',props]])g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(arr),4))
 g.instanceCount=roots.length/4
 const m=new T.MeshBasicNodeMaterial({side:T.DoubleSide}),root=attribute('anchor','vec4'),prop=attribute('prop','vec4')
 let pose=wind(positionGeometry,root,prop,time,day,ball)
 if(near)pose=contactPose(shared,pose,root,null,root.w.mul(.95))
 m.positionNode=pose
 m.colorNode=varying(shadePlant(positionGeometry,positionLocal,root,prop,attribute('tint','vec4'),cameraPosition,time,day,flash,wake,ball,bot,feet))
 let o=new T.Mesh(g,m);o.frustumCulled=false;scene.add(o)
}
for(let j=0;j<3;j++){
 bed('painterly',7760,-19,9,-5,5,true,j)
 bed('painterly',11500,-27,34,-21,17,false,j)
}
for(let species of ['chamomile','poppy','cornflower','oxeyeDaisy','chamomile']){
 let k=species==='chamomile'?1:0
 bed(species,386,-19,9,-5,5,true,k)
 bed(species,940,-24,33,-21,18,false,k)
}
