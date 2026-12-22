// The whole film as pure functions of time. No clocks, no randomness.
import * as T from 'three/webgpu'
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
export const lerp=(a,b,t)=>a+(b-a)*t
export const ss=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
export const sm5=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*t*(t*(6*t-15)+10)}
export const pulse=(t,a,b,c,d)=>ss(a,b,t)*(1-ss(c,d,t))
// keyed track, smooth between keys
export function K(t,k){
  if(t<=k[0][0])return k[0][1]
  for(let i=1;i<k.length;i++)if(t<k[i][0])return lerp(k[i-1][1],k[i][1],ss(k[i-1][0],k[i][0],t))
  return k[k.length-1][1]
}
export function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const hash2=(x,y)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296}
export function vnoise(x,y){const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v)
  return lerp(lerp(hash2(i,j),hash2(i+1,j),u),lerp(hash2(i,j+1),hash2(i+1,j+1),u),v)}

export const SUN=V(.27,.40,-.88).normalize()
export const DH=V(SUN.x,0,SUN.z).normalize()      // kick heading
export const R=.2                                 // ball radius
export const STRIKE=3.5,KICK=10.2,ARRIVE=11.25
export const B1=V(4.6,0,-1.6)

export function ground(x,z){
  const g=-(z+1.6),r=Math.hypot(x-4,z)
  let h=.05*Math.sin(x*.7+1)*Math.cos(z*.6)+.03*Math.sin(x*1.3-z)
  h+=r>9?(.6*(vnoise(x*.06+9,z*.06)-.5))*ss(9,26,r):0
  if(g>12)h-=11*ss(12,110,g)
  if(z>4)h+=1.1*ss(4,17,z)
  if(r>90){
    const a=ss(90,420,r),b=ss(380,1100,r)
    h+=a*(34*vnoise(x*.0062+3.1,z*.0062+7)+10*vnoise(x*.02,z*.02))+b*(150*Math.pow(vnoise(x*.0021+1.7,z*.0021+4),1.6)+34*vnoise(x*.008,z*.008))
  }
  return h
}
// ---------- the run
const V0=2.4,STEP=.25
export const runX=t=>V0*(t-3.55)
const weave=x=>.2*Math.sin(x*.62+.4)
export const WIN=.36*2*STEP                       // stance seconds
const lat=.085
// Curve the newborn sun rolls along, from B0 to B1.
const D0=.478,KP=.5,K0=.15
const lead=t=>{ // ball distance ahead of the hips
  if(t<3.15){const u=((t-K0)%KP+KP)%KP/KP;return D0+4*.21*u*(1-u)}
  const u=(t-3.15)/.5;return D0+4*.30*u*(1-u)*1.0
}
const bxRun=t=>runX(t)+lead(t)
const B0x=bxRun(STRIKE)
export const B0=V(B0x,0,weave(B0x))
const curve=new T.CubicBezierCurve3(B0.clone(),V(2.5,0,1.5),B1.clone().addScaledVector(DH,-2.0),B1.clone())
curve.arcLengthDivisions=400
export const curveLen=curve.getLength()
const curveAt=s=>curve.getPointAt(clamp(s/curveLen))
export const RB0=runX(3.62),RB1=RB0-.68          // hop start and landing
// ---------- ball
const flight=t=>{const u=t-KICK;return 8*u+42*u*u+330*u*u*u}
export function ballRaw(t){
  let p
  if(t<STRIKE){const x=bxRun(t);p=V(x,0,weave(x))}
  else if(t<6.0)p=B0.clone()
  else if(t<KICK)p=curveAt(curveLen*(.55*ss(6.0,7.9,t)+.45*sm5(6.15,8.35,t)))
  else return B1.clone().setY(ground(B1.x,B1.z)+R).addScaledVector(SUN,flight(t))
  p.y=ground(p.x,p.z)+R
  if(t>4.2&&t<6.0){ // hum, then a small wake-up bounce
    const k=ss(4.2,4.8,t)*(1-ss(5.45,5.6,t))
    p.x+=.010*k*Math.sin(t*97);p.z+=.010*k*Math.sin(t*83+1)
    if(t>5.55&&t<5.95){const u=(t-5.55)/.4;p.y+=.95*u*(1-u)}
  }
  if(t<3.2){const u=((t-K0)%KP+KP)%KP/KP;p.y+=.05*Math.max(0,Math.sin(Math.min(1,u*2.2)*Math.PI))}
  return p
}
const BN=120,rollT=[]
{let q=new T.Quaternion(.2,.1,.3,.9).normalize(),prev=ballRaw(0);rollT.push(q.clone())
 const up=V(0,1,0)
 for(let i=1;i<=15*BN+2;i++){const p=ballRaw(i/BN),d=p.clone().sub(prev);
  const fly=i/BN>KICK;const h=V(d.x,0,d.z),l=h.length()
  if(l>1e-6&&!(i/BN>4.2&&i/BN<6)){const ax=up.clone().cross(h.divideScalar(l));q=new T.Quaternion().setFromAxisAngle(ax,fly?.16:l/R).multiply(q)}
  rollT.push(q.clone());prev=p}}
