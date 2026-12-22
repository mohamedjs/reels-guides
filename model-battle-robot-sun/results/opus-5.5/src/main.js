import * as THREE from 'three/webgpu'
import { pass, uniform, color, vec3, vec4, float, mix, smoothstep, positionLocal, positionWorld, mx_noise_float, uv, length, dot, max, clamp as tclamp, screenUV, pow } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { createGrass, createWildflowers, createPlantContacts, createObstacleMask } from 'weedsjs'
import { createWeather, createWeatherSky, createSquall, createDirectedStrikes } from 'allweatherjs'
import { buildTimeline, T, FPS, clamp, lerp, smooth, easeOut, BALL_R, SUN_ELEV } from './story.js'
import { createRobot } from './robot.js'
import { cameraAt, shotAt } from './camera.js'

const W = 1920, H = 1080
const renderer = new THREE.WebGPURenderer({ antialias: true })
renderer.setPixelRatio(1); renderer.setSize(W, H)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.0
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
document.body.append(renderer.domElement)
await renderer.init()

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 20000)
scene.add(camera)

// ---------------- weather records ----------------
const HOUR = 17, DAY = 200, SEED = 23, DIR = 60
const cloudscape = { bearing: 20, spacing: 820, development: 1, streets: .25, shelf: .6, cirrus: .12, ripples: .05, stratus: .12 }
const stormW = createWeather({ preset: 'storm', hour: HOUR, day: DAY, seed: SEED, direction: DIR, transition: 0, flashes: false, cloudscape })
const storm = structuredClone({ ...stormW.update(0) })
storm.clouds = 0.9
const fairW = createWeather({ preset: { clouds: .5, speed: 4, rain: 0, fog: .02 }, hour: HOUR, day: DAY, seed: SEED, direction: DIR, transition: 0, flashes: false, cloudscape })
const fair = structuredClone({ ...fairW.update(0) })
const baseCS = stormW.state.cloudscape
const cs = { ...baseCS, opening: null }
const sunDir = new THREE.Vector3(storm.sun.x, storm.sun.y, storm.sun.z)

// stage: story +X = sun azimuth
const stage = new THREE.Group()
stage.rotation.y = Math.atan2(-sunDir.z, sunDir.x)
scene.add(stage)
stage.updateMatrixWorld()
const toWorld = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(stage.matrixWorld)
const storySun = sunDir.clone().applyQuaternion(stage.quaternion.clone().invert())

const tl = buildTimeline()

// ---------------- terrain ----------------
function heightAt(x, z) { // story coords
  const r = Math.hypot(x, z)
  const near = 0.18 * Math.sin(x * 0.21 + 0.4) * Math.sin(z * 0.17 + 1.1) * smooth(6, 20, r)
  const side = smooth(70, 420, Math.abs(z)) * (40 + 30 * Math.sin(x * 0.006 + 1.2) + 14 * Math.sin(x * 0.019 + z * 0.004))
  const far = smooth(500, 1600, x) * (70 + 50 * Math.sin(z * 0.004 + 0.5))
  const back = smooth(200, 900, -x) * (60 + 40 * Math.sin(z * 0.005))
  const roll = (2.5 * Math.sin(x * 0.03 + 0.7) * Math.sin(z * 0.025) + 1.4 * Math.sin(x * 0.071 - z * 0.05)) * smooth(25, 80, r)
  return near + side + far + back + roll
}
const groundAtWorld = (wx, wz) => { const p = new THREE.Vector3(wx, 0, wz).applyMatrix4(stage.matrixWorld.clone().invert()); return heightAt(p.x, p.z) }

