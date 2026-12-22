import * as T from 'three/webgpu'
import {uniform,texture,sampler,uv,vec2,vec3,vec4,float,wgslFn,mix,smoothstep} from 'three/tsl'
import {bloom} from 'three/addons/tsl/display/BloomNode.js'
const brush=wgslFn(/*wgsl*/`
fn brush(uv0:vec2f,src:texture_2d<f32>)->vec4f{
  // eight-sector Kuwahara. the radius comes from the material: crisp actors, broad sky
  let dim=vec2i(textureDimensions(src)); let c=vec2i(uv0*vec2f(dim)); let here=textureLoad(src,c,0);
  let rad=here.a*5.6; if(rad<.9){ return vec4f(here.rgb,here.a); }
  let R=i32(ceil(rad)); var m:array<vec4f,8>; var s:array<vec3f,8>;
  for(var k=0;k<8;k++){m[k]=vec4f(0.);s[k]=vec3f(0.);}
  for(var y=-R;y<=R;y++){for(var x=-R;x<=R;x++){
    var v=vec2f(f32(x),f32(y))/rad; let r2=dot(v,v); if(r2>1.){continue;}
    let t=textureLoad(src,clamp(c+vec2i(x,y),vec2i(0),dim-1),0); let col=min(t.rgb,vec3f(6.)); if(t.a<.12){continue;}
    var w:array<f32,8>; var sum=0.; let vxx=.33-3.77*v.x*v.x; let vyy=.33-3.77*v.y*v.y;
    var z=max(0.,v.y+vxx); w[0]=z*z; z=max(0.,-v.x+vyy); w[2]=z*z; z=max(0.,-v.y+vxx); w[4]=z*z; z=max(0.,v.x+vyy); w[6]=z*z;
    v=.70710678*vec2f(v.x-v.y,v.x+v.y); let uxx=.33-3.77*v.x*v.x; let uyy=.33-3.77*v.y*v.y;
    z=max(0.,v.y+uxx); w[1]=z*z; z=max(0.,-v.x+uyy); w[3]=z*z; z=max(0.,-v.y+uxx); w[5]=z*z; z=max(0.,v.x+uyy); w[7]=z*z;
    for(var k=0;k<8;k++){sum+=w[k];} let g=exp(-3.125*r2)/max(sum,1e-5);
    for(var k=0;k<8;k++){ let q=w[k]*g; m[k]+=vec4f(col*q,q); s[k]+=col*col*q; }
  }}
  var o=vec4f(0.);
  for(var k=0;k<8;k++){ if(m[k].w<=0.){continue;} let mu=m[k].rgb/m[k].w; let va=abs(s[k]/m[k].w-mu*mu); let lm=max(dot(mu,vec3f(.33)),.02); let sig=(va.r+va.g+va.b)/(lm*lm); let q=1./(1.+pow(sig*22.,3.2)); o+=vec4f(mu*q,q); }
  if(o.w<=0.){return here;}
  return vec4f(o.rgb/o.w,here.a);
}`)
const finish=wgslFn(/*wgsl*/`
fn finish(uv0:vec2f,src:texture_2d<f32>,sp:sampler,bl:vec4f,sun:vec4f,day:f32,flash:f32,expo:f32,warm:f32)->vec4f{
  let dim=vec2f(textureDimensions(src)); let px=1./dim;
  var c=textureSampleLevel(src,sp,uv0,0.).rgb;
  // light spilling from the hole and the sun
  if(sun.z>.001){ var acc=vec3f(0.); var w=1.; var p=uv0; let dv=(sun.xy-uv0)/44.*.82; let j=fract(52.98*fract(dot(floor(uv0*dim),vec2f(.0671,.00584))));
    p+=dv*j; for(var i=0;i<44;i++){ let q=textureSampleLevel(src,sp,p,0.).rgb; let l=max(dot(q,vec3f(.33))-.95,0.); acc+=min(q,vec3f(3.))*l/(l+.8)*w; w*=.955; p+=dv; }
    c+=acc/22.*vec3f(1.,.82,.55)*sun.z; }
  c+=bl.rgb;
  c*=expo;
  // grade: hold saturation in the shoulder, violet in the dark end
  let l=dot(c,vec3f(.27,.62,.11));
  c=mix(vec3f(l),c,mix(1.10,1.12,day));
  let t=max(c,vec3f(0.)); 
  var o=t*(1.+t*.10)/(1.+t*.62)*mix(1.30,1.24,day); o=mix(o,1.-exp(-t*1.25),.35);
  let sc=clamp(o,vec3f(0.),vec3f(1.)); let sq=sqrt(sc); let cv=sq*sq*(3.-2.*sq); o=mix(o,cv*cv,.42*(1.-day)*(1.-flash*.6));
  o+=vec3f(.010,.007,.022)*(1.-smoothstep(0.,.25,l));
  let v=(uv0-vec2f(.5,.52))*vec2f(1.05,.92); o*=1.-mix(.95,.42,day)*pow(dot(v,v),1.15);
  // paper tooth
  let g=floor(uv0*dim); let n=fract(sin(dot(g,vec2f(12.9898,78.233)))*43758.5453)-.5; o*=1.+n*.022;
  return vec4f(max(o,vec3f(0.)),1.);
}`)
export function createPost(renderer){
  const W=1920,H=1080,opt={type:T.HalfFloatType,depthBuffer:false}
  const scene=new T.RenderTarget(W,H,{type:T.HalfFloatType,samples:4}),painted=new T.RenderTarget(W,H,opt)
  const sun=uniform(new T.Vector4()),day=uniform(0),flash=uniform(0),expo=uniform(1),warm=uniform(0)
  const m1=new T.NodeMaterial();m1.depthTest=m1.depthWrite=false;m1.fragmentNode=brush(uv(),texture(scene.texture))
  const q1=new T.QuadMesh(m1),tp=texture(painted.texture),bl=bloom(tp,.32,.72,.92)
  const m2=new T.NodeMaterial();m2.depthTest=m2.depthWrite=false;m2.fragmentNode=finish(uv(),tp,sampler(tp),bl,sun,day,flash,expo,warm)
  const q2=new T.QuadMesh(m2)
  return {scene,sun,day,flash,expo,bl,render(sc,cam){
    renderer.setRenderTarget(scene);renderer.render(sc,cam)
    renderer.setRenderTarget(painted);q1.render(renderer)
    renderer.setRenderTarget(null);q2.render(renderer)}}
}
