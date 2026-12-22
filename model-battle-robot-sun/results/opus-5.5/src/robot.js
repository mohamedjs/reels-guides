import * as THREE from 'three/webgpu'
import { uniform, color, vec3 } from 'three/tsl'
import { T, clamp, lerp, smooth, BALL_R } from './story.js'

function toonRamp() {
  const d = new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 225, 225, 225, 255, 255, 255, 255, 255])
  const tex = new THREE.DataTexture(d, 4, 1)
  tex.magFilter = tex.minFilter = THREE.NearestFilter
  tex.needsUpdate = true
  return tex
}

export function createRobot() {
  const ramp = toonRamp()
  const toon = hex => new THREE.MeshToonMaterial({ color: hex, gradientMap: ramp })
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0x141826, side: THREE.BackSide })
  const eyeGlow = uniform(1)
  const eyeMat = new THREE.MeshBasicNodeMaterial()
  eyeMat.colorNode = color(0x9ffcff).mul(eyeGlow.mul(2.6))
  const bulbGlow = uniform(1)
  const bulbMat = new THREE.MeshBasicNodeMaterial()
  bulbMat.colorNode = color(0xffb52e).mul(bulbGlow.mul(3))

  const outline = (mesh, s = 1.07) => {
    const o = new THREE.Mesh(mesh.geometry, outlineMat)
    o.scale.setScalar(s); o.castShadow = false
    mesh.add(o); return mesh
  }
  const part = (geo, mat, s) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; if (s) outline(m, s); return m }

  const root = new THREE.Group()          // on ground, faces +X
  const body = new THREE.Group()          // pivot at body centre
  root.add(body)
  const shell = part(new THREE.SphereGeometry(0.27, 48, 32), toon(0xf6f0e2), 1.045)
  shell.scale.set(1, 1.04, 1)
  body.add(shell)
  const band = part(new THREE.TorusGeometry(0.268, 0.03, 12, 48), toon(0xff7a2f))
  band.rotation.x = Math.PI / 2; band.position.y = -0.07
  body.add(band)
  // face visor
  const visor = part(new THREE.SphereGeometry(0.2, 40, 24), toon(0x1b2440), 1.05)
  visor.scale.set(0.55, 0.62, 0.95); visor.position.set(0.17, 0.05, 0)
  body.add(visor)
  // eyes
  const eyes = []
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group()
    pivot.position.set(0.272, 0.07, s * 0.075)
    const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.05, 6, 12), eyeMat)
    e.rotation.z = 0
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.011, 8, 20, Math.PI), eyeMat)
    arc.rotation.y = Math.PI / 2; arc.position.y = -0.012; arc.visible = false
    pivot.add(e, arc); pivot.userData = { e, arc }; body.add(pivot); eyes.push(pivot)
  }
  // cheeks
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff8a8a }))
    c.position.set(0.25, -0.025, s * 0.135); c.scale.set(0.4, 0.6, 1); body.add(c)
  }
  // antenna
  const ant = new THREE.Group(); ant.position.set(-0.02, 0.27, 0); body.add(ant)
  const stalk = part(new THREE.CylinderGeometry(0.009, 0.012, 0.16, 8), toon(0x3b4767), 1.25)
  stalk.position.y = 0.08; ant.add(stalk)
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.034, 16, 12), bulbMat)
  bulb.position.y = 0.17; outline(bulb, 1.18); ant.add(bulb)
  // arms
  const arms = []
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(0, -0.02, s * 0.275); body.add(sh)
    const arm = part(new THREE.CapsuleGeometry(0.038, 0.13, 6, 12), toon(0xf6f0e2), 1.12)
    arm.position.y = -0.1; sh.add(arm)
    const hand = part(new THREE.SphereGeometry(0.048, 16, 12), toon(0xff7a2f), 1.1)
    hand.position.y = -0.2; sh.add(hand)
    arms.push(sh)
  }
  // legs + feet (world-placed within root's parent space via root local)
  const legMat = toon(0x46557a)
  const legs = [], feet = []
  for (let k = 0; k < 2; k++) {
    const leg = part(new THREE.CylinderGeometry(0.03, 0.034, 1, 10), legMat, 0)
    const lo = new THREE.Mesh(leg.geometry, outlineMat); lo.scale.set(1.35, 1, 1.35); leg.add(lo)
    root.add(leg); legs.push(leg)
    const foot = part(new THREE.SphereGeometry(0.075, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(0xff7a2f), 1.1)
    foot.scale.set(1.45, 0.95, 1)
    root.add(foot); feet.push(foot)
  }
  root.traverse(o => { if (o.isMesh && o.material !== outlineMat) o.castShadow = true })

  const hip = new THREE.Vector3(), ft = new THREE.Vector3(), mid = new THREE.Vector3(), dirv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)

  // pose(t, tl): sets the robot in story coords
  function pose(t, tl) {
    const r = tl.robotAt(t)
    const v = r.v
    const w = clamp(Math.abs(v) / 2)
    root.position.set(r.x, 0, 0)
    let by = 0.47, pitch = 0, roll = 0, yaw = 0
    // run bob and lean
    by += -0.04 * w * Math.cos(4 * Math.PI * (r.phi - 0.28)) + 0.01
    pitch += -0.2 * clamp(v / 2.2, -0.8, 1.3)      // negative z-rotation leans forward
    roll += 0.05 * w * Math.sin(2 * Math.PI * r.phi)
    let armSwing = 0.9 * w * Math.sin(2 * Math.PI * r.phi), armRaise = [0.25, 0.25]
    let eyeSY = 1, eyeSX = 1, eyeTilt = 0, glow = 1, happy = false
    let f = [{ x: r.f0, y: r.l0, z: 0.105 }, { x: r.f1, y: r.l1, z: -0.105 }]
    // joy during run: happy squint eyes
    if (t < T.strike) { happy = true; by += 0.005 }
    // strike hop
    if (t >= T.strike && t < 4.6) {
      const a = t - T.strike
      const hop = a < 0.5 ? Math.sin(Math.PI * a / 0.5) : 0
      by += 0.2 * hop
      const land = a > 0.48 ? Math.sin(Math.PI * clamp((a - 0.48) / 0.25)) : 0
      by -= 0.07 * land
      pitch = lerp(pitch, 0.38, smooth(0, 0.08, a) * (1 - smooth(0.5, 0.85, a)))
      armRaise = [lerp(0.25, 2.3, hop + land * 0.4), lerp(0.25, 2.3, hop + land * 0.4)]
      armSwing = 0.5 * hop
      eyeSY = eyeSX = 1.35
      for (const k of [0, 1]) { f[k].y = 0.16 * hop; f[k].x = r.x + (k ? -0.04 : 0.05) - 0.08 * hop }
    }
    if (t >= 4.6 && t < 6.2) { // stare at waking ball, lean in
      const a = smooth(4.6, 5.2, t)
      pitch = lerp(pitch, -0.14, a); eyeSY = eyeSX = lerp(1.35, 1.15, a)
      by -= 0.02 * a
      if (t > 5.5 && t < 5.62) eyeSY = 0.1 // blink
      armRaise = [lerp(0.25, 0.6, a), lerp(0.25, 0.6, a)]
    }
    if (t >= 6.2 && t < T.back0) {
      eyeSY = 1.1
      if (t > T.lookUp - 0.1) {
        const up1 = smooth(T.lookUp - 0.1, T.lookUp + 0.25, t) * (1 - smooth(T.lookBack, T.lookBack + 0.25, t))
        pitch = lerp(pitch, 0.55, up1)
        eyeSY = eyeSX = lerp(1.1, 1.4, up1)
        by -= 0.03 * up1
      }
      if (t > T.lookBack + 0.1) { eyeSY = 0.62; eyeTilt = 0.35; pitch = lerp(pitch, -0.12, smooth(T.lookBack + 0.1, T.lookBack + 0.2, t)) } // determined
      if (t > 7.0 && t < 7.11) eyeSY = 0.1
    }
    if (t >= T.back0 && t < 11.0) {
      eyeSY = 0.62; eyeTilt = 0.35
      const c = smooth(T.crouch0, T.crouch0 + 0.2, t) * (1 - smooth(T.run0, T.run0 + 0.12, t))
      by -= 0.08 * c; pitch = lerp(pitch, -0.3, c)
      armSwing = lerp(armSwing, -1.2, c)
      // kick override
      const bx = tl.restX
      const kw = smooth(10.0, 10.12, t) * (1 - smooth(10.62, 10.85, t))
      if (kw > 0) {
        const plantX = bx - 0.3
        const keys = [[10.0, f[1].x, f[1].y], [10.17, bx - 0.78, 0.26], [T.kick, bx - BALL_R - 0.07, 0.1], [10.43, bx + 0.32, 0.55], [10.6, bx + 0.1, 0.2], [10.8, r.x - 0.05, 0]]
        let kx = keys[keys.length - 1][1], ky = 0
        for (let i = 0; i < keys.length - 1; i++) {
          const [t0, x0, y0] = keys[i], [t1, x1, y1] = keys[i + 1]
          if (t >= t0 && t < t1) { const u = (t - t0) / (t1 - t0), e = u * u * (3 - 2 * u); kx = lerp(x0, x1, e); ky = lerp(y0, y1, e) }
        }
        if (t < 10.0) { kx = f[1].x; ky = f[1].y }
        f[1] = { x: lerp(f[1].x, kx, kw), y: lerp(f[1].y, ky, kw), z: lerp(-0.105, -0.03, kw) }
        const pw = smooth(10.02, 10.2, t) * (1 - smooth(10.62, 10.85, t))
        f[0] = { x: lerp(f[0].x, plantX, pw), y: f[0].y * (1 - pw), z: lerp(0.105, 0.14, pw) }
        const wind = smooth(10.05, 10.2, t) * (1 - smooth(10.24, T.kick, t))
        const follow = smooth(10.26, 10.4, t) * (1 - smooth(10.5, 10.85, t))
        pitch = lerp(pitch, 0.28, wind); pitch = lerp(pitch, -0.12, follow)
        root.position.x = lerp(r.x, Math.min(r.x, bx - 0.36), smooth(10.15, 10.28, t) * (1 - smooth(10.55, 10.85, t)))
        armRaise = [lerp(0.25, 1.2, wind + follow), lerp(0.25, 1.4, wind + follow)]
        armSwing = lerp(armSwing, 1.1, follow) - 0.6 * wind
        by += 0.03 * follow
        eyeSY = follow > 0.3 ? 1.3 : eyeSY; eyeTilt = follow > 0.3 ? 0 : eyeTilt
      }
    }
    if (t >= 10.8) { // watch the ball go, then wave
      const look = smooth(10.6, 11.0, t)
      pitch = lerp(pitch, 0.5, look)
      eyeSY = eyeSX = 1.3; eyeTilt = 0
      const joy = smooth(12.4, 12.8, t)
      pitch = lerp(pitch, 0.36, joy)
      if (joy > 0.5) happy = true
      const hopT = (t - 12.9) / 0.55
      if (hopT > 0 && hopT < 2) { const h = Math.max(0, Math.sin(Math.PI * (hopT % 1))) ; by += 0.09 * h; for (const k of [0, 1]) f[k].y = 0.07 * h }
      armRaise = [lerp(0.25, 0.5, look), lerp(0.25, 2.75 + 0.3 * Math.sin((t - 12) * 11) * joy, look)]
      armSwing = 0
      if (t > 14.2 && t < 14.3) eyeSY = 0.1
    }
    if ((t > 1.7 && t < 1.8)) eyeSY = 0.1

    body.position.set(0, by, 0)
    body.rotation.set(roll, yaw, pitch)
    // arms: index0 is z-negative side (right), index1 z-positive (left)
    arms[0].rotation.set(armRaise[0], 0, armSwing)
    arms[1].rotation.set(-armRaise[1], 0, -armSwing)
    for (let i = 0; i < 2; i++) {
      eyes[i].userData.e.visible = !happy || eyeSY < 0.2
      eyes[i].userData.arc.visible = happy && eyeSY >= 0.2
      eyes[i].scale.set(1, happy && eyeSY >= 0.2 ? 1 : eyeSY, happy ? 1 : eyeSX)
      eyes[i].rotation.set((i ? -1 : 1) * eyeTilt, 0, 0)
    }
    eyeGlow.value = glow
    bulbGlow.value = 0.7 + 0.3 * Math.sin(t * 9)
    // legs: hips in root space
    body.updateMatrix()
    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1
      hip.set(0, -0.13, s * 0.1).applyMatrix4(body.matrix)
      ft.set(f[k].x - root.position.x, f[k].y + 0.045, f[k].z)
      mid.addVectors(hip, ft).multiplyScalar(0.5)
      dirv.subVectors(hip, ft)
      const len = dirv.length()
      legs[k].position.copy(mid)
      legs[k].quaternion.setFromUnitVectors(up, dirv.normalize())
      legs[k].scale.set(1, len, 1)
      feet[k].position.set(ft.x + 0.02, f[k].y, ft.z)
      feet[k].rotation.set(0, 0, clamp(f[k].y * 1.5, 0, 0.5))
    }
    return { feet: f, bodyY: by, x: root.position.x }
  }
  return { root, pose }
}