const contacts = createPlantContacts({ capacity: 2 })
const camDiscs = []
for (let i = 0; i < 369; i += 2) { const p = shotAt(i / FPS, tl).pos; if (p[1] < 0.8) camDiscs.push({ x: p[0], z: p[2], radius: 0.05 }) }
const camMask = createObstacleMask(camDiscs, { clearance: 0.0, reach: 0.75, cellSize: 1 })
const trackScale = (x, z) => 1 - 0.38 * (1 - smooth(0.3, 1.2, Math.abs(z))) * smooth(-9, -7, x) * (1 - smooth(4.5, 6, x))
const grass = createGrass({ style: 'painterly', extent: 90, distance: 40, height: 0.46, seed: 144, heightAt, contacts, seedHeads: 0.1,
  densityAt: (x, z) => camMask.densityAt(x, z) > 0 ? 1 : 0.5, heightScaleAt: (x, z) => (0.22 + 0.78 * camMask.heightScaleAt(x, z)) * trackScale(x, z) })
stage.add(grass.group)

// wave + trail uniforms shared by ground and robot light
const uWave = uniform(0)          // radius of daylight wave (story metres from wave centre)
const uWaveC = uniform(new THREE.Vector2(0, 0))
const uTrail0 = uniform(new THREE.Vector2(tl.rollStart, 0)), uTrailX = uniform(tl.rollStart)
const uGold = uniform(0)

const groundGeo = new THREE.PlaneGeometry(4000, 4000, 400, 400).rotateX(-Math.PI / 2)
{
  const p = groundGeo.attributes.position
  // concentrate resolution near origin
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i)
    const f = v => Math.sign(v) * 2000 * Math.pow(Math.abs(v) / 2000, 2.2)
    x = f(x) + 400; z = f(z)
    p.setXYZ(i, x, heightAt(x, z), z)
  }
  groundGeo.computeVertexNormals()
}
const groundMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 })
{
  const xz = positionLocal.xz
  const base = grass.groundColorNode(xz)
  const n = mx_noise_float(vec3(xz.x.mul(0.05), 0, xz.y.mul(0.05))).mul(0.5).add(0.5)
  const n2 = mx_noise_float(vec3(xz.x.mul(0.4), 1.3, xz.y.mul(0.4))).mul(0.5).add(0.5)
  const far = smoothstep(30, 140, length(xz))
  const meadow = mix(color(0x2f5a22), color(0x6f8f2c), n).mul(mix(0.8, 1.15, n2))
  const g0 = mix(base, meadow, far)
  // golden trail behind the rolling ball
  const dx = xz.x.sub(uTrail0.x)
  const along = smoothstep(-0.4, 0.0, dx).mul(smoothstep(0.0, -0.6, xz.x.sub(uTrailX)))
  const trail = along.mul(smoothstep(0.9, 0.2, xz.y.abs())).mul(uGold)
  const d = length(xz.sub(uWaveC))
  const lit = smoothstep(uWave.add(30), uWave.sub(30), d)
  const edge = smoothstep(45, 0, d.sub(uWave).abs()).mul(smoothstep(0, 40, uWave))
  const sunny = mix(g0, mix(color(0x6fa83a), color(0xc9c04a), n.mul(0.6)), lit.mul(0.55)).add(color(0xffd27a).mul(edge.mul(0.45)))
  const n3 = mx_noise_float(vec3(xz.x.mul(1.7), 2.1, xz.y.mul(1.7)))
  const n4 = mx_noise_float(vec3(xz.x.mul(0.9), 5.3, xz.y.mul(0.9)))
  const speck = smoothstep(0.32, 0.4, n3).mul(lit).mul(smoothstep(260, 90, length(xz))).mul(smoothstep(10, 30, d.sub(uWave).abs().add(20)))
  const petal = mix(mix(color(0xe8343a), color(0xfff4e0), smoothstep(-0.2, 0.2, n4)), color(0x4a62e0), smoothstep(0.35, 0.5, n4))
  const sunny2 = mix(sunny, petal, speck.mul(0.85).mul(smoothstep(8, 20, length(xz.sub(vec3(3, 0, 0).xz)))))
  groundMat.colorNode = mix(sunny2, mix(color(0x9aa830), color(0xffc24a), n2), trail.mul(0.6))
  groundMat.emissiveNode = color(0xffa030).mul(trail.mul(n2.mul(n2)).mul(0.5))
}
const ground = new THREE.Mesh(groundGeo, groundMat)
ground.receiveShadow = true
stage.add(ground)

