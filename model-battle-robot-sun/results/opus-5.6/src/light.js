// Shared light state: storm → golden trail → daylight wave. Every surface reads these nodes.
import * as T from 'three/webgpu'
import {uniform,texture,vec2,vec3,vec4,float,mix,smoothstep,dot,length,sin,cos,exp,max,min,positionWorld,cameraPosition,pow,fract,floor,Fn} from 'three/tsl'
import {ballRaw,B0,B1,DH,KICK,vnoise,front,SUN,awake,clamp,ss} from './story.js'
export const U={
  time:uniform(0),front:uniform(-3000),flash:uniform(0),ballPos:uniform(new T.Vector3()),ballGlow:uniform(0),
  sun:uniform(new T.Vector3().copy(SUN)),kick:uniform(new T.Vector3().copy(B1)),dh:uniform(new T.Vector2(DH.x,DH.z)),
  key:uniform(new T.Color('#9db4d8').multiplyScalar(1.0)),expo:uniform(1)
}
// Arrival time of the bloom at every spot beside the ball's path.
const N=320,SIZE=15,CX=3,CZ=-.4
const data=new Float32Array(N*N*4)
{const path=[];for(let t=5.3;t<KICK;t+=.025){const p=ballRaw(t);path.push([p.x,p.z,t])}
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const x=CX+((i+.5)/N-.5)*SIZE,z=CZ+((j+.5)/N-.5)*SIZE;let a=99,dm=99
  const w=1+.5*(vnoise(x*2.3,z*2.3)-.5)
  for(const [px,pz,t] of path){const d=Math.hypot(px-x,pz-z)*w;if(d<dm)dm=d;const reach=.35+1.25*ss(5.3,7.2,t);if(d<reach){const ar=t-.14+d/2.6;if(ar<a)a=ar}}
  data.set([a,dm,0,1],4*(j*N+i))}}
const map=new T.DataTexture(data,N,N,T.RGBAFormat,T.HalfFloatType)
{const h=new Uint16Array(data.length);for(let i=0;i<h.length;i++)h[i]=T.DataUtils.toHalfFloat(data[i]);map.image.data=h}
map.minFilter=map.magFilter=T.NearestFilter;map.needsUpdate=true
// x: golden trail 0..1, y: daylight 0..1, z: seconds since the trail reached this root
export const lifeAt=p=>{
  const uvq=p.sub(vec2(CX,CZ)).div(SIZE).add(.5)
  const s=texture(map,uvq).level(0)
  const inside=uvq.x.greaterThan(0).and(uvq.x.lessThan(1)).and(uvq.y.greaterThan(0)).and(uvq.y.lessThan(1)).select(1,0)
  const since=U.time.sub(s.x)
  const f=dot(p.sub(U.kick.xz),U.dh).negate()
  const wob=sin(p.x.mul(.21).add(sin(p.y.mul(.13)))).mul(1.6).add(sin(p.x.mul(.037)).mul(f.abs().mul(.05)))
  const day=smoothstep(0,f.abs().mul(.10).add(4),U.front.sub(f).add(wob))
  return vec3(smoothstep(0,.22,since).mul(inside),day,since.mul(inside).sub(inside.oneMinus().mul(99)))
}
const DAYHAZE=vec3(.36,.58,.92),STORMHAZE=vec3(.036,.062,.084)
// distance haze plus the paint radius (stored in alpha for the brush pass)
export const air=(rgb,day,paint)=>{
  const to=positionWorld.sub(cameraPosition),d=length(to)
  const storm=float(1).sub(exp(d.negate().div(330)))
  const clear=float(1).sub(exp(d.negate().div(1500))).mul(.86)
  const mu=max(0,dot(to.div(d),U.sun))
  const hz=mix(DAYHAZE,vec3(1.0,.90,.74),pow(mu,9).mul(.5)).mul(.95)
  const st=STORMHAZE.add(vec3(.35,.45,.8).mul(U.flash.mul(.22)))
  const c=mix(mix(rgb,st,storm),mix(rgb,hz,clear),day)
  return vec4(c,paint??mix(.22,1,smoothstep(3,40,d)))
}
export const lum=c=>dot(c,vec3(.25,.65,.10))
export const h11=n=>fract(sin(n.mul(127.1)).mul(43758.5453))
// repaint pigment by local light: cold slate-green → molten gold → saturated spring
export const repaint=(c,life,opts={})=>{
  const l=lum(c)
  const storm=mix(vec3(l),c,.62).mul(vec3(.62,.86,1.02))
  const k=smoothstep(.0,.30,l)
  const gold=mix(vec3(.30,.115,.012),vec3(1.35,.70,.10),k)
  const spring=mix(mix(vec3(l),c,1.25),mix(vec3(.02,.12,.035),vec3(.47,.64,.09),k),.55)
  return mix(mix(storm,opts.flower?c.mul(1.15):gold,life.x),opts.flower?c.mul(1.25):mix(spring,gold,life.x.mul(.25)),life.y)
}
