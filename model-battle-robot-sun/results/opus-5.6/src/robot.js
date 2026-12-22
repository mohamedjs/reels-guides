import * as T from 'three/webgpu'
import {uniform,vec2,vec3,vec4,float,mix,smoothstep,dot,length,max,min,abs,normalize,normalWorld,normalLocal,positionLocal,positionWorld,positionGeometry,cameraPosition,output,pow,wgslFn,sin,Fn,modelWorldMatrix,cameraProjectionMatrix,cameraViewMatrix} from 'three/tsl'
import {V,K,ss,sm5,clamp,lerp,pulse,hips,yawOf,foot,ground,joyHop,STRIKE,KICK,ball,ballRaw,SUN,DH,wind,R,ARRIVE,WIN,awake,front,B1} from './story.js'
import {U} from './light.js'

export const RL={lit:uniform(0),amb:uniform(1),rimCol:uniform(new T.Color('#9cc4ff')),gold:uniform(0)}
const DAYDIR=normalize(vec3(SUN.x*.6+.55,.62,SUN.z*.25+.25))
function toon(albedo,{gloss=0,emissive=null}={}){
  const N=normalize(normalWorld),Vv=normalize(cameraPosition.sub(positionWorld))
  const kd=normalize(mix(vec3(-.55,.62,.45),DAYDIR,RL.lit))
  const k=smoothstep(-.02,.06,dot(N,kd).sub(.08)),up=N.y.mul(.5).add(.5)
  const stormS=mix(vec3(.075,.105,.175),vec3(.20,.265,.36),k).add(vec3(.03,.045,.07).mul(up))
  const dayS=mix(vec3(.44,.43,.70),vec3(1.08,1.0,.90),k).add(vec3(.10,.13,.02).mul(up.oneMinus()))
  const to=U.ballPos.sub(positionWorld),dist=length(to),bl=dot(N,to.div(dist))
  const warm=vec3(.82,.42,.13).mul(U.ballGlow).mul(smoothstep(-.12,.10,bl).mul(.62).add(smoothstep(.35,.5,bl).mul(.38)).add(.07)).mul(min(1.35,float(1.15).div(dist.mul(dist).mul(.55).add(.35))))
  const flash=vec3(.85,1.0,1.45).mul(U.flash.mul(1.5)).mul(smoothstep(-.1,.15,bl.mul(U.flash.greaterThan(.2).select(1,1)).add(N.y.mul(.4))))
  const fres=float(1).sub(max(0,dot(N,Vv)))
  const rim=smoothstep(.60,.72,fres).mul(mix(smoothstep(-.3,.3,N.y),smoothstep(-.1,.3,dot(N,U.sun)),RL.lit))
  let c=albedo.mul(mix(stormS,dayS,RL.lit).add(warm).add(flash)).add(mix(vec3(.13,.19,.29),vec3(1.0,.78,.42),RL.lit).mul(rim).mul(albedo.mul(.7).add(.3)))
  if(gloss){const h=normalize(kd.add(Vv));c=c.add(vec3(1).mul(smoothstep(.965,.975,dot(N,h))).mul(gloss).mul(RL.lit.mul(.6).add(.25)))
    const hb=normalize(to.div(dist).add(Vv));c=c.add(vec3(1.2,.75,.3).mul(smoothstep(.95,.965,dot(N,hb))).mul(gloss).mul(min(1,U.ballGlow)))}
  if(emissive)c=mix(c,emissive.rgb,emissive.a)
  return vec4(c,.04)
}
const mat=(hex,o)=>{const m=new T.MeshBasicNodeMaterial(),c=new T.Color(hex);m.outputNode=toon(vec3(c.r,c.g,c.b),o);return m}
const inkMat=new T.MeshBasicNodeMaterial({side:T.BackSide})
{const wp=modelWorldMatrix.mul(vec4(positionLocal,1)).xyz,d=length(cameraPosition.sub(wp))
 inkMat.vertexNode=cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(wp.add(normalize(normalWorld).mul(d.mul(.00155).add(.0012))),1))
 inkMat.outputNode=vec4(mix(vec3(.010,.016,.034),vec3(.105,.055,.11),RL.lit).add(vec3(.20,.09,.02).mul(min(1,U.ballGlow).mul(.6))),.04)}
