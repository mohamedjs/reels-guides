import * as T from 'three/webgpu'
import {createWorld} from './world.js'
import {createSky} from './sky.js'
import {createRobot,RL} from './robot.js'
import {createFx} from './fx.js'
import {createPost} from './post.js'
import {shot} from './shots.js'
import {U} from './light.js'
import {ball,hips,wind,front,hole,ground,ss,K,lerp,clamp,pulse,SUN,STRIKE,KICK,ARRIVE,R,B1,DH,joyHop,ballRaw} from './story.js'

const renderer=new T.WebGPURenderer({antialias:false,powerPreference:'high-performance'})
renderer.setPixelRatio(1);renderer.setSize(1920,1080);renderer.toneMapping=T.NoToneMapping
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
document.body.append(renderer.domElement)
await renderer.init()
const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,16/9,.05,6000)
scene.background=null
const world=createWorld(scene),robot=createRobot(scene),fx=createFx(scene),sky=await createSky(renderer,scene),post=createPost(renderer)
const actorsAt=t=>{const h=robot.base(t).hp,b=ballRaw(t),l=[{id:'robot',x:h.x,y:ground(h.x,h.z)+joyHop(t),z:h.z,radius:.25,height:.95}]
  if(t<KICK+.25)l.push({id:'ball',x:b.x,y:b.y-R-.02,z:b.z,radius:R*.86,height:R*1.8});return l}
// The bent-grass trail is always rebuilt from the same short history, so any frame can be asked for directly.
function contactsTo(i){
  world.contacts.clear();const from=Math.max(0,i-20)
  world.contacts.advance(0,actorsAt(from/30))
  for(let k=from+1;k<=i;k++)world.contacts.advance(1/30,actorsAt(k/30))
}
const v4=new T.Vector4()
function draw(i){
  const t=i/30,s=shot(t)
  camera.fov=s.fov;camera.position.copy(s.pos);camera.up.set(Math.sin(s.roll),Math.cos(s.roll),0);camera.lookAt(s.look);camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
  U.time.value=t;U.front.value=front(t)
  const info=sky.update(camera,t)
  U.flash.value=info.flash*(t<1.5?.55:t<3?.5:1)
  fx.update(t);const pose=robot.pose(t)
  // the robot stands in the same wave as the plants
  const f=-((pose.hp.x-B1.x)*DH.x+(pose.hp.z-B1.z)*DH.z),lit=ss(0,4,front(t)-f);RL.lit.value=lit
  world.fl.intensity=U.flash.value*3.2;world.key.intensity=1;world.hemi.intensity=lerp(.62,1.7,ss(12.2,13.2,t));
  world.lamp.position.copy(U.ballPos.value).y+=.12;world.lamp.intensity=U.ballGlow.value*1.7*(t>ARRIVE?0:1)
  contactsTo(i)
  world.update(camera,t,wind(t),lerp(.55,.0,ss(12.2,13.2,t)))
  v4.set(SUN.x,SUN.y,SUN.z,0).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
  const on=v4.w>0?1:0;post.sun.value.set(v4.x/v4.w*.5+.5,.5-v4.y/v4.w*.5,on*ss(ARRIVE,ARRIVE+.5,t)*lerp(.55,.12,ss(12.0,12.9,t)),0)
  post.day.value=ss(12,13.3,t);post.flash.value=U.flash.value
  post.expo.value=K(t,[[0,1.14],[1.9,1.14],[4.5,1.16],[9.05,1.24],[11.2,1.25],[11.45,1.12],[12.6,1.0],[13.4,.98]])
  post.render(scene,camera)
}

window.film={renderer,scene,camera,sky,world,robot,post,U,RL}
let queue=Promise.resolve()
window.renderFrame=i=>queue=queue.then(async()=>{
  draw(clamp(i|0,0,449));await renderer.backend.device.queue.onSubmittedWorkDone()
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
})
draw(0);await renderer.backend.device.queue.onSubmittedWorkDone()
draw(400);await renderer.backend.device.queue.onSubmittedWorkDone()
window.sceneReady=true
