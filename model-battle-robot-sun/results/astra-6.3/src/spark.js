import * as T from 'three/webgpu'
import {wgslFn,positionLocal,positionWorld,cameraPosition,normalWorld,uv} from 'three/tsl'
import {scene,action,time,flash,wake,fbm,R,camera} from './stage.js'
const ballMat=new T.MeshBasicNodeMaterial()
ballMat.colorNode=wgslFn(`fn shell(q:vec3f,n:vec3f,e:vec3f,t:f32,f:f32,w:f32)->vec3f{
 let p=normalize(q);let view=normalize(e);
 let front=max(0.,dot(n,view));
 let seam=abs(min(min(abs(p.x),abs(p.y)),abs(p.z))-.026);
 let rivet=min(min(length(p.xz),length(p.xy)),length(p.yz));
 let ring=abs(rivet-.219);
 let inset=1.-smoothstep(.12,.126,rivet);
 let channel=1.-smoothstep(.007,.013,min(seam,ring));
 let line=1.-smoothstep(.012,.018,min(seam,ring));
 let diffuse=dot(n,vec3f(-.46,.83,.29));
 var steel=mix(vec3f(.043,.06,.103),vec3f(.37,.439,.54),smoothstep(-.26,.7,diffuse));
 steel=mix(steel,vec3f(.059,.073,.11),inset);
 steel=steel*(1.-.86*channel)+.14*(line-channel);
 steel+=vec3f(.41,.75,.92)*smoothstep(.64,.96,1.-front)*(.6+n.y*.5);
 steel+=.44*smoothstep(.97,.98,dot(n,normalize(view+vec3f(-.56,.81,.18))));
 steel*=.46+.54*smoothstep(-.87,.04,n.y);
 steel+=f*vec3f(.74,.99,1.7);
 let tc=vec2f(p.x+.47*p.z,p.y+.74*p.z);
 let noise=fb(tc*5.+t*.51);
 let rough=fb(tc*14.-t*.41);
 var a=100.;var b=100.;
 let pt=p*1.64+(noise-.5)*.21+(rough-.5)*.06;
 for(var i=0;i<32;i++){
   let h=f32(i)*2.399963;let y=f32(i)*.0625-.96875;
   let z=sqrt(1.-y*y);
   let center=vec3f(cos(h)*z,y,sin(h)*z)*1.64;
   let d=distance(pt,center);
   b=min(b,max(a,d));a=min(a,d);
 }
 let crack=abs(b-a);
 let flow=.27*(noise-.5)+n.y*.17+.13*(rough-.5);
 let r=smoothstep(.0,.69,w+flow-.24)*smoothstep(.0,.16,w);
 let on=smoothstep(.01,.38,w+flow*.49)*smoothstep(.0,.13,w);
 let tear=(1.-smoothstep(.016+r*.08,.032+r*.11,crack))*on;
 let ember=(tear*2.3+exp(-crack*8.)*.49*on+r*.62)*vec3f(4.3,1.17,.055);
 let flare=smoothstep(.53,.87,w+flow);
 let core=vec3f(2.84,.21,.008)+vec3f(1.28,1.11,.31)*smoothstep(.03,.88,front+flow*.9);
 let surf=core+pow(noise,3.)*vec3f(3.5,1.5,.36);
 let light=mix(steel+ember,surf,flare);
 return mix(light,vec3f(4.2,3.3,1.5),smoothstep(10.55,11.56,t));
}`,[fbm])(positionLocal,normalWorld,cameraPosition.sub(positionWorld),time,flash,wake)
const orb=new T.Mesh(new T.SphereGeometry(1,80,52),ballMat)
scene.add(orb)
const halo=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})
halo.colorNode=wgslFn(`fn rays(uv:vec2f,t:f32,w:f32)->vec3f{
 let p=(uv-.5)*8.;
 let d=length(p);
 let a=atan2(p.y,p.x);
 let rays=pow(abs(sin(a*7.+t*.86)),14.)+pow(abs(cos(a*11.-t*1.6)),29.);
 let mixup=.77+.28*sin(5.*a+3.*t)+.15*cos(11.*a-t*6.);
 let flicker=pow(max(0.,1.-abs(d-1.)*.43),3.);
 let rim=(.67+.13*sin(t*10.))*exp(-abs(d-1.)*7.);
 return vec3f(1.47,.41,.024)*(rim+rays*mixup*flicker*.48+.53*exp(-d*1.16))*w*w;
}`)(uv(),time,wake)
const corona=new T.Mesh(new T.PlaneGeometry(8,8),halo);scene.add(corona)
export function lightBall(t){
 let {x,p,range}=action(t)
 const r=R*(1+.037*Math.sin(t*10)*wake.value)+range*.052
 orb.position.copy(p);orb.scale.setScalar(r)
 orb.rotation.set(.21,.26,-x/R-range,'ZXY')
 corona.position.copy(p);corona.scale.setScalar(r)
 corona.quaternion.copy(camera.quaternion)
}
