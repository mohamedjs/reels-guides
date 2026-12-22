import * as T from 'three/webgpu'
import {uniform,attribute,vec2,vec3,vec4,float,mix,smoothstep,length,max,min,abs,sin,cos,exp,fract,uv,varying,positionLocal,positionGeometry,normalWorld,normalLocal,positionWorld,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,wgslFn,normalize,dot,pow} from 'three/tsl'
import {V,rng,ballRaw,ball,B0,B1,DH,R,STRIKE,KICK,ARRIVE,SUN,awake,ss,pulse,K,ground,clamp,lerp} from './story.js'
import {U} from './light.js'
const ballWGSL=wgslFn(/*wgsl*/`
fn ballSkin(p:vec3f,n:vec3f,v:vec3f,time:f32,crack:f32,sunny:f32,flash:f32,day:f32)->vec3f{
  let q=p*2.05+vec3f(.37,.11,.72); let i=floor(q); let f=fract(q); var a=9.; var b=9.; var id=vec3f(0.);
  for(var x=-1;x<=1;x++){for(var y=-1;y<=1;y++){for(var z=-1;z<=1;z++){ let g=vec3f(f32(x),f32(y),f32(z)); let h=fract(sin(vec3f(dot(i+g,vec3f(127.1,311.7,74.7)),dot(i+g,vec3f(269.5,183.3,246.1)),dot(i+g,vec3f(113.5,271.9,124.6))))*43758.5453); let r=g+h*.8-f; let d=length(r); if(d<a){b=a;a=d;id=h;}else if(d<b){b=d;} }}}
  let e=b-a; let wig=.02*sin(p.x*23.+p.y*31.+p.z*17.);
  let k=smoothstep(-.02,.06,dot(n,normalize(vec3f(-.45,.75,.4)))-.05);
  let pit=smoothstep(.93,.90,length(fract(q*2.7+id*3.)-.5)*2.4);
  var stone=mix(vec3f(.085,.092,.108),vec3f(.185,.20,.225),id.x)*(1.-.10*pit);
  stone*=mix(vec3f(.26,.32,.46),vec3f(.72,.85,1.05),k)*(1.+flash*1.1);
  stone=mix(vec3f(.03,.04,.06),stone,smoothstep(.0,.07,e+wig));
  let rim=smoothstep(.62,.72,1.-max(dot(n,v),0.)); stone+=vec3f(.045,.07,.105)*rim;
  let w=.02+.10*crack+.5*sunny; let line=smoothstep(w,w*.35,e+wig);
  let fl=.5+.5*sin(time*2.1+dot(p,vec3f(7.,5.,9.))+2.*sin(time*1.3+p.y*9.));
  let hot=mix(vec3f(1.8,.65,.10),vec3f(2.4,1.5,.5),fl);
  var col=mix(stone,hot*1.25,line*smoothstep(0.,.15,crack));
  let core=mix(vec3f(1.05,.33,.035),vec3f(1.50,.86,.21),smoothstep(.15,.95,max(dot(n,v),0.)+.25*(fl-.5)));
  let plate=mix(core,core*vec3f(.70,.46,.30),smoothstep(.10,.32,e)*.55);
  return mix(col,plate,sunny);
}`)
export function createFx(scene){
  const crack=uniform(0),sunny=uniform(0),glow=uniform(0),haloSize=uniform(1)
  const m=new T.MeshBasicNodeMaterial()
  m.outputNode=vec4(ballWGSL(normalize(positionGeometry),normalize(normalWorld),normalize(cameraPosition.sub(positionWorld)),U.time,crack,sunny,U.flash,0),.06)
  const orb=new T.Mesh(new T.SphereGeometry(R,56,40),m);orb.castShadow=true;orb.frustumCulled=false;scene.add(orb)
  // glow card
  const hm=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,depthTest:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  {const c=cameraViewMatrix.mul(vec4(U.ballPos,1));hm.vertexNode=cameraProjectionMatrix.mul(c.add(vec4(positionGeometry.xy.mul(haloSize),.25,0)))
   const r=length(uv().sub(.5)).mul(2),q=uv().sub(.5),an=T.TSL.atan(q.y,q.x)
   const ray=sin(an.mul(7).add(U.time.mul(1.3))).mul(sin(an.mul(11).sub(U.time.mul(.9)))).mul(.5).add(.5)
   const f=exp(r.mul(r).mul(-14)).mul(1.1).add(exp(r.mul(-5)).mul(.42)).add(exp(r.mul(-6.5)).mul(ray).mul(.5)).mul(smoothstep(1,.55,r))
   hm.outputNode=vec4(vec3(1.0,.44,.09).mul(f).mul(glow),0)}
  const halo=new T.Mesh(new T.PlaneGeometry(1,1),hm);halo.frustumCulled=false;halo.renderOrder=1200;scene.add(halo)
  // sparks, seeds and petals. born, drift and die as a function of time only
  const r=rng(99),A=[],B=[],C=[];const push=(p,t0,v,life,size,c,drag=1.5,g=0)=>{A.push(p.x,p.y,p.z,t0);B.push(v.x,v.y,v.z,life);C.push(c[0],c[1],c[2],size*(g<0?-1:1))}
  const GOLD=[1.7,.80,.16],HOT=[2.0,1.45,.7],BLUE=[1.3,1.9,3.4]
  const b0=ballRaw(STRIKE)
  for(let i=0;i<150;i++){const a=r()*6.283,e=r()*1.5,s=1.4+r()*5.5;push(b0,STRIKE+r()*.05,V(Math.cos(a)*Math.cos(e)*s,Math.sin(e)*s+.6,Math.sin(a)*Math.cos(e)*s),.25+r()*.6,.012+.014*r(),i%3?GOLD:BLUE,1,-1)}
  for(let i=0;i<620;i++){const t=5.45+Math.pow(r(),.8)*(KICK-5.5),p=ballRaw(t),a=r()*6.283,s=.15+r()*.75;p.x+=Math.cos(a)*r()*.35;p.z+=Math.sin(a)*r()*.35;push(p,t,V(Math.cos(a)*s,.35+r()*.75,Math.sin(a)*s),.7+r()*1.5,.007+.012*r(),i%4?GOLD:HOT)}
  for(let i=0;i<170;i++){const a=r()*6.283,s=.6+r()*3.6;push(ballRaw(KICK),KICK+r()*.04,V(Math.cos(a)*s+SUN.x*3,.4+r()*3.4,Math.sin(a)*s+SUN.z*3),.3+r()*.8,.012+.014*r(),i%3?GOLD:HOT,1,-1)}
  for(let i=0;i<220;i++){const u=r(),p=ballRaw(KICK+u*.75);push(p.addScaledVector(V(r()-.5,r()-.5,r()-.5),.3+u*2.5),KICK+u*.75,V((r()-.5)*.8,-.3-r(),(r()-.5)*.8),.4+r()*.9,.012+.05*u*r()+.01,GOLD)}
  const pet=[[1.25,1.15,1.05],[1.25,.62,.72],[1.35,1.0,.35],[1.2,1.1,.9]]
  for(let i=0;i<900;i++){const a=r()*6.283,d=1.2+r()*17,p=V(B1.x-DH.x*4+Math.cos(a)*d,0,B1.z-DH.z*4+Math.sin(a)*d);p.y=ground(p.x,p.z)+.2+r()*.6;push(p,12.35+r()*2.2,V(-.7-r()*.9,.35+r()*.9,.2-r()*.7),1.8+r()*2.2,.009+r()*.014,pet[i%4])}
  const n=A.length/4,g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1));g.instanceCount=n
  g.setAttribute('born',new T.InstancedBufferAttribute(new Float32Array(A),4));g.setAttribute('vel',new T.InstancedBufferAttribute(new Float32Array(B),4));g.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(C),4))
  const pm=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  {const b=attribute('born','vec4'),v=attribute('vel','vec4'),c=attribute('tint','vec4'),age=U.time.sub(b.w),u=age.div(v.w)
   const alive=u.greaterThan(0).and(u.lessThan(1)).select(1,0),heavy=c.w.lessThan(0).select(1,0),ag=max(age,0)
   const dr=float(1).sub(exp(ag.mul(-1.6))).div(1.6),sw=vec3(sin(ag.mul(3).add(b.x.mul(9))),sin(ag.mul(2.3).add(b.z.mul(5))).mul(.5),cos(ag.mul(2.7).add(b.y.mul(9)))).mul(.06).mul(heavy.oneMinus())
   const p=b.xyz.add(v.xyz.mul(mix(ag,dr,heavy.oneMinus().mul(.8)))).add(vec3(0,-4.9,0).mul(ag.mul(ag)).mul(heavy)).add(sw.mul(min(1,ag.mul(2))))
   const size=abs(c.w).mul(smoothstep(0,.12,u)).mul(float(1).sub(u.mul(u))).mul(alive).mul(2.2)
   const spin=ag.mul(4).add(b.x.mul(20)),flat=mix(1,abs(cos(spin)).mul(.55).add(.22),tintIsPetal(c))
   const cv=cameraViewMatrix.mul(vec4(p,1));pm.vertexNode=cameraProjectionMatrix.mul(cv.add(vec4(vec2(positionGeometry.x.mul(cos(spin.mul(.3))).sub(positionGeometry.y.mul(flat).mul(sin(spin.mul(.3)))),positionGeometry.x.mul(sin(spin.mul(.3))).add(positionGeometry.y.mul(flat).mul(cos(spin.mul(.3))))).mul(size),0,0)))
   const q=length(uv().sub(.5)).mul(2),vc=varying(c),pt=varying(tintIsPetal(c)),k=smoothstep(1,mix(.1,.86,pt),q)
   pm.outputNode=vec4(vc.rgb.mul(k),k.mul(pt).mul(.95))}
  const pts=new T.Mesh(g,pm);pts.frustumCulled=false;pts.renderOrder=1190;scene.add(pts)
  return {orb,halo,update(t){
    const b=ball(t),a=awake(t);U.ballPos.value.copy(b.p);orb.position.copy(b.p);orb.quaternion.copy(b.q)
    const fly=Math.max(0,t-KICK),sc=1+fly*fly*26;orb.scale.setScalar(sc*(1+K(t,[[5.3,0],[5.5,-.06],[5.68,.12],[5.9,0]])));orb.visible=t<ARRIVE-.02
    const hum=1+.10*Math.sin(t*31)*pulse(t,4.2,4.8,5.5,5.7)
    crack.value=clamp(a*1.0*hum);sunny.value=ss(5.2,5.72,t)
    const g=(a*.9+.5*pulse(t,STRIKE,STRIKE+.03,STRIKE+.08,STRIKE+.4)+.5*pulse(t,5.5,5.66,5.8,6.4))*hum
    glow.value=t<ARRIVE?g*lerp(.9,.40,ss(5.3,5.7,t))*(1+fly*1.2):0;haloSize.value=(1.0+1.3*a)*sc*(1+.5*fly);U.ballGlow.value=t<KICK?g*1.25:g*1.25*Math.exp(-fly*2.2)
    return b}}
}
const tintIsPetal=c=>c.x.lessThan(1.36).and(c.y.greaterThan(.5)).and(c.z.lessThan(2)).select(1,0)
