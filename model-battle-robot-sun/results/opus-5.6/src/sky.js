// AllWeatherJS volumes for the storm and for the clear afternoon, seen through a painted dome that
// peels one away from the other and adds the sculpted cumulus towers.
import * as T from 'three/webgpu'
import {uniform,texture,sampler,vec2,vec3,vec4,float,wgslFn,wgsl,uv,positionLocal,positionWorld,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,normalize,varying} from 'three/tsl'
import {createWeather,createWeatherSky,prepareSky,createSquall,createDirectedStrikes} from 'allweatherjs'
import {SUN,STRIKE,ARRIVE,B0,V,ground,ss,clamp,lerp,rng,hole,R,ballRaw} from './story.js'
import {U} from './light.js'

const noise=wgsl(/*wgsl*/`
fn hh3(p:vec3f)->vec3f{ var q=vec3f(dot(p,vec3f(127.1,311.7,74.7)),dot(p,vec3f(269.5,183.3,246.1)),dot(p,vec3f(113.5,271.9,124.6))); return fract(sin(q)*43758.5453); }
fn h12(p:vec2f)->f32{ var p3=fract(vec3f(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
fn vn2(p:vec2f)->f32{ let i=floor(p); var f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2f(1,0)),f.x),mix(h12(i+vec2f(0,1)),h12(i+vec2f(1,1)),f.x),f.y); }
fn fbm2(p0:vec2f)->f32{ var p=p0; var a=.5; var s=0.; for(var i=0;i<5;i++){ s+=a*vn2(p); p=mat2x2f(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
fn cell(p:vec3f)->f32{ let i=floor(p); let f=fract(p); var d=1.; for(var x=-1;x<=1;x++){for(var y=-1;y<=1;y++){for(var z=-1;z<=1;z++){ let g=vec3f(f32(x),f32(y),f32(z)); let r=g+hh3(i+g)*.85-f; d=min(d,dot(r,r)); }}} return d; }
`)
// ---- cumulus towers, sphere traced once into a panorama
const PW=6144,PH=1024,TILES=64,E0=-3,E1=48
function towers(){
  const r=rng(23),list=[]
  // azimuth from the sun (deg), distance, half width, height
  const T0=[[-27,11,2.5,5.6],[-46,12,3.1,4.3],[-12,17,3.2,3.1],[13,16,3.0,2.7],[31,11.5,2.7,4.9],[49,13,3.4,6.6],[72,13,3.2,3.6],[-70,12,3.2,6.0],[-97,13,3.8,4.0],[98,12,3.4,5.4],[128,13,4,4.2],[-128,12,3.6,5.6],[160,13,4,4.6],[-160,14,4,3.6],[2,24,5,2.2],[-36,22,6,3.6],[38,24,6,3.4],[62,22,6,3.6],[-62,22,6,3.4]]
  const az0=Math.atan2(SUN.x,SUN.z)
  for(const [a,d,w,h] of T0){const az=az0-a*Math.PI/180,fx=Math.sin(az),fz=Math.cos(az)
    const L=6
    for(let k=0;k<L;k++){const u=k/(L-1),n=Math.max(1,Math.round(6-4.6*u)),ww=w*(1-.80*Math.pow(u,.85)),lean=.30*w*u*u*(a>0?-1:1)
      for(let i=0;i<n;i++){const s=(n>1?(i/(n-1)-.5)*2:0)*ww+(r()-.5)*.5*w*.4+lean,y=-.5+h*u*(.80+.2*r())+(r()-.5)*.4,b=(r()-.5)*w*.6
        const q=w*lerp(.46,.30,u)*(.80+.45*r())
        list.push([fx*(d+b)+fz*s,y,fz*(d+b)-fx*s,q])}}}
  return list
}
const bakeWGSL=wgslFn(/*wgsl*/`
fn bakeTower(uvp:vec2f,az0:f32,span:f32,row:i32,count:i32,balls:texture_2d<f32>)->vec4f{
  let az=az0+uvp.x*span; let el=radians(mix(${E0}.,${E1}.,uvp.y));
  let rd=vec3f(sin(az)*cos(el),sin(el),cos(az)*cos(el));
  var t=6.; var hit=false; var near=1.; var p=vec3f(0.);
  for(var i=0;i<96;i++){ p=rd*t; let d=tower(p,row,count,balls); near=min(near,d/t); if(d<.004){hit=true;break;} t+=max(.004,d*.72); if(t>32.){break;} }
  if(!hit){ return vec4f(.8,.8,1.,smoothstep(.0035,.0,near)*.9); }
  let e=.055; let g=.20;
  let nb=normalize(vec3f(tower(p+vec3f(g,0,0),row,count,balls)-tower(p-vec3f(g,0,0),row,count,balls),tower(p+vec3f(0,g,0),row,count,balls)-tower(p-vec3f(0,g,0),row,count,balls),tower(p+vec3f(0,0,g),row,count,balls)-tower(p-vec3f(0,0,g),row,count,balls)));
  let n=normalize(vec3f(tower(p+vec3f(e,0,0),row,count,balls)-tower(p-vec3f(e,0,0),row,count,balls),tower(p+vec3f(0,e,0),row,count,balls)-tower(p-vec3f(0,e,0),row,count,balls),tower(p+vec3f(0,0,e),row,count,balls)-tower(p-vec3f(0,0,e),row,count,balls)));
  let toward=-normalize(vec3f(rd.x,0.,rd.z));
  let sd=normalize(vec3f(${SUN.x.toFixed(4)},0.,${SUN.z.toFixed(4)}));
  let side=normalize(sd-toward*dot(sd,toward)*1.0+vec3f(.0001,0.,0.));
  let L=normalize(side*.62+vec3f(0.,.72,0.)+toward*.34);
  var sh=1.; var s=.10; for(var i=0;i<12;i++){ let d=tower(p+L*s+n*.03,row,count,balls); sh=min(sh,.5+.5*d/(.22*s)); if(sh<0.){break;} s+=max(.08,d); }
  sh=smoothstep(0.,1.,max(sh,0.));
  let ndl=dot(normalize(n*.55+nb*.75),L);
  let ao=clamp(tower(p+n*.45,row,count,balls)/.45,0.,1.);
  let lit=smoothstep(-.25,.80,ndl)*mix(.50,1.,sh);
  let rim=pow(1.-max(dot(n,-rd),0.),3.);
  return vec4f(lit,ao*.6+.4*(nb.y*.5+.5),rim,1.);
}`,[wgsl(/*wgsl*/`
fn tower(p:vec3f,row:i32,count:i32,balls:texture_2d<f32>)->f32{
  var s=0.; var m=99.;
  for(var i=0;i<count;i++){ let b=textureLoad(balls,vec2i(i,row),0); let d=length((p-b.xyz)*vec3f(1.,1.08,1.))-b.w; m=min(m,d); s+=exp(-d*9.); }
  let d=min(m,-log(max(s,1e-20))/9.);
  if(d>.80){ return d-.55; }
  let q=p+vec3f(.25*sin(p.y*2.3+p.x),.0,.2*sin(p.x*1.9));
  let a=cell(q*.95); let b=cell(q*2.1+7.); let c=cell(q*4.6+3.); let e=cell(q*10.+1.);
  return d-(.46*sqrt(1.-a*.96)+.21*sqrt(1.-b*.96)+.075*(1.-c)+.022*(1.-e)*(1.-a))+.30;
}`,[noise])])
function bake(renderer){
  const list=towers(),MAXB=128,data=new Float32Array(MAXB*TILES*4),count=[]
  for(let k=0;k<TILES;k++){const a0=k/TILES*Math.PI*2,a1=(k+1)/TILES*Math.PI*2,mid=(a0+a1)/2,half=Math.PI/TILES;let n=0
    for(const b of list){const D=Math.hypot(b[0],b[2]);let da=Math.atan2(b[0],b[2])-mid;da=Math.abs(Math.atan2(Math.sin(da),Math.cos(da)))
      if(da<half+(b[3]+1.6)/D&&n<MAXB){data.set(b,4*(k*MAXB+n));n++}}
    count.push(n)}
  const balls=new T.DataTexture(data,MAXB,TILES,T.RGBAFormat,T.FloatType);balls.needsUpdate=true
  const rt=new T.RenderTarget(PW,PH,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false});rt.texture.wrapS=T.RepeatWrapping
  const az0=uniform(0),span=uniform(2*Math.PI/TILES),row=uniform(0,'int'),cnt=uniform(0,'int')
  const mat=new T.NodeMaterial();mat.depthTest=mat.depthWrite=false;mat.fragmentNode=bakeWGSL(vec2(uv().x,uv().y),az0,span,row,cnt,texture(balls))
  const quad=new T.QuadMesh(mat),old=renderer.autoClear
  rt.scissorTest=true;renderer.autoClear=false
  for(let k=0;k<TILES;k++){az0.value=k/TILES*2*Math.PI;row.value=k;cnt.value=count[k]
    rt.viewport.set(k*PW/TILES,0,PW/TILES,PH);rt.scissor.set(k*PW/TILES,0,PW/TILES,PH)
    renderer.setRenderTarget(rt);quad.render(renderer)}
  renderer.setRenderTarget(null);renderer.autoClear=old
  return rt
}
const domeWGSL=wgslFn(/*wgsl*/`
fn paintSky(ray0:vec3f,vp:mat4x4f,sunD:vec3f,time:f32,holeR:f32,flash:f32,day:f32,arrive:f32,
  st:texture_2d<f32>,ss:sampler,ft:texture_2d<f32>,fs:sampler,pt:texture_2d<f32>,ps:sampler)->vec4f{
  let ray=normalize(ray0); let up=max(ray.y,.012);
  let q=ray.xz/up*307.; let c=sunD.xz/sunD.y*307.;
  var d=q-c; 
  let far=length(q);
  let ang=atan2(d.y,d.x);
  var r=length(d);
  let lobes=fbm2(vec2f(cos(ang),sin(ang))*3.1+r*.0016+vec2f(time*.05,3.))-.5;
  let fray=fbm2(q*.0085+vec2f(time*.12,0.))-.5;
  let rr=r*(1.+.75*lobes)+fray*mix(120.,420.,clamp(holeR/1500.,0.,1.))/(1.+far*.0005);
  // the cloud that was in the middle slides outward: area-preserving push
  let push=sqrt(max(r*r-min(holeR*holeR*.55,r*r*.80),1.));
  let sq=c+d/max(r,1.)*push; 
  let sray=normalize(vec3f(sq.x,307.,sq.y));
  let useRay=normalize(mix(ray,sray,smoothstep(.0,60.,holeR)*smoothstep(.02,.10,ray.y)));
  let clip=vp*vec4f(useRay,0.); let suv=clamp(clip.xy/max(clip.w,.001)*.5+.5,vec2f(.002),vec2f(.998));
  var storm=textureSampleLevel(st,ss,vec2f(suv.x,suv.y),0.).rgb;
  let sl=dot(storm,vec3f(.3,.6,.1));
  // storm palette: ink blue hollows, teal bodies, bruised violet, a cold break near the horizon
  let billow=smoothstep(.055,.19,sl); let crest=smoothstep(.15,.36,sl);
  let low=1.-smoothstep(.02,.30,ray.y);
  var s=mix(vec3f(.0075,.014,.030),vec3f(.050,.082,.118),billow);
  s=mix(s,vec3f(.21,.30,.36),crest*.85);
  s+=vec3f(.012,.003,.020)*(1.-billow)*(1.-low);
  // roll clouds under the deck, long torn strokes that keep the eye moving with the wind
  let sp=vec2f(atan2(ray.x,-ray.z)*3.2,ray.y*9.); let rw=fbm2(sp*vec2f(.9,1.6)+vec2f(-time*.10,1.));
  let roll=fbm2(sp*vec2f(1.0,2.2)+rw*1.5+vec2f(-time*.16,0.));
  s=mix(s,vec3f(.006,.012,.026),smoothstep(.50,.72,roll)*.72*smoothstep(.07,.20,ray.y));
  s+=vec3f(.050,.085,.105)*smoothstep(.40,.30,roll)*smoothstep(.05,.2,ray.y)*.8;
  // the cold break under the storm
  let gapl=exp(-pow((ray.y-.060)/.050,2.));
  s=mix(s,vec3f(.25,.355,.36)*(.55+.75*fbm2(vec2f(sp.x*1.6-time*.05,ray.y*26.))),gapl*.80);
  s+=(storm*vec3f(.8,.9,1.2)*.55+vec3f(.05,.07,.13)+vec3f(.16,.21,.36)*billow)*flash;
  // day
  let clipd=vp*vec4f(ray,0.); let duv=clamp(clipd.xy/max(clipd.w,.001)*.5+.5,vec2f(.002),vec2f(.998));
  let fair=textureSampleLevel(ft,fs,duv,0.).rgb;
  let h=clamp(ray.y,0.,1.);
  var blue=mix(vec3f(.60,.86,.98),vec3f(.13,.45,.93),smoothstep(.0,.32,h)); blue=mix(blue,vec3f(.035,.17,.62),smoothstep(.24,.85,h));
  let mu=max(dot(ray,sunD),0.);
  let fl=dot(fair,vec3f(.3,.6,.1)); let fsat=1.-smoothstep(.10,.42,(fair.b-fair.r)/max(fair.b,.01));
  var skyc=mix(blue,mix(vec3f(.60,.64,.90),vec3f(1.15,1.08,1.0),smoothstep(.25,.95,fl)),fsat*.85*smoothstep(.10,.32,h)*(1.-smoothstep(.80,.97,mu)));
  skyc+=vec3f(1.,.72,.36)*(.11*pow(mu,9.)+.16*pow(mu,70.));
  // towers
  let az=atan2(ray.x,ray.z)/6.2831853+1.; let el=(degrees(asin(clamp(ray.y,-1.,1.)))-(${E0}.))/(${E1-E0}.);
  let warp=vec2f(fbm2(vec2f(az*90.,el*14.+time*.06))-.5,fbm2(vec2f(az*90.+9.,el*14.-time*.05))-.5);
  let puv=vec2f(fract(az-time*.00035)+warp.x*.0010,clamp(el+warp.y*.004,.002,.998));
  let pw=textureSampleLevel(pt,ps,puv,0.); 
  let pa=pw.a*smoothstep(-.01,.05,el)*step(0.,el)*step(el,1.);
  let lit=pw.r; let ao=pw.g;
  let nearSun=pow(mu,14.);
  var cl=mix(vec3f(.27,.30,.66),vec3f(.50,.51,.86),smoothstep(.25,.95,ao));
  cl=mix(cl,vec3f(.86,.70,.80),smoothstep(.16,.44,lit)*.75);
  cl=mix(cl,vec3f(.93,.86,.84),smoothstep(.42,.66,lit)); cl=mix(cl,vec3f(1.05,1.0,.92),smoothstep(.70,.96,lit)*smoothstep(.2,.7,ao));
  cl+=vec3f(1.3,.95,.55)*pw.b*(.08+.55*nearSun);
  cl=mix(cl,vec3f(.62,.80,.98),.80*(1.-smoothstep(.02,.24,el)));
  var dayc=mix(skyc,cl,pa);
  // sun
  let sang=acos(clamp(dot(ray,sunD),-1.,1.));
  let disc=smoothstep(.0225,.0185,sang);
  dayc=mix(dayc,vec3f(4.6,3.3,1.5),disc*arrive);
  dayc+=vec3f(1.5,1.0,.45)*arrive*(exp(-sang*26.)*.50+.12*exp(-sang*6.));
  // same towers brooding in the storm
  let stc=mix(vec3f(.010,.018,.036),vec3f(.052,.085,.118),smoothstep(.10,.95,lit)*smoothstep(.3,1.,ao))+vec3f(.20,.26,.42)*flash*lit*.5;
  s=mix(s,mix(stc,vec3f(.10,.150,.170),(1.-smoothstep(-.02,.13,el))*.7),pa*.72*(1.-smoothstep(.34,.66,el)));
  // torn edge
  let soft=mix(24.,240.,clamp(holeR/2400.,0.,1.));
  var open=smoothstep(soft,-soft*.4,rr-holeR)*step(1.,holeR);
  let band=exp(-pow((rr-holeR*1.03-soft*.7)/(soft*1.5+holeR*.10),2.))*step(1.,holeR);
  let shred=smoothstep(.35,.75,fbm2(vec2f(cos(ang),sin(ang))*(5.+r*.0022)-time*.5));
  let away=1./(1.+far*.00006);
  s=s*(1.+day*.6);
  s+=(vec3f(1.9,1.25,.55)*band*(.35+.9*shred)+vec3f(.35,.30,.42)*exp(-max(rr-holeR,0.)/(260.+holeR*.35))*step(1.,holeR))*away;
  // shafts leaving the hole
  let sx=fbm2(vec2f(cos(ang),sin(ang))*3.6+vec2f(time*.3,7.));
  s+=vec3f(.9,.66,.34)*smoothstep(.48,.80,sx)*exp(-max(rr-holeR,0.)/(420.+holeR*.4))*step(1.,holeR)*.45;
  open=max(open,smoothstep(.55,1.,day));
  var col=mix(s,dayc,open);
  // horizon belongs to the land's haze
  let hz=mix(vec3f(.066,.104,.126),vec3f(.62,.82,.99),max(day,open*.6));
  col=mix(hz,col,smoothstep(-.012,.045,ray.y));
  return vec4f(col,1.);
}`,[noise])