export function ball(t){
  const f=clamp(t*BN,0,15*BN),i=Math.floor(f)
  return {p:ballRaw(t),q:rollT[i].clone().slerp(rollT[i+1],f-i)}
}
// ---------- robot travel
// before 3.62 run; 3.62-3.95 hop back; 5.1 step in; 6.35.. follow; back up; run up; kick
const R2=V(RB1+.22,0,weave(RB1)),toB=B0.clone().sub(R2)
const gap=toB.length(),travel=gap+curveLen-.95
const follow=s=>s<gap?R2.clone().lerp(B0,s/gap):curveAt(s-gap)
const sF=t=>travel*sm5(6.25,8.35,t)*.35+travel*ss(6.25,8.3,t)*.65
export const BACK=2.35
export function hips(t){
  let x
  if(t<3.62){x=runX(t);return V(x,0,weave(x))}
  if(t<3.95){x=lerp(RB0,RB1,1-Math.pow(1-(t-3.62)/.33,1.5));return V(x,0,weave(RB0)*(1-(t-3.62)/.33)+weave(RB1)*(t-3.62)/.33)}
  if(t<6.25){const u=ss(5.05,5.4,t),w=ss(3.95,4.2,t)*(1-u);return V(lerp(RB1,R2.x,u)-.10*w,0,weave(RB1))}
  if(t<8.7)return follow(sF(t))
  if(t<9.3)return B1.clone().addScaledVector(DH,-lerp(.95,BACK,ss(8.7,9.22,t)))
  if(t<10.1){const u=(t-9.38)/.72;return B1.clone().addScaledVector(DH,-lerp(BACK,.40,u<=0?0:u*u*(1.55-.55*u)))}
  return B1.clone().addScaledVector(DH,K(t,[[10.1,-.40],[10.2,-.30],[10.45,-.12],[10.8,.02]]))
}
export function yawOf(t){
  const fw=p=>Math.atan2(p.x,p.z)
  if(t<6.25){const a=hips(Math.min(t,3.55)-.08),b=hips(Math.min(t,3.55)+.05);const run=fw(b.sub(a));return run}
  if(t<8.7){const T0=Math.min(t,8.0),a=hips(T0-.03).lerp(R2,T0<6.35?1:0),b=ball(T0).p;b.y=0;a.y=0;return lerp(fw(toB),fw(b.sub(hips(T0))),ss(6.25,6.5,t))}
  return fw(DH)
}
const place=(p,yaw,side,fwd=0)=>V(p.x+Math.cos(yaw)*lat*side+Math.sin(yaw)*fwd,0,p.z-Math.sin(yaw)*lat*side+Math.cos(yaw)*fwd)
// ---------- foot plants. side +1 = left of travel
export const plants={L:[],R:[]}
function add(side,t0,t1,p,yaw,H=.15,toe=.8){plants[side].push({t0,t1,x:p.x,z:p.z,yaw,H,toe})}
function gait(tA,tB,T,first,H,st=.36){
  let k=0
  for(let t=tA;t<tB-1e-6;t+=T,k++){const side=(k+first)%2?'R':'L',w=st*2*T,m=t+w/2
    const y=yawOf(m);add(side,t,t+w,place(hips(m),y,side==='L'?1:-1),y,H)}
}
gait(-1,3.45,STEP,0,.17)                           // left at -1, -.5, 0 ; right at .25,.75
{const y=yawOf(4),p=hips(3.95),q=hips(5.6)
 // recoil: both feet leave together, land, stagger, step back in
 add('L',3.5,3.64,place(V(RB0-.05,0,weave(RB0)),y,1),y,.17)
 add('L',3.93,4.10,place(p,y,1.2,.10),y,.22,.2);add('R',3.96,4.22,place(p,y,-1.3,.02),y,.2,.2)
 add('L',4.26,5.08,place(p,y,1.35,-.20),y,.1);add('R',4.40,5.24,place(p,y,-1.35,-.02),y,.08)
 add('L',5.24,6.28,place(q,y,1.1,.05),y,.09);add('R',5.42,6.42,place(q,y,-1.1,-.04),y,.08)}
