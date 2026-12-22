import * as T from 'three/webgpu'
import { uniform,wgslFn } from 'three/tsl'
export const v=(...a)=>new T.Vector3(...a), PI=Math.PI, TAU=2*PI
export const clamp=x=>Math.min(1,Math.max(0,x)), mix=(a,b,t)=>a+(b-a)*t
export function s(a,b,x){let u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
export function key(t,...keys){
 for(let i=2;i<keys.length;i+=2)if(t<keys[i])return mix(keys[i-1],keys[i+1],s(keys[i-2],keys[i],t))
 return keys.at(-1)
}
export const rng=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
export const scene=new T.Scene(), camera=new T.PerspectiveCamera(44,16/9,.045,1800)
export const time=uniform(0),flash=uniform(0),wake=uniform(0),day=uniform(0),ball=uniform(v()),bot=uniform(v()),sun=v(1,.526,-.094).normalize()
export const R=.355,K=314/30,goal=3.35,footX=goal-1.257
export function action(t){
 let run=t-3.5,u=((run+.27)% .6+.6)%.6/.6
 // A free roll with a new impulse at every right stride.
 let advance=3.8*run+1.79*(u*(1-u)-.45*.55)
 let x=run<0?advance:goal*(1-(1-s(5.75,7.95,t))**1.35)
 let flight=clamp((t-K)/(11.65-K))
 let range=flight*18+flight**3*95
 let p=v(x,R+.01+(.072*Math.max(0,Math.sin(PI*u*1.5))*(1-s(3.34,3.5,t))),.185).addScaledVector(sun,range)
 p.y+=Math.sin(flight*PI)*2.32
 let h=clamp((t-9.13)/(K-9.13))
 let body=run<0?3.8*run-1.71:key(t,3.5,-1.71,3.58,-1.59,4.08,-2.7,4.21,-2.63,8.82,-2.63,9.13,-2.82)+(footX+2.82)*(h*h*(1.65-.65*h))+.42*s(K,K+.5,t)
 return {p,x,body,u,range}
}
export function aim(t){
 let {p,body:b}=action(t),from,to,fov,roll=0
 if(t<2.7){
   let u=s(0,3.2,t)
   from=v(b+2.39-.2*u,.86+.35*u,3.16+.57*u);to=v(b+.859,1.034-.051*u,0);fov=43;roll=-.063+.095*u
 }else if(t<4.67){
   let a=Math.min(t-3.5,0)*3.8
   from=v(a+.58,.91,4.92);to=v(a-1.08,1.13,.1);fov=38+3*s(3.5,3.9,t)
   roll=.037+.055*Math.sin((t-3.5)*63)*s(3.5,3.53,t)*(1-s(3.53,3.87,t))
 }else if(t<6.05){
   let u=s(4.67,6.05,t)
   from=v(.65-u,.63+.15*u,1.85+.34*u);to=v(p.x-.055,.415,.17);fov=34
 }else if(t<7.87){
   let u=s(6,7.93,t)
   from=v(p.x-1.58,1.72+1.35*u,4.42+1.77*u);to=v((p.x+b)*.5-.064,.92,.07);fov=42
 }else if(t<9.17){
   let u=s(7.95,8.8,t)
   from=v(b+1.99,1.24-.153*u,1.61);to=v(b+.24,1.55+.114*u-.296*s(8.69,9.11,t),0);fov=36-3*u;roll=-.05
 }else if(t<10.7){
   let u=s(9.17,K,t)
   from=v(b+1.86-u*2.28,1.01-.21*u,4.64-.7*u);to=v(b+1.23-.61*u,1.073,0);fov=41
   roll=.045-.135*u
 }else{
   let u=1-(1-clamp((t-10.7)/4.7))**2.6
   from=v(-2.65-9.6*u,1.12+2.62*u,4.47+6.45*u);to=v(5.42+1.6*u,2.4+4.71*u,1.26*u);fov=49+4*u
 }
 camera.position.copy(from);camera.lookAt(to);camera.rotateZ(roll);camera.fov=fov
 camera.updateProjectionMatrix();camera.updateMatrixWorld()
 return from.distanceTo(to)
}
export function setTime(t){
 time.value=t
 const {p,body}=action(t)
 bot.value.set(body,0,0);ball.value.copy(p)
 flash.value=key(t,3.4,0,3.5,1.2,3.58,.22,3.63,.61,3.91,0)
 wake.value=s(4.13,5.8,t)
 day.value=s(11.45,13.58,t)
}
export const noise=wgslFn(`fn rand2(p:vec2f)->f32{
 var p3=fract(vec3f(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}`)
export const valueNoise=wgslFn(`fn vn(p:vec2f)->f32{
 let a=floor(p);let f=fract(p);let u=f*f*(3.-2.*f);
 return mix(mix(rand2(a),rand2(a+vec2f(1,0)),u.x),mix(rand2(a+vec2f(0,1)),rand2(a+1.),u.x),u.y);
}`,[noise])
export const fbm=wgslFn(`fn fb(p:vec2f)->f32{
 return vn(p)*.48+vn(p*2.13)*.27+vn(p*4.22)*.14+vn(p*8.4)*.07+vn(p*16.6)*.04;
}`,[valueNoise])