export async function createSky(renderer,scene){
  const fields=await prepareSky()
  const eyeCam=new T.PerspectiveCamera(60,16/9,.05,9000)
  const mk=async o=>{const holder=new T.Scene(),w=createWeather({...o,transition:0,flashes:false,seed:o.seed});const st={...w.update(0,{x:0,z:0})};st.flow={x:st.flow.x,y:st.flow.y,z:st.flow.z}
    const sky=await createWeatherSky({renderer,camera:eyeCam,scene:holder,fields,quality:'high'});return{sky,base:st}}
  const storm=await mk({preset:{clouds:.93,speed:13,rain:.75,fog:.03,storm:1,snow:0},seed:12,direction:262,hour:15.6,day:200,
    cloudscape:{bearing:70,spacing:270,development:.85,streets:.35,shelf:.5,cirrus:0,ripples:0,stratus:.0}})
  const fair=await mk({preset:{clouds:.36,speed:3,rain:0,fog:0,storm:0,snow:0},seed:41,direction:250,hour:15.6,day:200,
    cloudscape:{bearing:30,spacing:360,development:.5,streets:.2,shelf:0,cirrus:.55,ripples:.25,stratus:0}})
  for(const s of [storm,fair]){s.base.sun={x:SUN.x,y:SUN.y,z:SUN.z}}
  const at=(b,t,k)=>{const trav=t*b.speed*1.531*k,be=(b===storm.base?262:250)*Math.PI/180
    return{...b,time:t,airTravel:b.airTravel+t*b.speed*.306*k,flow:{x:b.flow.x-Math.sin(be)*trav,y:b.flow.y,z:b.flow.z+Math.cos(be)*trav}}}
  const pano=bake(renderer)
  const vp=uniform(new T.Matrix4()),holeR=uniform(0),day=uniform(0),arrive=uniform(0)
  const st=texture(storm.sky.reflection.skyTexture.value),ft=texture(fair.sky.reflection.skyTexture.value)
  const dome=new T.Mesh(new T.SphereGeometry(1,64,40),new T.MeshBasicNodeMaterial({side:T.BackSide,depthWrite:false}))
  {const dir=positionLocal,clip=cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(dir,0)))
   dome.material.vertexNode=vec4(clip.xy,clip.w.mul(.999999),clip.w)
   dome.material.outputNode=vec4(domeWGSL(varying(dir),vp,U.sun,U.time,holeR,U.flash,day,arrive,st,sampler(st),ft,sampler(ft),texture(pano.texture),sampler(texture(pano.texture))).rgb,1)
   dome.frustumCulled=false;dome.renderOrder=900;scene.add(dome)}
  // rain and lightning
  const squall=await createSquall(renderer);squall.attach(scene)
  const b0=B0.clone();b0.y=ground(b0.x,b0.z)+R*1.7
  const strikes=createDirectedStrikes({scene,groundAt:ground,lightPoints:3,radiance:22,glow:.45,minPixels:2.2,strikes:[
    {time:0,seed:5,ground:true,start:{x:-330,y:330,z:-330},end:{x:-262,y:ground(-262,-290),z:-290},forks:9,strength:.9,afterglow:.45,
      branches:[{height:[60,150],bearing:60,spread:70,strength:.8},{height:[45,190],bearing:250,spread:80,strength:.7}]},
    {time:STRIKE,seed:21,ground:true,width:.10,sway:.05,forks:7,start:{x:-26,y:320,z:-120},via:[{x:b0.x-1.0,y:9,z:-3.0}],end:{x:b0.x,y:b0.y,z:b0.z},discharge:.17,afterglow:.42,
      branches:[{height:[2.6,9],bearing:300,spread:4,strength:.7},{height:[4,14],bearing:70,spread:6,strength:.6}]},
    {time:1.93,seed:8,ground:true,start:{x:210,y:330,z:-520},end:{x:150,y:ground(150,-470),z:-470},forks:8,strength:.75}
  ]})
  const inert=o=>o.traverse?.(m=>{const q=m.material;if(!q||q===dome.material||!q.transparent||q.userData.kept)return;q.userData.kept=1
    const add=q.blending===T.AdditiveBlending;if(q.blending===T.CustomBlending){q.blendSrcAlpha=T.ZeroFactor;q.blendDstAlpha=T.OneFactor;return}
    q.blendSrc=q.premultipliedAlpha?T.OneFactor:T.SrcAlphaFactor;q.blendDst=add?T.OneFactor:T.OneMinusSrcAlphaFactor;q.blendSrcAlpha=T.ZeroFactor;q.blendDstAlpha=T.OneFactor;q.blending=T.CustomBlending;q.needsUpdate=true})
  const lit={},dirv=new T.Vector3()
  return {strikes,storm,fair,pano,dome,squall,
    update(camera,t){
      camera.updateMatrixWorld();camera.getWorldDirection(dirv)
      // The volume camera looks slightly wider and never below the horizon.
      const pitch=Math.asin(clamp(dirv.y,-1,1)),yaw=Math.atan2(dirv.x,dirv.z),pp=clamp(pitch+(pitch<.12?.12-pitch:0),.12,1.35)
      eyeCam.fov=Math.min(100,camera.fov*1.16+Math.max(0,pp-pitch)*60);eyeCam.position.set(camera.position.x,Math.max(1,camera.position.y),camera.position.z)
      eyeCam.lookAt(eyeCam.position.clone().add(V(Math.sin(yaw)*Math.cos(pp),Math.sin(pp),Math.cos(yaw)*Math.cos(pp))))
      eyeCam.updateProjectionMatrix();eyeCam.updateMatrixWorld(true)
      const view=eyeCam.matrixWorldInverse.clone();view.setPosition(0,0,0);vp.value.multiplyMatrices(eyeCam.projectionMatrix,view)
      strikes.setTime(t)
      const h=hole(t);holeR.value=h;day.value=ss(12.3,13.4,t);arrive.value=ss(ARRIVE-.12,ARRIVE+.1,t)
      const rain=.95*(1-ss(ARRIVE,12.2,t)),cur=strikes.applyTo({...at(storm.base,t,1.6),rain,front:rain*.6,windX:-7,windZ:1.6,wind:1.5},lit)
      if(t<13.4){storm.sky.invalidateHistory();storm.sky.update(cur)}
      if(t>ARRIVE-.05){fair.sky.invalidateHistory();fair.sky.update(at(fair.base,t,1))}
      st.value=storm.sky.reflection.skyTexture.value;ft.value=fair.sky.reflection.skyTexture.value
      squall.advect({...cur},t);squall.update(camera,cur,null,'high');strikes.update(camera,{height:1080});inert(scene)
      let f=0;for(const l of strikes.lights)f=Math.max(f,l.intensity)
      return {flash:f,rain,main:strikes.lights[1].intensity}
    }}
}