const faceWGSL=wgslFn(/*wgsl*/`
fn face(q:vec3f,a:vec4f,b:vec4f,c:vec4f,time:f32)->vec4f{
  // a: open, joy, lid, size   b: lookx, looky, smile, mouthOpen   c: warm, tremble, brow, _
  if(q.z<.0){return vec4f(0.);}
  let p=q.xy/max(.35,q.z*.55+.45);
  let vp=(p-vec2f(0.,-.03))/vec2f(.80,.60);
  let sq=pow(pow(abs(vp.x),3.2)+pow(abs(vp.y),3.2),1./3.2);
  let visor=smoothstep(1.,.985,sq); let edge=smoothstep(1.07,1.055,sq);
  if(edge<=0.){return vec4f(0.);}
  var col=mix(vec3f(.05,.06,.09),mix(vec3f(.010,.022,.050),vec3f(.030,.062,.115),smoothstep(-.8,.9,vp.y)),visor);
  let gl=smoothstep(.02,.0,abs(vp.x*.8+vp.y-.98)-.055)*visor*.10; col+=vec3f(.5,.7,1.)*gl;
  let glow=mix(vec3f(.42,1.45,1.55),vec3f(1.7,1.15,.42),c.x);
  var m=0.; var halo=0.;
  for(var i=0;i<2;i++){
    let s=f32(i)*2.-1.;
    let e=p-vec2f(s*.315+b.x*.13+c.y*sin(time*70.)*.006,.045+b.y*.12);
    let w=.105*a.w; let h=.185*a.w*max(a.x,.06);
    let el=length(e/vec2f(w,h));
    var eye=smoothstep(1.06,.98,el);
    eye*=smoothstep(-.012,.012,(h*(1.02-1.25*a.z)-e.y-e.x*s*-.55*a.z*1.4)+ (1.-a.z)*h);
    let sp=length((e-vec2f(-.032,.45*h))/vec2f(.030,.042)); eye*=1.-.55*smoothstep(1.1,.9,sp)*step(.5,a.x);
    let je=e-vec2f(0.,-.02); let arcy=je.y-(.085-je.x*je.x*7.5); 
    let arc=smoothstep(.040,.030,abs(arcy))*smoothstep(.135,.122,abs(je.x));
    m=max(m,mix(eye,arc,a.y)); halo+=exp(-max(el-1.,0.)*2.6);
    let br=e-vec2f(0.,.27+.05*c.z); m=max(m,step(.05,abs(c.z))*smoothstep(.024,.014,abs(br.y+br.x*s*.45*c.z))*smoothstep(.12,.105,abs(br.x))*.9);
  }
  let mp=p-vec2f(b.x*.10,-.245+b.y*.09); let mw=.105+.05*b.w;
  let cy=mp.y-(mp.x*mp.x*6.5-.030)*b.z;
  let line=smoothstep(.022,.013,abs(cy))*smoothstep(mw,mw-.014,abs(mp.x));
  let dd=length((mp-vec2f(0.,.03))/vec2f(mw,.02+.16*b.w)); let D=smoothstep(1.05,.97,dd)*smoothstep(.045,.03,mp.y*max(b.z,0.));
  m=max(m,mix(line,D,smoothstep(.15,.3,b.w)));
  col+=glow*halo*.055*visor; col=mix(col,glow*1.25,m*visor);
  return vec4f(col,edge);
}`)
export function createRobot(scene){
  const g=new T.Group();scene.add(g)
  const CREAM='#f6eede',CORAL='#f2552c',INK='#2c3850',TEAL='#2f9aa0'
  const M={cream:mat(CREAM,{gloss:.55}),coral:mat(CORAL,{gloss:.3}),ink:mat(INK,{gloss:.15}),teal:mat(TEAL,{gloss:.4}),bulb:mat('#ffb347',{emissive:vec4(2.2,1.15,.35,uniform(1).mul(.85))})}
  const F={a:uniform(new T.Vector4(1,0,0,1)),b:uniform(new T.Vector4()),c:uniform(new T.Vector4())}
  M.head=new T.MeshBasicNodeMaterial()
  {const c=new T.Color(CREAM),q=normalize(positionGeometry)
   const f=faceWGSL(q,F.a,F.b,F.c,U.time)
   const seam=smoothstep(.022,.012,abs(q.y.sub(.62))).mul(.35),cap=smoothstep(.615,.625,q.y)
   M.head.outputNode=toon(mix(mix(vec3(c.r,c.g,c.b),vec3(new T.Color(CORAL).r,new T.Color(CORAL).g,new T.Color(CORAL).b),cap),vec3(.2,.16,.16),seam),{gloss:.55,emissive:f})}
  M.body=new T.MeshBasicNodeMaterial()
  {const c=new T.Color(CREAM),q=normalize(positionGeometry),k=new T.Color(CORAL),t=new T.Color(TEAL)
   const band=smoothstep(.10,.09,abs(q.y.add(.30))),belly=smoothstep(.36,.345,length(q.xy.sub(vec2(0,.22)))).mul(smoothstep(0,.1,q.z)),ring=smoothstep(.27,.258,length(q.xy.sub(vec2(0,.22)))).mul(smoothstep(0,.1,q.z))
   let a=mix(vec3(c.r,c.g,c.b),vec3(k.r,k.g,k.b),band);a=mix(a,vec3(.13,.17,.26),belly);a=mix(a,vec3(t.r,t.g,t.b).mul(1.1),ring)
   M.body.outputNode=toon(a,{gloss:.4})}
  const parts=[]
  const mesh=(geo,m,ink=true)=>{const o=new T.Mesh(geo,m);o.matrixAutoUpdate=false;o.castShadow=true;o.frustumCulled=false;g.add(o);if(ink){const i=new T.Mesh(geo,inkMat);i.matrixAutoUpdate=false;i.frustumCulled=false;g.add(i);o.userData.ink=i}parts.push(o);return o}
  const set=(o,m)=>{o.matrix.copy(m);if(o.userData.ink)o.userData.ink.matrix.copy(m)}
  const sph=new T.SphereGeometry(1,56,40)
  const headG=sph,bodyG=sph
  const head=mesh(headG,M.head),body=mesh(bodyG,M.body),neck=mesh(new T.CylinderGeometry(.075,.09,.1,24),M.ink)
  const earG=new T.CapsuleGeometry(.062,.035,8,28),ears=[mesh(earG,M.teal),mesh(earG,M.teal)]
  const limb=new T.CylinderGeometry(1,1,1,18,1),ball1=new T.SphereGeometry(1,24,18)
  const mk=()=>({up:mesh(limb,M.ink),lo:mesh(limb,M.ink),j:mesh(ball1,M.ink)})
  const legs={L:mk(),R:mk()},arms={L:mk(),R:mk()}
  const bootG=(()=>{const b=new T.SphereGeometry(1,36,24),p=b.attributes.position;for(let i=0;i<p.count;i++){let y=p.getY(i),z=p.getZ(i);if(y<-.55)y=-.55;p.setXYZ(i,p.getX(i),y,z+(z>0?.18*z:0))}b.computeVertexNormals();return b})()
  const boots={L:mesh(bootG,M.coral),R:mesh(bootG,M.coral)},hands={L:mesh(ball1,M.cream),R:mesh(ball1,M.cream)},thumbs={L:mesh(ball1,M.cream),R:mesh(ball1,M.cream)}
  const shoulders={L:mesh(ball1,M.coral),R:mesh(ball1,M.coral)}
  const ant=[mesh(limb,M.ink),mesh(limb,M.ink)],bulb=mesh(ball1,M.bulb)
  const scarfRing=mesh(new T.TorusGeometry(.125,.045,14,36),M.coral)
  const SN=12,sg=new T.BufferGeometry(),sp=new Float32Array(SN*4*3),sn=new Float32Array(SN*4*3),si=[]
  for(let i=0;i<SN-1;i++)for(let k=0;k<4;k++){const a=i*4+k,b=i*4+(k+1)%4;si.push(a,b,a+4,b,b+4,a+4)}
  si.push((SN-1)*4,(SN-1)*4+1,(SN-1)*4+2,(SN-1)*4,(SN-1)*4+2,(SN-1)*4+3)
  sg.setAttribute('position',new T.BufferAttribute(sp,3));sg.setAttribute('normal',new T.BufferAttribute(sn,3));sg.setIndex(si)
  const sm=mat(CORAL,{});sm.side=T.DoubleSide;const scarf=mesh(sg,sm)
  const m4=(p,q,s)=>new T.Matrix4().compose(p,q,s),Qi=new T.Quaternion(),Y=V(0,1,0)
  const seg=(o,a,b,r0)=>{const d=b.clone().sub(a),l=Math.max(1e-4,d.length());set(o,m4(a.clone().addScaledVector(d,.5),new T.Quaternion().setFromUnitVectors(Y,d.multiplyScalar(1/l)),V(r0,l,r0)))}
  function ik(a,c,l1,l2,pole){const d=c.clone().sub(a);let L=d.length();const f=L>(l1+l2)*.995?L/((l1+l2)*.995):1;l1*=f;l2*=f;d.multiplyScalar(1/L)
    const x=(l1*l1-l2*l2+L*L)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-x*x)),p=pole.clone().addScaledVector(d,-pole.dot(d)).normalize();return a.clone().addScaledVector(d,x).addScaledVector(p,h)}
  const e3=(x,y,z,o='YXZ')=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,o))
  // --- pose
  const RUN=t=>Math.max(1-ss(3.52,3.60,t),0),TROT=t=>pulse(t,6.4,6.7,8.05,8.35),RUSH=t=>pulse(t,9.42,9.6,9.98,10.1)
  function phase(t){if(t<4)return{T:.25,t0:-1,st:.36};if(t<9)return{T:.24,t0:6.55,st:.42};return{T:.152,t0:9.56,st:.36}}
  function base(t){
    const wr=RUN(t),wt=TROT(t),wk=RUSH(t),w=wr+wt+wk,ph=phase(t),u=(t-ph.t0-ph.st*ph.T)/ph.T,b=Math.cos(2*Math.PI*u)
    const p=hips(t),yaw=yawOf(t)
    let h=.285
    h+=-(.040*wr+.024*wt+.03*wk)*b+.018*wr
    h+=K(t,[[3.52,0],[3.60,-.035],[3.76,.17],[3.95,-.06],[4.03,-.095],[4.22,-.01],[4.9,-.055],[5.2,-.02],[5.45,-.075],[5.9,-.05],[6.2,.0],[8.3,0],[8.45,-.02],[8.7,0],[9.18,0],[9.36,-.085],[9.55,-.01],[10.02,-.045],[10.2,.02],[10.32,.045],[10.62,-.0],[10.86,-.055],[11.1,0],[11.4,.0],[11.62,-.02],[12.54,-.0],[12.61,-.07],[12.7,.015],[12.96,-.07],[13.05,-.05],[13.12,.015],[13.4,-.08],[13.62,0]])
    if(t>5.55&&t<6.05){const q=(t-5.62)/.3;if(q>0&&q<1)h+=.05*q*(1-q)*4*.6}
    h+=joyHop(t)+.006*Math.sin(t*3.1)*(1-w)
    // pitch: + leans forward
    let pitch=.24*wr+.15*wt+.34*wk+.035*w*Math.sin(2*Math.PI*u+.6)
    pitch+=K(t,[[3.5,0],[3.58,-.30],[3.8,-.34],[3.98,-.12],[4.12,-.34],[4.5,-.20],[5.0,.02],[5.4,.24],[5.6,.26],[5.7,.02],[6.1,.05],[6.3,0],[8.2,0],[8.42,.14],[8.55,.10],[8.78,-.14],[9.1,-.05],[9.34,.30],[9.5,.12],[9.98,-.05],[10.1,-.22],[10.2,-.30],[10.34,-.46],[10.6,-.25],[10.86,-.04],[11.2,-.16],[12,-.17],[15,-.15]])
    const roll=(.075*wr+.05*wt+.05*wk)*Math.sin(Math.PI*u)+K(t,[[3.98,0],[4.1,.18],[4.28,-.14],[4.5,.05],[4.7,0],[12.9,0],[13.7,.05],[14.2,-.04],[14.7,.05],[15.2,-.04]])
    const twist=(.22*wr+.12*wt+.2*wk)*Math.sin(Math.PI*u)+K(t,[[10.0,0],[10.09,-.35],[10.2,.1],[10.32,.42],[10.7,.1],[11,0]])
    const sq=1+(.055*wr+.03*wt+.05*wk)*-b+K(t,[[3.52,0],[3.6,-.08],[3.74,.10],[3.96,0],[4.03,-.12],[4.2,.03],[4.35,0],[9.2,0],[9.36,-.10],[9.5,.05],[9.6,0],[10.1,-.05],[10.24,.09],[10.5,0],[10.86,-.07],[11.1,0],[12.5,0],[12.61,-.09],[12.72,.08],[12.95,-.09],[13.06,-.05],[13.15,.08],[13.4,-.09],[13.65,0]])
    const hp=V(p.x,ground(p.x,p.z)+h,p.z)
    return {hp,yaw,pitch,roll,twist,sq,u,wr,wt,wk,w,b,q:e3(pitch,yaw+twist*.5,roll)}
  }
  const neckAt=t=>{const o=base(t);return V(0,.30*o.sq,-.02).applyQuaternion(o.q).add(o.hp)}
  function look(t,headPos,yaw){ // head yaw/pitch towards what matters
    const b=ballRaw(Math.min(t,KICK+.9)),d=(t>KICK+.75?SUN.clone():b.sub(headPos)).normalize()
    const y=Math.atan2(d.x,d.z)-yaw,yy=Math.atan2(Math.sin(y),Math.cos(y)),pp=-Math.asin(d.y)
    const sky=K(t,[[8.40,0],[8.62,1],[8.98,1],[9.12,0]])
    let P=lerp(clamp(pp,-.62,.55),-.55,sky),Yy=clamp(yy,-.9,.9)*(1-sky*.6)
    const joy=pulse(t,1.0,1.3,2.0,2.3);P=lerp(P,-.12,joy)*(t<3.4?lerp(.45,1,ss(3.2,3.5,t)):1);
    return {P,Y:Yy*(t<3.4?.5:1)}
  }
  function pose(t){
    const o=base(t),S=o.sq,iS=1/Math.sqrt(S)
    const tm=m4(o.hp,o.q,V(1,1,1)),P=v=>v.applyMatrix4(tm)
    set(body,m4(P(V(0,.115*S,0)),o.q,V(.195*iS,.185*S,.18*iS)))
    const nk=P(V(0,.29*S,0));set(neck,m4(nk,o.q,V(1,1,1)))
    // head follows a beat behind the body
    const lag=base(t-.05),hq0=e3(lag.pitch*.35,o.yaw+o.twist*-.25,-o.roll*.6)
    const hc0=P(V(0,.50*S,.015)),lk=look(t-.03,hc0,o.yaw)
    const tilt=K(t,[[4.6,0],[5.2,.20],[5.6,.12],[6.2,0],[8.1,0],[8.35,.10],[8.7,0],[11.2,0],[11.6,-.1],[12.4,0]])+.05*o.w*Math.sin(Math.PI*o.u)
    const hq=hq0.multiply(e3(lk.P-o.pitch*.15,lk.Y,tilt))
    const hop=-(lag.b-o.b)*.0
    const hc=nk.clone().add(V(0,.215*(1+(S-1)*.7),.012).applyQuaternion(hq.clone().slerp(o.q,.5)))
    const HS=V(.292*(2-S)*.5+.146,.248*(.5+S*.5),.268);set(head,m4(hc,hq,HS))
    const HM=m4(hc,hq,V(1,1,1)),HP=v=>v.applyMatrix4(HM)
    ears.forEach((e,i)=>set(e,m4(HP(V((i?1:-1)*.285,.005,-.01)),hq.clone().multiply(e3(0,0,Math.PI/2)),V(1,1,1))))
    // antenna whips on lagged head motion
    const n0=neckAt(t),n1=neckAt(t-.07),n2=neckAt(t-.14),acc=n1.clone().multiplyScalar(2).sub(n0).sub(n2).multiplyScalar(1.6).add(n1.clone().sub(n0).multiplyScalar(.28))
    const wd=wind(t),wv=V(wd.x,0,wd.z);acc.addScaledVector(wv,.022).clampLength(0,.11)
    const a0=HP(V(.02,.235,-.01)),a1=HP(V(.03,.32,-.03)).addScaledVector(acc,.45),a2=HP(V(.035,.405,-.05)).addScaledVector(acc,1.25)
    seg(ant[0],a0,a1,.011);seg(ant[1],a1,a2,.009);set(bulb,m4(a2,Qi,V(.034,.034,.034)))
    // legs
    const fw=V(0,0,1).applyQuaternion(e3(0,o.yaw,0)),rt=V(1,0,0).applyQuaternion(e3(0,o.yaw,0))
    for(const s of ['L','R']){const f=foot(s,t),sg0=s==='L'?1:-1,hip=P(V(.082*sg0,-.005,0)),fq=e3(f.pitch,f.yaw,0),ank=f.p.clone().add(V(0,.035,-.02).applyQuaternion(fq))
      const kn=ik(hip,ank,.150,.150,fw.clone().addScaledVector(rt,.25*sg0));seg(legs[s].up,hip,kn,.036);seg(legs[s].lo,kn,ank,.032);set(legs[s].j,m4(kn,Qi,V(.040,.040,.040)))
      set(boots[s],m4(f.p.clone().add(V(0,0,.028).applyQuaternion(fq)),fq,V(.078,.080,.112)))}
    // arms: hand targets in body space (x out, y up, z forward) from the shoulder
    const sw=Math.sin(Math.PI*o.u),joy=pulse(t,.95,1.25,2.05,2.4)+.0
    for(const s of ['L','R']){const k=s==='L'?1:-1,a=k*sw*(o.w>.001?1:0)
      // run swing: opposite to the leg on this side
      const run=V(.13+.03*Math.abs(a),-.09+.07*a,.17*a+.03)
      const wing=V(.25,.13+.05*Math.sin(t*9+k),-.05+.03*a)
      const idle=V(.10+.006*Math.sin(t*2.2),-.215,.02)
      let h=idle.clone().lerp(run,clamp(o.w)).lerp(wing,joy)
      const mix1=(tg,w)=>h.lerp(tg,clamp(w))
      mix1(V(.23,.16+.03*Math.sin(t*26+k),.10),pulse(t,3.53,3.62,3.98,4.1))                       // startle
      const wm=t*21+(k>0?0:Math.PI);mix1(V(.22,.05+.17*Math.sin(wm),.17*Math.cos(wm)),pulse(t,3.95,4.05,4.36,4.62)) // windmill
      mix1(V(.06,.02,.21),pulse(t,4.6,4.9,5.45,5.62))                                              // hands gathered, unsure
      mix1(V(.19,.15,.12),pulse(t,5.58,5.72,6.05,6.4))                                            // oh!
      mix1(V(.17,-.05,.10+.03*k),pulse(t,8.86,9.1,9.4,9.55))                                       // brace
      mix1(V(.19,-.03,-.13),pulse(t,9.9,10.04,10.08,10.16)*(k>0?0:1));mix1(V(.27,.08,.10*-k),pulse(t,10.04,10.16,10.42,10.8)) // balance
      mix1(V(.23,.20,.03),pulse(t,11.35,11.7,12.0,12.4))
      mix1(V(.17,.25,.02),pulse(t,12.55,12.68,13.25,13.5))
      if(k<0)mix1(V(.245+.115*Math.sin((t-13.3)*7.6),.285-.035*Math.cos((t-13.3)*15.2),.03),ss(13.3,13.62,t))
      else mix1(V(.13,-.14,-.02),ss(13.35,13.8,t))
      const sh=P(V(.180*k,.205*S,0)),hand=P(V(.180*k+h.x*k,.205*S+h.y,h.z))
      const el=ik(sh,hand,.135,.135,V(.5*k,-.55,-.75).applyQuaternion(o.q));seg(arms[s].up,sh,el,.028);seg(arms[s].lo,el,hand,.027);set(arms[s].j,m4(el,Qi,V(.031,.031,.031)))
      set(shoulders[s],m4(sh,o.q,V(.05,.05,.05)))
      const dirH=hand.clone().sub(el).normalize(),hqn=new T.Quaternion().setFromUnitVectors(Y,dirH);set(hands[s],m4(hand.clone().addScaledVector(dirH,.028),hqn,V(.056,.062,.050)))
      set(thumbs[s],m4(hand.clone().addScaledVector(dirH,.03).add(V(-.044*k,.012,.028).applyQuaternion(o.q)),Qi,V(.021,.021,.021)))}
    // scarf: each link sits where the neck was a moment ago, blown by the wind
    set(scarfRing,m4(P(V(0,.305*S,0)),o.q.clone().multiply(e3(Math.PI/2+.12,0,0)),V(1.05,1,1.0)))
    const pts=[],DT=.030,LEN=.052
    const ws=lerp(1,.55,ss(12,13,t))
    for(let i=0;i<SN;i++){const s=i*DT,n=neckAt(t-s),k=i/(SN-1)
      const back=V(-.03,.012,-.125).applyQuaternion(e3(0,o.yaw,0));n.add(back)
      const wdi=wind(t-s*.5);n.x+=wdi.x*s*2.1;n.z+=wdi.z*s*2.1;const calm=1-clamp((ws-.55)/.45);n.y-=calm*s*.95;n.addScaledVector(V(.35,0,-1).applyQuaternion(e3(0,o.yaw,0)),calm*s*.55*(1+.35*Math.sin(t*3.1-i*.35)));n.y+=-.50*s*s*6*(1.2-ws*.55)+ws*(.055*k*Math.sin(t*17-i*.95)+.02*Math.sin(t*9.1-i*.5));n.z+=ws*.05*k*Math.sin(t*13.3-i*.8+1);pts.push(n)}
    for(let i=1;i<SN;i++){const d=pts[i].clone().sub(pts[i-1]);if(d.lengthSq()<1e-7)d.set(-1,-.4,.1);d.setLength(LEN);pts[i].copy(pts[i-1]).add(d);const gy=ground(pts[i].x,pts[i].z)+.05;if(pts[i].y<gy)pts[i].y=gy}
    for(let i=0;i<SN;i++){const d=pts[Math.min(SN-1,i+1)].clone().sub(pts[Math.max(0,i-1)]).normalize(),sd=d.clone().cross(V(.25*Math.sin(i*.6+t*8),1,.3)).normalize(),wide=sd.clone().cross(d).normalize()
      const w=.036+.030*(i/(SN-1)),th=.009;[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([a,b],k)=>{const q=pts[i].clone().addScaledVector(wide,a*w).addScaledVector(sd,b*th);sp.set([q.x,q.y,q.z],(i*4+k)*3);const n=sd.clone().multiplyScalar(b).addScaledVector(wide,a*.35).normalize();sn.set([n.x,n.y,n.z],(i*4+k)*3)})}
    sg.attributes.position.needsUpdate=sg.attributes.normal.needsUpdate=true
    // expression
    const blink=[.55,2.55,5.12,7.35,8.32,12.1,14.35].reduce((m,b)=>Math.max(m,pulse(t,b,b+.05,b+.07,b+.14)),0)
    const joyE=Math.max(pulse(t,.98,1.05,2.12,2.2),pulse(t,6.75,6.82,7.7,7.78),pulse(t,12.62,12.7,99,100)*.999,pulse(t,-1,-.9,.40,.46)*0)
    const open=K(t,[[0,1],[3.5,1],[3.54,1.28],[4.4,1.2],[4.7,.78],[5.3,.95],[5.55,1.25],[6.2,1.12],[8.4,1.0],[8.62,1.22],[8.95,1.1],[9.05,.95],[10.2,.95],[10.4,1.25],[11.5,1.2]])*(1-blink*(1-joyE))
    F.a.value.set(open,joyE,K(t,[[4.6,0],[4.85,.18],[5.4,.0],[8.9,0],[9.02,.62],[10.15,.65],[10.3,0]]),K(t,[[3.5,1],[3.55,1.12],[4.4,1.08],[4.8,1.0],[5.55,1.14],[6.3,1.04]]))
    const lyy=K(t,[[0,-.25],[3.4,-.4],[3.6,-.1],[5,-.35],[8.2,-.6],[8.42,-.5],[8.55,.75],[8.95,.7],[9.1,0],[10.1,-.4],[10.4,.6],[15,.55]])
    F.b.value.set(clamp(lk.Y*.35,-.5,.5),lyy,K(t,[[0,1],[3.5,1],[3.55,-.5],[4.3,-.7],[5.0,-.15],[5.6,.9],[8.3,.9],[8.5,.35],[8.95,.4],[9.05,.7],[10.2,.4],[10.5,1]]),
      Math.max(pulse(t,-1,-.9,3.45,3.52)*(.62+.25*Math.max(0,o.b)),pulse(t,3.52,3.57,4.35,4.6)*.45,pulse(t,5.56,5.66,7.9,8.2)*.75,pulse(t,8.5,8.6,8.85,8.98)*.38,pulse(t,10.22,10.3,99,100)*.8))
    F.c.value.set(K(t,[[5.4,0],[6.2,.0]]),pulse(t,3.52,3.6,4.5,4.9),K(t,[[3.5,0],[3.56,.9],[4.5,.9],[4.8,.55],[5.4,.7],[5.7,0],[8.9,0],[9.02,-.95],[10.15,-.95],[10.3,0]]),0)
    return {hp:o.hp,head:hc,yaw:o.yaw}
  }
  return {group:g,pose,parts,neckAt,base}
}