gait(6.55,8.25,.24,0,.12,.42)
{const y=yawOf(9),c=hips(8.6)
 add('L',8.36,8.72,place(c,y,1.1),y,.08);add('R',8.44,8.84,place(c,y,-1.1),y,.08)
 const b=d=>B1.clone().addScaledVector(DH,-d)
 add('L',8.88,9.02,place(b(1.55),y,1.1),y,.08);add('R',9.0,9.14,place(b(1.95),y,-1.1),y,.08)
 add('L',9.14,9.40,place(b(BACK-.12),y,1.2),y,.08);add('R',9.26,9.52,place(b(BACK+.10),y,-1.2),y,.07)
 for(const [s,t,w] of [['L',9.56,.12],['R',9.72,.11],['L',9.87,.10],['R',9.985,.075]])add(s,t,t+w,place(hips(t+w/2),y,s==='L'?1:-1),y,.17)
 add('L',10.09,10.52,place(b(.10),y,2.2),y,.17)        // plant foot beside the ball
 add('R',10.80,99,place(b(-.06),y,-1.15,.03),y,.3,.1);add('L',10.70,99,place(b(-.02),y,1.15,-.02),y,.08)
}
const hopT=[[12.75,.16],[13.35,.0]]
export const joyHop=t=>{let h=0;for(const a of [12.62,13.05]){const u=(t-a)/.34;if(u>0&&u<1)h=Math.max(h,.62*u*(1-u))}return h}
for(const s of ['L','R'])plants[s].sort((a,b)=>a.t0-b.t0)
const AN=.055
export function foot(side,t){
  const L=plants[side];let i=0;while(i+1<L.length&&L[i+1].t0<=t)i++
  const a=L[i],b=L[Math.min(i+1,L.length-1)]
  let x=a.x,z=a.z,yaw=a.yaw,pitch=0,lift=0,down=true
  if(t>a.t1&&b!==a){
    const u=clamp((t-a.t1)/(b.t0-a.t1)),e=lerp(u,u*u*(3-2*u),.75);down=false
    x=lerp(a.x,b.x,e);z=lerp(a.z,b.z,e)
    let dy=b.yaw-a.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));yaw=a.yaw+dy*e
    lift=b.H*Math.pow(Math.sin(Math.PI*Math.pow(u,.82)),1)
    pitch=b.toe*Math.sin(Math.PI*clamp(u*1.35))*(1-u)*1.4-.35*Math.sin(Math.PI*clamp(u*1.4-.4))
  }else if(t<a.t1&&a.t1-a.t0<.3){pitch=.55*ss(a.t1-.06,a.t1,t)}   // heel peels off
  if(side==='R'&&t>10.06&&t<10.80){ // the kick, in ball-local metres (fwd, up)
    const c=place(B1,yawOf(10),-.55),f=K(t,[[10.06,-.50],[10.11,-.62],[KICK,-R-.115],[10.30,.38],[10.46,.40],[10.80,.09]])
    const h=K(t,[[10.06,.12],[10.11,.30],[KICK,.085],[10.30,.50],[10.46,.46],[10.80,0]])
    x=c.x+DH.x*f;z=c.z+DH.z*f;lift=h;pitch=K(t,[[10.06,.8],[10.12,1.1],[KICK,.15],[10.3,-.9],[10.5,-.7],[10.8,0]]);yaw=yawOf(10)
  }
  const j=joyHop(t);lift+=j
  return {p:V(x,ground(x,z)+AN+lift+.03*Math.abs(Math.sin(pitch)),z),yaw,pitch,down}
}
// ---------- wind (world units for the plants)
const windX=t=>lerp(-1.25-.25*Math.sin(t*1.7),-.34,ss(11.9,13.2,t))*(1-.35*pulse(t,4.4,5.2,8.6,9.4))
const windZ=t=>lerp(.32,.10,ss(11.9,13.2,t))
const WT=[[0,0]];for(let i=1;i<=15*30+30;i++){const p=WT[i-1];WT.push([p[0]+2*windX(i/30)/30,p[1]+2*windZ(i/30)/30])}
export function wind(t0){const t=clamp(t0,0,15.9),f=t*30,i=Math.floor(f),u=f-i;return{x:windX(t),z:windZ(t),offsetX:lerp(WT[i][0],WT[i+1][0],u),offsetZ:lerp(WT[i][1],WT[i+1][1],u),gusts:lerp(1,.6,ss(12,13,t))}}
// ---------- daylight wave: signed position of the front, metres from the kick towards the camera
export const front=t=>t<12.05?-3000:24-1550*Math.exp(-4.2*(t-11.75))
export const hole=t=>Math.pow(clamp((t-ARRIVE)/1.9),1.7)*5200+(t>ARRIVE?60*ss(ARRIVE,ARRIVE+.2,t):0)
export const awake=t=>K(t,[[STRIKE,0],[STRIKE+.06,.55],[4.0,.22],[4.7,.35],[5.25,.62],[5.6,1]])
