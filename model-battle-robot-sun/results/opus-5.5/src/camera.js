import * as THREE from 'three/webgpu'
import { T, clamp, lerp, smooth, SUN_ELEV } from './story.js'

const P = new THREE.Vector3(), L = new THREE.Vector3()
const n1 = t => Math.sin(t * 1.7) * 0.6 + Math.sin(t * 3.1 + 1) * 0.3 + Math.sin(t * 7.3 + 2) * 0.1
const n2 = t => Math.sin(t * 1.3 + 4) * 0.6 + Math.sin(t * 2.9 + 3) * 0.3 + Math.sin(t * 6.1) * 0.1
const mixv = (a, b, k) => a.map((v, i) => lerp(v, b[i], k))

export function shotAt(t, tl) {
  const r = tl.robotAt(t), b = tl.ballAt(t)
  let pos, look, fov = 40, shake = 0.012
  if (t < 3.55) {
    const rx = -7.2 + 2.05 * t
    pos = [rx + 2.75 - 0.3 * t, 0.56, 1.5 - 0.12 * t]
    look = [rx + 0.35, 0.72, 0]
    fov = 38; shake = 0.02
  } else if (t < 4.9) {
    const u = (t - 3.55) / 1.35
    pos = [tl.strikeX - 0.75, 0.42 - 0.04 * u, 2.7 - 0.3 * u]
    look = [tl.strikeX - 0.6, 0.85, 0]
    fov = 42; shake = t > T.strike && t < T.strike + 0.5 ? 0.06 * Math.exp(-(t - T.strike) * 5) : 0.008
  } else if (t < 6.0) {
    const u = (t - 4.9) / 1.1
    pos = [tl.strikeX + 1.05 - 0.2 * u, 0.24, 0.75 - 0.1 * u]
    look = [tl.strikeX - 0.35, 0.3 + 0.03 * u, 0]
    fov = 34; shake = 0.004
  } else if (t < 7.9) {
    const u = (t - 6.0) / 1.9
    pos = [lerp(tl.rollStart + 2.1, tl.restX + 1.5, u), 0.55, lerp(1.35, 1.05, u)]
    look = [b.x - 0.4, 0.28, 0]
    fov = 40; shake = 0.008
  } else if (t < 9.0) {
    const u = (t - 7.9) / 1.1
    pos = [r.x + 1.55 - 0.15 * u, 0.42, 0.95 - 0.05 * u]
    const up = smooth(T.lookUp - 0.05, T.lookUp + 0.35, t) * (1 - smooth(T.lookBack, T.lookBack + 0.3, t))
    look = [r.x, 0.56 + 0.12 * up, 0.0]
    fov = 38; shake = 0.005
  } else if (t < 11.0) {
    const k = smooth(T.kick + 0.02, T.kick + 0.5, t)
    pos = [tl.restX - 1.0 + 0.4 * k, 0.36 + 0.1 * k, 2.6 + 0.6 * k]
    const bl = [Math.min(b.x, tl.restX + 30), Math.min(b.y, 14), 0]
    look = mixv([tl.restX - 0.75, 0.5, 0], bl, k * 0.85)
    fov = 44; shake = 0.006 + (t > T.kick ? 0.03 * Math.exp(-(t - T.kick) * 6) : 0)
  } else if (t < 12.3) {
    const u = (t - 11.0) / 1.3
    pos = [r.x - 2.3 - 0.3 * u, 0.3, 1.15]
    const d = 100
    look = [r.x + Math.cos(SUN_ELEV) * d, 0.6 + Math.sin(SUN_ELEV) * d * lerp(0.8, 0.72, u), -4]
    fov = 54; shake = 0.006
  } else {
    const u = smooth(12.3, 15.4, t)
    pos = [r.x - lerp(5.2, 7.6, u), lerp(0.78, 1.15, u), lerp(2.0, 2.9, u)]
    look = [r.x + 30, lerp(8.6, 9.6, u), -5]
    fov = 50; shake = 0.002
  }
  return { pos, look, fov, shake }
}

export function cameraAt(t, camera, stage, tl) {
  const s = shotAt(t, tl)
  P.set(...s.pos); L.set(...s.look)
  L.x += n1(t * 1.3) * s.shake * 3; L.y += n2(t * 1.1) * s.shake * 3
  P.y += n2(t * 0.9 + 3) * s.shake
  stage.localToWorld(P); stage.localToWorld(L)
  camera.position.copy(P)
  camera.up.set(0, 1, 0)
  camera.lookAt(L)
  camera.fov = s.fov
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