// flowers: a burst ring at the wake spot, trail segments, and valley rings
const flowerLayers = []
function addFlowers(mask, seed, schedule, extra = {}) {
  const f = createWildflowers({ height: extra.height ?? 0.3, extent: extra.extent ?? 12, seed, heightAt, contacts, densityAt: (x, z) => mask(x, z) * camMask.densityAt(x, z) * (camMask.heightScaleAt(x, z) > 0.8 ? 1 : 0), distance: extra.distance ?? 18, mixAt: extra.mixAt, ...extra.opts })
  f.setGrowth(0.0001)
  stage.add(f.group)
  flowerLayers.push({ f, schedule })
}
const rs = tl.rollStart, re = tl.restX
addFlowers((x, z) => { const d = Math.hypot(x - rs, z); return d > 0.25 && d < 1.3 ? 0.9 : 0 }, 401, t => smooth(T.wake1 - 0.4, T.wake1 + 0.5, t), { extent: 6, height: 0.42 })
const segs = 3
for (let s = 0; s < segs; s++) {
  const a = lerp(rs, re, s / segs), b = lerp(rs, re, (s + 1) / segs)
  const passT = () => {
    let tt = T.roll0; for (let k = 0; k < 90; k++) { const time = T.roll0 + k * 0.03; if (tl.ballAt(time).x >= (a + b) / 2) { tt = time; break } } return tt
  }
  const tp = passT()
  addFlowers((x, z) => (x > a && x <= b && Math.abs(z) < 0.9 && Math.abs(z) > 0.12 && !(z > 0 && x > 2.25)) ? 1 : 0, 500 + s, t => smooth(tp - 0.15, tp + 0.5, t), { extent: 8, height: 0.46 })
}
// valley bloom in rings from the robot outward (wave front comes from far away)
const ringR = [0, 7, 16, 32]
for (let i = 0; i < ringR.length - 1; i++) {
  const r0 = ringR[i], r1 = ringR[i + 1]
  addFlowers((x, z) => { const d = Math.hypot(x - 3, z); return d >= r0 && d < r1 ? 1 : 0 }, 700 + i, null, { extent: r1 + 4, distance: 45, height: 0.62 })
  flowerLayers[flowerLayers.length - 1].ring = [r0, r1]
}

// ---------------- characters ----------------
const robot = createRobot()
stage.add(robot.root)

