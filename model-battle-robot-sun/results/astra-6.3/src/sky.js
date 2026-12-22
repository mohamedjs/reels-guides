import * as T from 'three/webgpu'
import {texture,positionWorld,cameraPosition,screenUV,wgslFn} from 'three/tsl'
import {scene,camera,flash,time,ball,rng,fbm,clamp,TAU} from './stage.js'
// Build a relief of overlapping cloud lobes in angular space. The blue channel
// stores powder around the rim; red and green are sunlight and optical mass.
function buildBank(){
 const W=2400,H=1050,scale=1000,rand=rng(184)
 const depth=new Float32Array(W*H).fill(-1),pixels=new Uint8Array(W*H*4)
 function puff(x,y,z,r,aspect){
  let a=x*scale+1200,b=H-y*scale,R=r*scale,h=R*aspect
  for(let j=Math.max(Math.floor(b-h),0);j<=Math.min(H-1,b+h);j++){
   let dy=(j-b)/h,k=1-dy*dy
   let w=R*Math.sqrt(k)
   for(let i=Math.max(0,Math.ceil(a-w));i<=Math.min(W-1,a+w);i++){
    let dx=(i-a)/R,idx=i+W*j
    let val=z+Math.sqrt(Math.max(0,k-dx*dx))*r
    depth[idx]=Math.max(depth[idx],val)
   }
  }
 }
 function mound(x,y,z,r,h){
   puff(x,y,z,r,h)
   for(let i=0;i<23;i++){
     let a=rand()*TAU,b=rand()*1.55
     let u=x+Math.cos(a)*Math.sin(b)*r*.84,v=y+Math.sin(a)*Math.sin(b)*r*h*.84
     let l=z+Math.cos(b)*r*.82,R=r*(.16+.27*rand())
     puff(u,v,l,R,.825)
     for(let j=0;j<7;j++){
      let q=rand()*TAU
      puff(u+Math.cos(q)*R*.85,v+Math.sin(q)*R*.67,l+R*rand()*.45,R*(.13+.28*rand()),.79)
     }
   }
 }
 for(let i=-12;i<=12;i++)mound(i*.099,.126+rand()*.061,0,.109,.48)
 for(let a of [[-.83,.345,.12,.252,.96],[-.58,.317,.07,.178,.96],[-.46,.35,.09,.153,1.32],[-.36,.271,.136,.147,.61],[-.225,.219,.12,.1,.83],[-.101,.204,.104,.079,.54],[.08,.154,.145,.18,.35],[.97,.454,.1,.24,1.4],[.815,.354,.05,.19,1.28],[.695,.302,.097,.115,1.16],[.54,.225,.089,.16,.61],[.397,.17,.127,.124,.58]])mound(...a)
 for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){
   const k=i+W*j,z=depth[k]
   if(z<-.01)continue
   let x=(i-1200)/scale,y=(H-j)/scale
   let lx=(.31-x),ly=.64-y
   let len=Math.hypot(lx,ly)
   lx/=len;ly/=len
   let dx=Math.min(.03,Math.max(-.03,depth[k+1]-depth[k-1]))*500,dy=Math.min(.03,Math.max(-.03,depth[k-W]-depth[k+W]))*500
   const normal=(-dx*lx-dy*ly-.13)/Math.hypot(dx,dy,1)
   let cover=0,edge=0
   for(let dist of [4,11,23,47,80,138,209]){
    let ii=i+Math.round(lx*dist),jj=j-Math.round(ly*dist)
    const l=depth[ii+W*jj]??-1
    cover=Math.max(cover,clamp((l-z+.00012*dist)*800/dist))
    if(l<-.01)edge+=.21
   }
   pixels[k*4]=clamp(.39+normal*.44-cover*.24+.13*edge)*255
   pixels[k*4+1]=clamp(z*2.53)*255
   pixels[k*4+2]=clamp(edge)*255
   pixels[k*4+3]=255
 }
 const tex=new T.DataTexture(pixels,W,H)
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true
 return tex
}
const skyDome=new T.MeshBasicNodeMaterial({side:T.BackSide,depthWrite:false})
const sphere=new T.Mesh(new T.SphereGeometry(900,36,24),skyDome);scene.add(sphere)
const dome=new T.Scene()
export const upper=dome
const weatherTarget=new T.RenderTarget(1152,648,{type:T.HalfFloatType,depthBuffer:false})
const ray=positionWorld.sub(cameraPosition).normalize()
const angular=wgslFn(`fn angular(dir:vec3f)->vec2f{
 let forward=dot(dir.xz,vec2f(.845,-.535));
 let right=dot(dir.xz,vec2f(.535,.845));
 return vec2f(right,dir.y)/max(.25,forward);
}`)(ray)
const warp=wgslFn(`fn cloudUV(p:vec2f,t:f32)->vec2f{
 let u=p+vec2f(t*.005-.068,0.);
 let sm=vec2f(fb(u*42.+t*.026),fb(u*41.+17.-t*.034))-.5;
 let brush=vec2f(fb(p*vec2f(104.,216.)),fb(p*157.+29.))-.5;
 return vec2f(.5,1.)+(u+sm*.027+brush*.012)*vec2f(.4166667,-.95238);
}`,[fbm])(angular,time)
const bank=texture(buildBank(),warp)
const air=texture(weatherTarget.texture,screenUV).rgb
skyDome.colorNode=wgslFn(`fn heavens(dir:vec3f,p:vec2f,sky:vec3f,c:vec4f,t:f32,flash:f32,sun:vec3f)->vec3f{
 let h=max(0.,dir.y);
 let coord=vec2f(atan2(dir.x, -dir.z),h);
 let roll=coord*vec2f(2.4,7.6)+vec2f(t*.061,.0);
 let streak=fb(roll*vec2f(3.,5.)+sky.r*.7);
 let body=fb(roll+vec2f(streak*.72,streak*.65));
 let scale=clamp((dot(sky,vec3f(.27,.49,.24))-.044)*8.,-.24,.79);
 let lift=.51*body+.35*streak+.47*scale;
 let base=mix(vec3f(.138,.151,.321),vec3f(.011,.012,.046),smoothstep(.085,.42,h+.24*(body-.5)));
 var storm=base*(.36+lift*lift)+vec3f(.079,.087,.167)*smoothstep(.445,.65,lift);
 storm+=vec3f(.084,.173,.24)*exp(-abs(h-.14-.13*(body-.5))*23.);
 storm+=vec3f(.12,.152,.24)*smoothstep(.58,.59,lift)*.27;
 storm+=flash*vec3f(.33,.53,.97);
 let dn=distance(dir,sun);
 let halo=exp(-dn*4.);
 let pulse=smoothstep(11.27,13.41,t);
 let opening=1.18*(1.-pow(1.-pulse,2.));
 let angle=atan2(p.y-.51,p.x-.434);
 let radius=dn*(1.+.31*(body-.5)+.17*(streak-.5)+.042*sin(angle*9.+t*1.4));
 let edge=radius-opening;
 let split=1.-smoothstep(-.024,.017,edge);
 let silver=exp(-abs(edge)*17.)*smoothstep(11.18,11.4,t)*(1.-smoothstep(12.42,12.81,t));
 var blue=mix(vec3f(.14,.648,1.18),vec3f(.008,.101,.449),smoothstep(.056,.546,h));
 blue+=vec3f(.24,.33,.34)*smoothstep(.51,.75,streak)*.54+sky*.22;
 let pool=c.x+.16*(streak-.5)+.16*c.z;
 var clouds=mix(vec3f(.155,.151,.411),vec3f(.534,.627,.967),smoothstep(.0,.36,pool));
 clouds=mix(clouds,vec3f(1.01,.917,.851),smoothstep(.39,.5,pool));
 clouds=mix(clouds,vec3f(1.27,1.2,1.13),smoothstep(.57,.85,pool));
 clouds+=vec3f(.42,.29,.17)*pow(c.z,3.)+.08*(streak-.5);
 clouds=mix(clouds,vec3f(.67,.836,.99),.71*(1.-smoothstep(.105,.28,h)));
 let day=mix(blue,clouds,max(c.w,1.-smoothstep(.14,.202,h)))+vec3f(1.,.781,.36)*(halo*.165+.74*exp(-dn*20.));
 let skyLight=mix(storm,day,split);
 return skyLight+vec3f(2.86,1.28,.46)*silver+.18*vec3f(1.,.57,.24)*halo*smoothstep(10.8,11.32,t);
}`,[fbm])(ray,angular,air,bank,time,flash,ball.sub(cameraPosition).normalize())
export function drawSky(renderer){
 sphere.position.copy(camera.position)
 renderer.setRenderTarget(weatherTarget)
 renderer.render(dome,camera)
 renderer.setRenderTarget(null)
}
