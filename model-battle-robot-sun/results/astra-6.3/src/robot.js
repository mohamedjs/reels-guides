import * as T from 'three/webgpu'
import {wgslFn,vec3,normalWorld,positionWorld,positionLocal,cameraPosition,uniform} from 'three/tsl'
import {scene,action,ball,time,flash,wake,day,v,TAU,PI,key,mix,s,clamp,K,footX} from './stage.js'
const {sin,cos,sqrt,abs}=Math
const light=wgslFn(`fn enamel(n:vec3f,p:vec3f,eye:vec3f,b:vec3f,albedo:vec3f,flash:f32,w:f32,d:f32,t:f32)->vec3f{
 let e=normalize(eye-p);
 let l=normalize(mix(vec3f(-.42,.64,-.6),vec3f(.85,.51,-.3),d));
 let nl=dot(n,l);
 let rim=1.-max(0.,dot(e,n));
 let f=normalize(b-p);
 let g=w*(1.-smoothstep(10.65,11.3,t))*min(1.,3.6/(1.+distance(p,b)*distance(p,b)));
 let warm=smoothstep(-.28,.38,dot(n,f))*g;
 let a=mix(vec3f(.2,.26,.47),vec3f(.49,.57,.7),d);
 let top=smoothstep(-.18,-.12,nl)*.44+smoothstep(.48,.54,nl)*.46;
 let sky=mix(vec3f(.42,.79,1.25),vec3f(1.44,1.19,.76),d);
 var c=albedo*(a+sky*top+flash*vec3f(1.7,2.1,3.)+warm*vec3f(2.,.72,.09));
 c+=vec3f(.03,.035,.057)*smoothstep(.2,.25,n.y);
 c+=vec3f(1.1,.37,.04)*warm*(.06+smoothstep(.48,.8,rim));
 c+=sky*(.15+.53*smoothstep(-.21,.25,nl))*smoothstep(.55,.85,rim);
 c+=vec3f(.78,.93,1.)*smoothstep(.955,.97,dot(n,normalize(e+vec3f(-.24,.88,.28))))*.51;
 return c;
}`)
const materials=new Map()
function paint(color){
 if(color.isMaterial)return color
 if(!materials.has(color)){
 let m=new T.MeshBasicNodeMaterial({side:T.FrontSide})
 const a=new T.Color(color)
 m.colorNode=light(normalWorld,positionWorld,cameraPosition,ball,vec3(a.r,a.g,a.b),flash,wake,day,time)
 materials.set(color,m)
 }
 return materials.get(color)
}
const black=0x172036,iron=0x3f5167,white=0xfff3dc,orange=0xff700e,red=0xff2031,yellow=0xffbe13
const glow=new T.MeshBasicMaterial({color:new T.Color(.08,2.65,3.1)})
const ruby=new T.MeshBasicMaterial({color:new T.Color(4,.18,.02)})
const outline=new T.MeshBasicMaterial({color:0x0a1026,side:T.BackSide})
function group(parent,x=0,y=0,z=0){let g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
function shape(g,geo,m,x=0,y=0,z=0,ink=.009){
 let o=new T.Mesh(geo,paint(m));g.add(o);o.position.set(x,y,z)
 if(ink){
   const edges=geo.clone(),a=edges.attributes.position,n=edges.attributes.normal
   for(let i=0;i<a.count;i++)a.setXYZ(i,a.getX(i)+n.getX(i)*ink,a.getY(i)+n.getY(i)*ink,a.getZ(i)+n.getZ(i)*ink)
   o.add(new T.Mesh(edges,outline))
 }
 return o
}
function egg(g,m,x,y,z,w,h,d,power=1,ink=.009){
 let geo=new T.SphereGeometry(1,48,32),a=geo.attributes.position,n=geo.attributes.normal
 const pow=(x,e)=>Math.sign(x)*abs(x)**e
 for(let i=0;i<a.count;i++){
   let q=v().fromBufferAttribute(a,i)
   a.setXYZ(i,w*pow(q.x,power),h*pow(q.y,power),d*pow(q.z,power))
   q.set(pow(q.x,2-power)/w,pow(q.y,2-power)/h,pow(q.z,2-power)/d).normalize()
   n.setXYZ(i,...q)
 }
 return shape(g,geo,m,x,y,z,ink)
}
function cyl(g,m,x,y,z,r,h,ink=.006){
 return shape(g,new T.CylinderGeometry(r,r,h,36),m,x,y,z,ink)
}
function button(g,m,x,y,z,r,h){let b=cyl(g,m,x,y,z,r,h,.003);b.rotation.x=PI/2;return b}
function joint(g,a,b,r,m){
 let piece=cyl(g,m,0,0,0,r,1,0)
 return (a,b)=>{
  piece.position.lerpVectors(a,b,.5)
  piece.scale.y=a.distanceTo(b)
  piece.quaternion.setFromUnitVectors(v(0,1,0),b.clone().sub(a).normalize())
 }
}
const face=uniform(new T.Vector4())
const visor=new T.MeshBasicNodeMaterial()
visor.colorNode=wgslFn(`fn mask(p:vec3f,n:vec3f,eye:vec3f,state:vec4f,light:vec3f,w:f32)->vec3f{
 let u=p.xy;
 let a=abs(u.x-state.z);
 let joy=state.x;
 let surprise=state.y;
 let blink=state.w;
 let lid=vec2f(a-.186,u.y-.021);
 let y=lid.y+min(1.,pow(abs(lid.x)/.087,2.))*.079-.038;
 let happy=length(vec2f(max(0.,abs(lid.x)-.085),y))-.023;
 let z=length(vec2f(lid.x,max(0.,abs(lid.y)-.056)))-.046;
 let roundEye=length(lid*vec2f(1.,.81))-.087;
 let led=mix(mix(z,happy,joy),roundEye,surprise);
 let eyes=mix(led,length(vec2f(max(abs(lid.x)-.074,0.),lid.y))-.009,blink);
 let curve=length(vec2f(max(0.,a-.069),u.y+.105-min(.04,a*a*7.)))-.013;
 let o=abs(length(vec2f(a,(u.y+.114)*.84))-.03)-.011;
 let mark=min(eyes,mix(curve,o,surprise));
 let e=normalize(eye);
 let r=1.-max(0.,dot(e,n));
 var c=vec3f(.004,.009,.026)+vec3f(.021,.045,.068)*smoothstep(.09,.105,u.y-u.x*.16);
 c+=vec3f(.035,.1,.13)*pow(r,2.);
 c+=vec3f(.11,.18,.26)*smoothstep(.965,.985,dot(n,normalize(e+vec3f(-.26,.59,.03))));
 c+=vec3f(1.,.4,.025)*w*.58*pow(max(0.,dot(n,normalize(e+normalize(light)))),39.);
 c+=vec3f(.04,1.75,2.1)*(1.-smoothstep(-.003,.003,mark)+.24*exp(-max(0.,mark)*41.));
 let cheek=length(vec2f(max(0.,abs(a-.284)-.036),u.y+.085))-.013;
 c+=vec3f(1.45,.17,.061)*(1.-smoothstep(-.003,.003,cheek));
 return c;
}`)(positionLocal,normalWorld,cameraPosition.sub(positionWorld),face,ball.sub(positionWorld),wake)
const torso=group(scene),head=group(scene)
egg(torso,black,0,-.17,0,.29,.18,.26)
egg(torso,white,0,.032,0,.357,.355,.302,.85)
button(torso,black,0,0,.3,.116,.028)
button(torso,orange,0,0,.317,.097,.018)
button(torso,glow,0,0,.331,.056,.016)
egg(torso,red,0,.298,0,.422,.127,.368,.66)
egg(torso,0xc31631,0,.237,0,.404,.072,.355,.68)
egg(torso,red,-.15,.291,-.289,.139,.114,.127)
egg(head,white,0,0,0,.655,.497,.494,.77,.014)
egg(head,orange,0,-.022,.222,.603,.418,.349,.76)
egg(head,black,0,-.03,.272,.579,.391,.324,.73)
egg(head,visor,0,-.024,.312,.548,.35,.313,.74,0)
for(let q of [-1,1]){
 let ear=group(head,.627*q,-.015,-.028);ear.rotation.y=q*PI/2
 button(ear,black,0,0,0,.275,.102)
 button(ear,orange,0,0,.064,.248,.086)
 button(ear,yellow,0,0,.112,.196,.025)
 button(ear,black,0,0,.133,.13,.019)
 button(ear,glow,0,0,.148,.081,.014)
 for(let a of [-.65,0,.65])egg(ear,iron,sin(a)*.17,cos(a)*.17,.126,.013,.013,.009,1,0)
}
const aerial=group(head,-.32,.388,-.068)
cyl(aerial,iron,0,.112,0,.019,.224)
egg(aerial,black,0,.034,0,.083,.083,.083)
egg(aerial,ruby,0,.25,0,.068,.068,.068)
for(let i=-1;i<=1;i++)egg(head,iron,i*.08,-.091,-.5,.018,.072,.009,.65,0)
const boot=[],arm=[]
for(let q of [1,-1]){
 const f=group(scene)
 egg(f,black,0,-.088,0,.298,.074,.17,.57)
 egg(f,orange,.009,-.018,0,.304,.122,.17,.68)
 egg(f,yellow,.203,-.027,0,.126,.105,.171,.71,.004)
 cyl(f,black,-.072,.072,0,.138,.062)
 const cuff=cyl(f,white,-.072,.113,0,.146,.066)
 const knee=egg(scene,black,0,0,0,.104,.107,.104)
 const upper=joint(scene,0,0,.081,iron),lower=joint(scene,0,0,.076,iron)
 boot.push({q,f,knee,upper,lower})
 const palm=group(scene),elbow=egg(scene,black,0,0,0,.093,.093,.093)
 egg(palm,black,0,0,0,.125,.137,.126,.77)
 egg(palm,iron,.095,.025,.02*q,.057,.079,.072)
 cyl(palm,orange,0,.118,0,.14,.119)
 cyl(palm,white,0,.169,0,.143,.041)
 const cap=egg(scene,orange,0,0,0,.131,.14,.14)
 arm.push({q,palm,elbow,cap,upper:joint(scene,0,0,.075,iron),lower:joint(scene,0,0,.074,iron)})
}
// Two independent scarf tails with a travelling fold and a sunlit selvage.
const tails=[0,1].map(j=>{
 const g=new T.PlaneGeometry(1,1,32,4),m=paint(j?0xe71a38:red)
 m.side=T.DoubleSide
 let o=shape(scene,g,m,0,0,0,0);o.frustumCulled=false
 return g
})
function scarf(t,x,y,run){
 for(let j=0;j<2;j++){
 let g=tails[j],a=g.attributes.position
 for(let i=0;i<a.count;i++){
   let u=(i%33)/32,h=Math.floor(i/33)/4-.5
   let r=u*(j?.99:1.87)*(1-day.value*.31)
   let phase=r*5.82-t*9.73+j*.9
   let yy=r*(.075+run*.077-.19*day.value)+(.14*sin(phase)+.044*sin(phase*1.63))*u-j*.156*u
   a.setXYZ(i,x-.19-r+h*.079,y+.272+yy+h*(.22-.066*j),-.162+sin(phase*.71)*u*.16+.24*u+h*.18*cos(phase))
 }
 a.needsUpdate=true;g.computeVertexNormals()
 }
}
function gait(a){
 // Positions in the support interval subtract the exact travel of the pelvis.
 let u=(a+1)%1
 const x=u<.395?.642-u*2.28:key(u,.395,-.2586,.58,-.682,.7,-.57,.84,.143,.968,.687,1,.642)
 let y=key(u,0,.236,.115,.162,.395,.162,.62,.56,.76,.446,.934,.277,1,.236)
 let roll=key(u,0,.18,.115,0,.395,0,.589,-1.08,.745,-.44,.912,.36,1,.18)
 return [x,y,roll]
}
export function animateRobot(t){
 let {body:x,u}=action(t),dt=t-K
 const shock=s(3.5,3.64,t)*(1-s(3.92,4.24,t)),jump=sin(PI*s(3.54,4.08,t))
 const start=s(9.06,9.35,t),run=1-s(3.5,3.68,t)+start*(1-s(10.27,K,t))
 const phase=t<5?u:1+(x-footX)/2.28%1
 const stride=cos(phase*TAU),load=s(8.77,9.14,t)*(1-start)
 const launch=s(-.27,-.07,dt)*(1-s(.04,.38,dt)),follow=s(-.06,.186,dt)*(1-s(.25,.68,dt))
 let y=.884+run*(.035+.091*cos((phase+.036)*2*TAU))+.017*sin(6*t)+.579*jump-.146*load
 y+=key(t,3.49,0,3.558,-.116,3.71,0,4,0,4.1,-.133,4.32,0,4.67,-.064,5.7,0,8.8,0,10.12,0,10.33,-.123,10.58,.087,10.94,-.119,11.39,0)
 const lean=run*.185-shock*.41+load*.47+launch*.29-follow*.49
 torso.position.set(x,y,0);torso.rotation.set(0,1.17+.66*s(10.43,11.19,t)-.27*stride*run,-lean,'ZYX')
 const look=key(t,0,.09,2,.14,3.5,.18,3.72,-.07,4.34,.33,6.25,.337,7.7,.207,7.94,.162,8.44,-.504,8.7,-.377,8.96,.27,9.4,.15,10.46,.25,10.82,-.42,11.4,-.482)
 head.position.set(x+.55*sin(lean),y+.699-.33*abs(lean)**1.5,.035*run*sin(TAU*phase))
 head.rotation.set(look+.045*run*sin(phase*2*TAU),key(t,0,.965,2.7,.82,3.54,1.01,3.97,.75,6,1.217,7.69,1.375,8.12,1.14,8.47,1.18,9.3,1.05,10.56,1.32,11.7,1.84),-.084*stride*run+.15*shock-.082*sin(5*t)*(1-run),'YXZ')
 aerial.rotation.z=.31+.18*run*sin(phase*2*TAU)+.31*shock+.081*sin(t*7)
 face.value.set(key(t,0,1,1.3,1,1.51,0,1.83,0,2.08,1,3.48,1,3.58,0,8.59,0,8.84,1,9.06,0,10.83,1),
 key(t,3.51,0,3.59,1,6,1,7.93,.77,8.55,.95,8.74,0),.04*run,key(t,3.47,0,3.53,1,3.63,0,4.04,0,4.11,1,4.2,0,8.56,0,8.63,1,8.73,0))
 scarf(t,x,y,run)
 torso.updateMatrixWorld()
 for(let {q,f,knee,upper,lower} of boot){
   const step=footAt(t,q)
   f.position.set(step.x,step.y,step.z);f.rotation.z=step.a
   const hip=v(x,y-.156,q*.158),ankle=f.localToWorld(v(-.072,.127,0))
   const pole=ankle.clone().sub(hip),l=pole.length()
   knee.position.lerpVectors(hip,ankle,.5).addScaledVector(v(-pole.y,pole.x,0).normalize(),Math.sqrt(Math.max(.001,.352**2-l*l*.25)))
   upper(hip,knee.position);lower(knee.position,ankle)
 }
 for(let {q,palm,elbow,cap,upper,lower} of arm){
   let a=torso.localToWorld(v(-q*.376,.124,0))
   cap.position.copy(a)
   let swing=-q*stride*run
   const wave=q===1?s(11.57,12.26,t):0
   let bend=swing*1.03+.28+shock*2.09-launch*q*1.18+follow*q*1.4
   let spread=.26+shock*.5+launch*.66+.087*sin(t*5+q)
   let b=a.clone().addScaledVector(v(sin(bend-.42),-cos(bend-.42),q*spread).normalize(),.36)
   let c=b.clone().addScaledVector(v(sin(bend+.44),-cos(bend+.44),q*spread*.7).normalize(),.336)
   let wag=sin((t-11.96)*9.27)
   b.lerp(a.clone().add(v(.15,.194,.413)),wave)
   c.lerp(b.clone().add(v(.154+.12*wag,.442-.198*wag,.218*wag+.226)),wave)
   elbow.position.copy(b);palm.position.copy(c);palm.scale.setScalar(1+.272*wave)
   palm.quaternion.setFromUnitVectors(v(0,1,0),b.clone().sub(c).normalize())
   upper(a,b);lower(b,c)
 }
}

export function footAt(t,q){
   const {body:x,u}=action(t),dt=t-K
   const phase=t<5?u:1+(x-footX)/2.28%1
   const start=s(9.06,9.35,t),jump=sin(PI*s(3.54,4.08,t))
   const right=q===1
   let [dx,h,a]=gait(phase+(right?0:.5))
   const stand=1-s(3.5,3.77,t)+start
   dx=mix(.069+.165*q+.226*q*jump,dx,stand)
   h=mix(.162+.31*jump,h,stand);a=mix(.54*jump*q,a,stand)
   if(t>4&&t<9.29)dx+=(-2.63-x)*s(4,4.083,t)*(1-s(9.14,9.29,t))
   if(dt>-.33){
    let u=s(-.33,-.215,dt)
    if(right){
     dx=mix(dx,key(dt,-.266,-.4,-.159,-.802,-.068,-.184,0,.628,.132,.876,.3,.619,.55,.233),u)
     h=mix(h,key(dt,-.266,.219,-.159,.698,-.061,.278,0,.218,.153,.994,.31,.795,.55,.162),u)
     a=mix(a,key(dt,-.26,-.49,-.159,-1.14,-.053,-.23,0,.156,.178,1.14,.55,0),u)
    }else{
     // Bring the final support foot forward in the air, then lock it to the turf.
     u=s(-.31,-.162,dt)
     let reach=key(dt,-.27,-.16,-.138,.642,-.098,.58)
     dx=mix(dx,mix(reach,footX+.079-x,s(-.127,-.073,dt)),u)
     h=mix(h,key(dt,-.3,.48,-.15,.269,-.074,.162),u)
     a=mix(a,key(dt,-.3,-.45,-.15,.29,-.074,0),u)
    }
   }
   return {x:x+dx,y:h,z:q*.185,a}
}