const uWake = uniform(0), uHum = uniform(0)
const ballMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0.1 })
{
  const p = positionLocal.mul(9)
  const n = mx_noise_float(p)
  const n2 = mx_noise_float(positionLocal.mul(23).add(4.1))
  const crack = smoothstep(uWake.mul(0.11).add(0.012), 0.0, n.abs()).mul(smoothstep(0.0, 0.25, uWake))
  const crack2 = smoothstep(uWake.mul(0.06).add(0.006), 0.0, n2.abs()).mul(smoothstep(0.35, 0.7, uWake))
  const stone = mix(color(0x55595f), color(0x7d8188), n2.mul(0.5).add(0.5))
  const full = smoothstep(0.75, 1.0, uWake)
  ballMat.colorNode = mix(stone, color(0xffd27a), full)
  const glow = max(crack, crack2).add(full.mul(0.7))
  ballMat.emissiveNode = mix(color(0xff8a1a), color(0xfff1b0), full).mul(glow.mul(uWake.mul(1.6).add(1.0)).mul(uWake.greaterThan(0.001).select(1, 0)))
}
const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 48, 32), ballMat)
ball.castShadow = true
stage.add(ball)
// glow sprite
const uGlowA = uniform(0)
const glowMat = new THREE.SpriteNodeMaterial({ fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
{
  const d = length(uv().sub(0.5)).mul(2)
  const a = pow(tclamp(float(1).sub(d), 0, 1), 2.2)
  glowMat.colorNode = vec4(color(0xffc060).mul(a.mul(uGlowA)), a.mul(uGlowA))
}
const glow = new THREE.Sprite(glowMat)
stage.add(glow)
const uStreak = uniform(0)
const streakMat = new THREE.MeshBasicNodeMaterial({ fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
{
  const v = uv().y // 1 at top (ball), 0 at tail
  const a = pow(v, 2.5).mul(uStreak)
  streakMat.colorNode = vec4(mix(color(0xff7a20), color(0xfff0c0), v).mul(a.mul(3)), a)
}
const streak = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.15, 1, 16, 1, true).translate(0, -0.5, 0), streakMat)
streak.rotation.z = SUN_ELEV - Math.PI / 2
stage.add(streak)
const uBurst = uniform(0)
const burstMat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
{
  const d = length(uv().sub(0.5)).mul(2)
  const a = pow(tclamp(float(1).sub(d), 0, 1), 3.0).mul(uBurst)
  burstMat.colorNode = vec4(color(0xfff0c8).mul(a.mul(4)), a)
}
const burst = new THREE.Sprite(burstMat)
stage.add(burst)

// ---------------- lights ----------------
const hemi = new THREE.HemisphereLight(0x8090b0, 0x26301c, 1)
scene.add(hemi)
const sun = new THREE.DirectionalLight(0xffffff, 0)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.camera.left = -6; sun.shadow.camera.right = 6; sun.shadow.camera.top = 6; sun.shadow.camera.bottom = -6
sun.shadow.camera.near = 1; sun.shadow.camera.far = 120
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03
scene.add(sun, sun.target)
const ballLight = new THREE.PointLight(0xffb050, 0, 9, 1.6)
stage.add(ballLight)
const strikeKey = new THREE.PointLight(0xc8d4ff, 0, 0, 2)
const strikeContact = new THREE.PointLight(0xd8e0ff, 0, 40, 2)
const strikeFar = new THREE.PointLight(0xc8d4ff, 0, 0, 2)
scene.add(strikeKey, strikeContact, strikeFar)
const rim = new THREE.DirectionalLight(0xb0b8ff, 0)
const key = new THREE.DirectionalLight(0xc9c4ff, 0)
scene.add(key, key.target)
scene.add(rim, rim.target)

// ---------------- sky, rain, lightning ----------------
const sky = await createWeatherSky({ renderer, scene, camera, quality: 'high' })
sky.sky.traverse(o => { if (o.material) o.material.fog = false })
const squall = await createSquall(renderer)
squall.attach(scene)

const bs = tl.ballAt(T.strike + 0.001)
const hitW = toWorld(tl.strikeX, 0.05, 0)
const farA = toWorld(-330, 0, -215), farB = toWorld(-210, 0, -175)
const strikes = createDirectedStrikes({
  scene, groundAt: groundAtWorld, lightPoints: 3, strikes: [
    { time: 0.0, seed: 9, ground: true, strength: 0.9, start: { x: farA.x + 60, y: 340, z: farA.z - 80 }, end: { x: farA.x, y: groundAtWorld(farA.x, farA.z), z: farA.z } },
    { time: 1.95, seed: 14, ground: true, strength: 0.7, start: { x: farB.x - 70, y: 330, z: farB.z + 40 }, end: { x: farB.x, y: groundAtWorld(farB.x, farB.z), z: farB.z } },
    { time: T.strike, seed: 21, ground: true, width: 0.07, sway: 0.03, forks: 5, strength: 1,
      start: (v => ({ x: v.x, y: 330, z: v.z }))(toWorld(tl.strikeX + 30, 0, -60)), via: [toWorld(tl.strikeX + 2.5, 18, -6)].map(v => ({ x: v.x, y: v.y, z: v.z })), end: { x: hitW.x, y: BALL_R * 2, z: hitW.z } }
  ]
})
const lit = {}

// ---------------- weather at time ----------------
const bearing = DIR * Math.PI / 180
const openCentre = (() => { // where ball meets cloud base (~307 m)
  const d = 330 / Math.sin(SUN_ELEV)
  return toWorld(tl.restX + Math.cos(SUN_ELEV) * d, 0, 0)
})()
const waveC = new THREE.Vector2(265, 0)
const openStory = new THREE.Vector2(tl.restX + Math.cos(SUN_ELEV) * 330 / Math.tan(SUN_ELEV), 0)
const mixC = (a, b, k) => ({ r: lerp(a.r, b.r, k), g: lerp(a.g, b.g, k), b: lerp(a.b, b.b, k) })
function clearK(t) { return smooth(T.hit, T.hit + 2.6, t) }
function weatherAt(t) {
  const k = clearK(t)
  const spd = 9
  const travel = t * spd * 1.531
  const flow = { x: storm.flow.x - Math.sin(bearing) * travel, y: storm.flow.y, z: storm.flow.z + Math.cos(bearing) * travel }
  const s = {
    ...storm, time: t, flow, airTravel: storm.airTravel + t * spd * 0.306,
    clouds: lerp(storm.clouds, 0.58, smooth(T.hit + 0.4, T.hit + 2.5, t)),
    rain: lerp(1, 0, smooth(T.hit - 0.2, T.hit + 1.0, t)),
    front: lerp(1, 0, smooth(T.hit, T.hit + 2, t)),
    fog: lerp(storm.fog, 0.02, k), storm: lerp(1, 0, k),
    speed: lerp(storm.speed, 4, k), windX: lerp(storm.windX, fair.windX * 0.4, k), windZ: lerp(storm.windZ, fair.windZ * 0.4, k), wind: lerp(storm.wind, 0.4, k),
    sunlight: lerp(storm.sunlight, fair.sunlight, k), ambient: lerp(storm.ambient, fair.ambient, k),
    horizon: mixC(storm.horizon, fair.horizon, k), tint: { ...fair.tint },
    wetness: lerp(1, 0.6, k), leafWater: lerp(1, 0.4, k),
    sun: { ...storm.sun }, moon: { ...storm.moon },
    cloudscape: cs, strike: null, passage: null, charge: 0
  }
  const o = smooth(T.hit - 0.05, T.open1, t)
  if (o > 0) {
    const width = lerp(60, 5200, Math.pow(o, 1.4))
    const dx = flow.x - baseCS.originX, dz = flow.z - baseCS.originZ
    cs.opening = { x: openCentre.x - dx, z: openCentre.z - dz, across: 2 / width, along: 2 / (width * 1.25) }
  } else cs.opening = null
  return s
}

// ---------------- post ----------------
const pipeline = new THREE.RenderPipeline(renderer)
const scenePass = pass(scene, camera)
const sceneColor = scenePass.getTextureNode('output')
const bloomPass = bloom(sceneColor, 0.45, 0.55, 0.75)
const uSat = uniform(1.15), uVig = uniform(0.35), uLift = uniform(new THREE.Color(0.02, 0.015, 0.04))
{
  const c = sceneColor.rgb.add(bloomPass.rgb)
  const lum = dot(c, vec3(0.2126, 0.7152, 0.0722))
  const sat = mix(vec3(lum), c, uSat)
  const v = length(screenUV.sub(0.5).mul(vec3(1.6, 1.0, 0).xy))
  const vig = float(1).sub(smoothstep(0.35, 0.95, v).mul(uVig))
  pipeline.outputNode = vec4(sat.mul(vig).add(uLift), 1)
}

// ---------------- frame ----------------
const lastFrame = { i: -99 }
const tmpV = new THREE.Vector3()
function actorsAt(t) {
  const r = tl.robotAt(t), b = tl.ballAt(t)
  const rp = toWorld(r.x, 0, 0), bp = toWorld(b.x, b.y - BALL_R, 0)
  const list = [{ id: 'robot', x: rp.x, y: rp.y, z: rp.z, radius: 0.24, height: 0.85 }]
  if (b.fly < 1) list.push({ id: 'ball', x: bp.x, y: bp.y, z: bp.z, radius: BALL_R + 0.03, height: 2 * BALL_R + 0.06 })
  return list
}
function windAt(t) { return lerp(1.5, 0.35, clearK(t)) }
const windOff = []
{ let acc = 0; for (let i = 0; i <= 15 * 120; i++) { windOff.push(acc); acc += windAt(i / 120) * 2 / 120 } }
const windDirW = new THREE.Vector2(storm.windX, storm.windZ).normalize()

async function renderFrame(i) {
  const t = i / FPS
  // contacts: replay a short history for frame independence
  contacts.clear()
  for (let k = 6; k >= 0; k--) contacts.advance(1 / FPS, actorsAt(Math.max(0, (i - k) / FPS)))

  // characters
  const rp = robot.pose(t, tl)
  const b = tl.ballAt(t)
  ball.position.set(b.x, b.y, b.z)
  ball.rotation.set(0, 0, -b.roll)
  let wake = 0
  if (t >= T.strike) wake = Math.max(0.0015, smooth(T.wake0, T.wake1, t)) * (t > T.strike + 0.05 ? 1 : 0)
  if (t >= T.strike && t < T.wake0) wake = 0.0015 + 0.08 * Math.exp(-(t - T.strike) * 6)
  uWake.value = wake
  const hum = t > T.wake0 && t < T.roll0 ? 0.006 * smooth(T.wake0, T.wake1, t) : 0
  ball.position.x += hum * Math.sin(t * 97); ball.position.z += hum * Math.cos(t * 131)
  ball.visible = b.fly < 900
  ballLight.position.set(b.x, b.y + 0.25, 0)
  ballLight.intensity = 2.2 * smooth(T.wake0 + 0.3, T.wake1 + 0.3, t) * (1 - smooth(10.4, 10.9, t))
  glow.position.copy(ball.position)
  const camPos = new THREE.Vector3()
  // camera
  cameraAt(t, camera, stage, tl)
  camera.getWorldPosition(camPos)
  const bW = ball.getWorldPosition(tmpV)
  const dist = camPos.distanceTo(bW)
  glow.scale.setScalar(Math.max(0.5 * smooth(T.wake0, T.wake1, t), dist * 0.16 * smooth(T.kick, T.kick + 0.2, t)))
  uGlowA.value = smooth(T.wake0 + 0.4, T.wake1 + 0.4, t) * (1 - smooth(T.hit - 0.1, T.hit + 0.15, t)) * (t >= T.kick ? 1.4 : 0.12)
  uGold.value = smooth(T.roll0, T.roll0 + 0.3, t)
  {
    const len = Math.min(b.fly * 0.75, 260), rad = 0.05 + b.fly * 0.006
    streak.position.copy(ball.position)
    streak.scale.set(rad, Math.max(len, 0.01), rad)
    uStreak.value = smooth(T.kick, T.kick + 0.08, t) * (1 - smooth(T.hit - 0.05, T.hit + 0.25, t))
    const hb = tl.ballAt(T.hit)
    burst.position.set(hb.x, hb.y, 0)
    const bt = t - T.hit
    burst.scale.setScalar(bt > 0 ? 90 + 380 * easeOut(bt / 1.0) * Math.exp(-bt * 0.6) + 70 * smooth(0, 1.5, bt) : 1)
    uBurst.value = bt > -0.03 ? (Math.exp(-Math.max(0, bt) * 2.2) * 1.4 + 0.12 * smooth(0, 1.5, bt)) * smooth(-0.03, 0.03, bt) : 0
    glowMat.fog = false; streakMat.fog = false
  }
  uTrailX.value = t < T.kick ? b.x : tl.restX

  // weather
  const k = clearK(t)
  strikes.setTime(t)
  const state = strikes.applyTo(weatherAt(t), lit)
  // lights
  const L = strikes.lights
  const main = L[2], fa = L[0], fb = L[1]
  strikeKey.color.copy(main.color); strikeKey.intensity = main.intensity * 60
  strikeKey.position.copy(toWorld(tl.strikeX - 0.5, 4, 1.5))
  strikeContact.color.copy(main.color); strikeContact.intensity = (main.contact?.intensity ?? 0) * 12
  strikeContact.position.copy(toWorld(tl.strikeX, 0.6, 0))
  const fl = Math.max(fa.intensity, fb.intensity * 0.7)
  strikeFar.color.setRGB(0.75, 0.8, 1); strikeFar.intensity = fl * 6e5
  strikeFar.position.copy(fa.intensity > fb.intensity ? fa.position : fb.position)
  const waveR = Math.max(0, (t - (T.hit + 0.45)) * 230)
  uWave.value = waveR; uWaveC.value.copy(waveC)
  const sunK = smooth(waveC.x - 3 - 45, waveC.x - 3 + 50, waveR) // wave reached the robot
  const rpW = toWorld(rp.x, 0.5, 0)
  sun.position.copy(rpW).addScaledVector(sunDir, 60); sun.target.position.copy(rpW)
  sun.color.setRGB(1, 0.84, 0.62); sun.intensity = lerp(0.0, 3.6, sunK)
  hemi.color.setRGB(lerp(0.42, 0.62, sunK), lerp(0.46, 0.75, sunK), lerp(0.66, 1.0, sunK))
  hemi.groundColor.setRGB(lerp(0.1, 0.32, sunK), lerp(0.12, 0.28, sunK), lerp(0.1, 0.16, sunK))
  hemi.intensity = lerp(0.9, 1.4, sunK) + 0.8 * state.charge
  rim.position.copy(rpW).add(toWorld(-20, 30, 10).sub(toWorld(0, 0, 0))); rim.target.position.copy(rpW)
  rim.intensity = 1.6 * (1 - sunK)
  camera.getWorldPosition(tmpV)
  key.position.copy(tmpV).sub(rpW).setY(0).normalize().multiplyScalar(10).add(rpW); key.position.y += 6
  key.target.position.copy(rpW); key.intensity = 1.3 * (1 - sunK)
  scene.fog = scene.fog ?? new THREE.Fog(0x000000, 30, 1500)
  const fk = Math.max(k * 0.7, sunK)
  scene.fog.color.setRGB(lerp(0.12, 0.5, fk) + 0.1 * state.charge, lerp(0.13, 0.6, fk) + 0.1 * state.charge, lerp(0.19, 0.8, fk) + 0.15 * state.charge)
  scene.fog.near = lerp(20, 120, fk); scene.fog.far = lerp(900, 3500, fk)

  // plants
  for (const layer of flowerLayers) {
    let g
    if (layer.ring) { const [r0, r1] = layer.ring; g = smooth(0, 0.6, t - (T.hit + 0.45 + (waveC.x - 3 - r1) / 230)) }
    else g = layer.schedule(t)
    layer.f.setGrowth(Math.max(0.0001, g))
    layer.f.setConditions({ wetness: lerp(0.9, 0.3, sunK) })
  }
  uSat.value = lerp(1.12, 1.28, sunK); uVig.value = lerp(0.42, 0.25, sunK)
  grass.setConditions({ wetness: lerp(0.8, 0.2, sunK), maturity: lerp(0.22, 0.58, sunK) })
  const wi = clamp(Math.round(t * 120), 0, windOff.length - 1)
  const ws = windAt(t)
  const wind = { x: windDirW.x * ws, z: windDirW.y * ws, offsetX: windDirW.x * windOff[wi], offsetZ: windDirW.y * windOff[wi], gusts: lerp(0.9, 0.4, k) }
  grass.update(camera, t, wind)
  for (const layer of flowerLayers) layer.f.update(camera, t, wind)

  // sky + rain
  sky.invalidateHistory()
  sky.update(state)
  squall.advect({ ...state }, t)
  squall.update(camera, state, null, 'high')
  strikes.update(camera, { height: H })

  pipeline.render()
  await renderer.backend.device.queue.onSubmittedWorkDone()
}

// warm-up
for (const f of [0, 112, 160, 250, 310, 340, 420]) await renderFrame(f)
window.renderFrame = renderFrame
window.sceneReady = true
