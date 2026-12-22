import {V,K,ss,sm5,lerp,clamp,hips,ballRaw,B0,B1,DH,SUN,R,ground,KICK,STRIKE,ARRIVE} from './story.js'
const RT=V(-DH.z,0,DH.x)           // right hand of the kick direction
const at=(p,f,s,y)=>{const q=p.clone().addScaledVector(DH,f).addScaledVector(RT,s);q.y=ground(q.x,q.z)+y;return q}
export const CUTS=[0,1.9,4.55,6.15,8.15,9.05,11.02,12.12,99]
const shake=(t,a,f=1)=>V(Math.sin(t*7.1*f)+.6*Math.sin(t*12.7*f+1),Math.sin(t*8.3*f+2)+.5*Math.sin(t*15.1*f),Math.sin(t*6.3*f+4)).multiplyScalar(a)
export function shot(t){
  let n=0;while(CUTS[n+1]<=t+1e-6)n++
  const u=(t-CUTS[n])/(CUTS[n+1]-CUTS[n]);let pos,look,fov,roll=0
  if(n===0){const h=hips(t);h.z*=.4;pos=V(h.x+2.35-.35*u,.34+.06*u,1.45-.25*u);look=V(h.x+.18,.60,h.z);fov=43;roll=-.045;pos.add(shake(t,.006))}
  else if(n===1){const x=lerp(hips(t).x,-.25,ss(2.7,3.7,t));pos=V(x+.45,.62,5.1-.3*u);look=V(x+.45,1.30,-1);fov=40;const k=Math.exp(-Math.max(0,t-STRIKE)*5)*(t>=STRIKE?1:0);pos.add(shake(t,.004+.035*k,3.3))}
  else if(n===2){pos=B0.clone().add(V(1.42-.24*u,.36,1.58-.28*u));look=B0.clone().add(V(-.52,.42,-.02));fov=35;pos.add(shake(t,.0015))}
  else if(n===3){const b=ballRaw(t-.10),h=hips(t);const m=b.clone().lerp(h,.42);const e=sm5(0,1,u);pos=V(m.x+lerp(2.1,1.5,e),lerp(.95,1.75,e),m.z+lerp(2.2,2.7,e));look=V(m.x-.10,.30,m.z-.1);fov=44;pos.add(shake(t,.003))}
  else if(n===4){pos=at(B1,.80,.98,.40);look=at(B1,-.86,.10,lerp(.60,.70,ss(8.45,8.8,t)));fov=35-3*u;pos.add(shake(t,.0015))}
  else if(n===5){
    const k=ss(KICK-.03,KICK+.50,t);pos=at(B1,-1.75+.2*u,2.5,.44);const h=hips(t);
    const a=at(B1,lerp(-1.35,-.15,ss(9.35,10.1,t)),0,.66);const far=pos.clone().add(ballRaw(t).sub(pos).normalize().multiplyScalar(3.2));look=a.lerp(far,k*.64);fov=lerp(44,56,k);pos.add(shake(t,.003+.03*Math.exp(-Math.max(0,t-KICK)*6)*(t>=KICK?1:0),3))}
  else if(n===6){pos=at(B1,-3.0,-.55,.34);look=pos.clone().addScaledVector(V(SUN.x-.05,SUN.y-.05,SUN.z).normalize(),10);fov=lerp(64,69,u);pos.add(shake(t,.004))}
  else{const e=1-Math.pow(1-clamp((t-12.12)/2.3),3);pos=at(B1,lerp(-6.2,-8.6,e),lerp(-1.1,-1.75,e),lerp(1.05,1.75,e));look=pos.clone().add(V(SUN.x*1-.10,lerp(.13,.115,e),SUN.z).multiplyScalar(10));fov=lerp(53,56,e)}
  const g=ground(pos.x,pos.z)+.12;if(pos.y<g)pos.y=g
  return {n,pos,look,fov,roll}
}

// ---------- sight lines: how tall may a plant be at x,z without hiding the actors from any camera
const lines=[]
for(let t=0;t<CUTS[7];t+=.08){const s=shot(t),tg=[];const h=hips(t),b=ballRaw(t);if(s.n!==7)tg.push([h.x,h.z,.16]);if(t<KICK&&s.n!==4)tg.push([b.x,b.z,.12]);
  for(const [x,z,y] of tg)lines.push([s.pos.x,s.pos.z,s.pos.y-ground(s.pos.x,s.pos.z),x,z,s.n===1?.19:y])}
const memo=new Map()
export function sightCeiling(x,z){
  if(x<-14||x>12||z<-9||z>9)return 9
  const k=Math.round(x*16)*8192+Math.round(z*16);let c=memo.get(k);if(c!==undefined)return c;c=9
  for(const [ax,az,ay,bx,bz,by] of lines){const dx=bx-ax,dz=bz-az,L=Math.hypot(dx,dz),px=x-ax,pz=z-az,s=(px*dx+pz*dz)/L;if(s<-.45||s>L)continue
    const lat=Math.abs(px*dz-pz*dx)/L,w=.42+.20*Math.max(0,s);if(lat>w*1.5)continue
    const y=lerp(ay-.13,by,clamp(s/L));c=Math.min(c,y+1.2*ss(w,w*1.5,lat))}
  memo.set(k,c);return c}
