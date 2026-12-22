import * as T from 'three/webgpu'
import {screenUV,vec2,wgslFn,texture,uniform} from 'three/tsl'
import {scene,camera,ball,time,day,flash,noise,s} from './stage.js'

const depth=new T.DepthTexture(1920,1080,T.FloatType)
const film=new T.RenderTarget(1920,1080,{type:T.HalfFloatType,samples:4,depthTexture:depth,
 generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter})
const aim=uniform(new T.Vector4()),focus=uniform(new T.Vector2())
const screen=screenUV
const defocus=wgslFn(`fn blur(d:f32,lens:vec2f)->f32{
 let inverse= (1.-d)/.045+1./1800.;
 let blur=max(0.,abs(inverse-1./lens.x)-.054)*lens.y;
 return clamp(log2(1.+blur),0.,4.65);
}`)(texture(depth,screen).x,focus)
const tex=texture(film.texture,screen)
const soft=(m)=>{
 let h=2**m*.44
 let a=vec2(h/1920,h/1080),b=vec2(-h/1920,h/1080)
 let tap=q=>texture(film.texture,q).level(m).rgb
 return tap(screen.add(a)).add(tap(screen.add(b))).add(tap(screen.sub(a))).add(tap(screen.sub(b))).mul(.25)
}
const composite=wgslFn(`fn printFilm(uv:vec2f,src:vec3f,fine:vec3f,wide:vec3f,far:vec3f,aim:vec4f,t:f32,d:f32,f:f32)->vec3f{
 let aspect=vec2f(1.77778,1.);
 let delta=(uv-aim.xy)*aspect;
 let r=length(delta);
 let o=(uv-.5)*aspect;
 let sun=(aim.xy-.5)*aspect;
 let a=atan2(delta.y,delta.x);
 let side=abs(delta.y);
 let kick=exp(-abs(t-10.51)*29.);
 let breakOut=exp(-abs(t-11.49)*5.);
 let vign=1.-(.24-.103*d)*dot(o,o);
 let broad=pow(abs(sin(a*7.+1.2*sin(a*3.)+t*.19)),7.);
 let dust=pow(abs(cos(a*17.-t*.21)),15.);
 let beams=(.027+.11*broad+.038*dust)*exp(-r*2.7)*smoothstep(11.38,11.97,t);
 let flare=(.27*exp(-side*311.)+.076*exp(-side*39.))*exp(-abs(delta.x)*2.9);
 let key=mix(vec3f(1.,.58,.158),vec3f(1.,.83,.34),d);
 let fog=.112*kick+.116*breakOut+.21*f;
 var lens=key*((.24+kick*2.1)*flare+beams+(.085+breakOut*.48)*exp(-r*6.1))*aim.w;
 let ghost=length(o+sun*.72);
 lens+=vec3f(.009,.032,.041)*(.37+smoothstep(.094,.112,ghost))*(1.-smoothstep(.113,.125,ghost))*aim.w;
 let fuzzy=max(fine-.554,vec3f(0.))*.171+max(wide-.46,vec3f(0.))*.16+max(far-.33,vec3f(0.))*.163;
 let bloom=fuzzy*mix(.93,.52,d);
 var col=(src*(.955-.08*d)+bloom+lens+fog*mix(vec3f(1.,.62,.21),vec3f(.5,.62,.87),clamp(f,0.,1.)))*vign;
 let luma=dot(col,vec3f(.26,.64,.10));
 col=mix(vec3f(luma),col,1.066);
 col+=vec3f(.001,.002,.007)*(1.-smoothstep(.035,.31,luma));
 col=max(col,vec3f(.0));
 let high=max(col-.59,vec3f(0.));
 let mapped=min(col,vec3f(.59))+.44*(1.-exp(-high*2.56));
 let grain=(rand2(uv*vec2f(1920.,1080.))-.5)*.012;
 return mapped+grain*(sqrt(mapped)+.1);
}`,[noise])
const material=new T.MeshBasicNodeMaterial()
material.colorNode=composite(screen,tex.level(defocus).rgb,soft(3),soft(5),soft(7),aim,time,day,flash)
const screenPass=new T.QuadMesh(material)
export function expose(renderer){
 let stamp=time.value
 let pt=ball.value.clone().project(camera)
 let bright=s(4.56,5.86,stamp)*(1-s(7.8,7.89,stamp)+s(9.2,10.02,stamp))
 if(pt.z<0||pt.z>1||Math.abs(pt.x)>1.3||Math.abs(pt.y)>1.4)bright=0
 aim.value.set(.5+.5*pt.x,.5-.5*pt.y,0,bright)
 let lens=stamp<2.7?[3.65,10]:stamp<4.67?[5.,13]:stamp<6.05?[camera.position.distanceTo(ball.value)-.18,19]:stamp<7.87?[4.43,13]:stamp<9.17?[2.13,15]:stamp<10.7?[4.1,12]:[16,10]
 focus.value.set(...lens)
 renderer.setRenderTarget(film);renderer.render(scene,camera)
 renderer.setRenderTarget(null);screenPass.render(renderer)
}
