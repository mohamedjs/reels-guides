// Story timeline. Everything is precomputed at load into per-frame records,
// so any frame can be evaluated directly. Story space: +X points toward the sun.
export const FPS = 30, FRAMES = 450
export const T = {
  strike: 3.72, wake0: 4.45, wake1: 5.7, roll0: 6.0, roll1: 8.35,
  lookUp: 8.25, lookBack: 8.85, back0: 9.0, crouch0: 9.5, run0: 9.75, kick: 10.3,
  hit: 11.62, open1: 13.2, wave0: 11.9
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const easeOut = t => 1 - (1 - clamp(t)) ** 3
export const easeIn = t => clamp(t) ** 3

export const BALL_R = 0.15
export const SUN_ELEV = 24.3 * Math.PI / 180

// Robot forward velocity along +X (m/s) as a function of time.
function robotVel(t) {
  if (t < T.strike) return 2.05 + 0.12 * Math.sin(t * 2.1)
  if (t < T.strike + 0.06) return lerp(2.0, -2.2, (t - T.strike) / 0.06)
  if (t < 4.2) return lerp(-2.2, -0.2, smooth(T.strike + 0.06, 4.2, t))
  if (t < 4.35) return lerp(-0.2, 0, (t - 4.2) / 0.15)
  if (t < 6.25) return 0
  if (t < 6.6) return lerp(0, 1.45, smooth(6.25, 6.6, t))
  if (t < 7.75) return 1.45
  if (t < 8.1) return lerp(1.45, 0, smooth(7.75, 8.1, t))
  if (t < T.back0) return 0
  if (t < 9.45) return -1.15 * Math.sin(Math.PI * (t - T.back0) / 0.45)
  if (t < T.run0) return 0
  if (t < T.kick) return lerp(0.4, 3.2, smooth(T.run0, T.kick - 0.12, t))
  if (t < 10.65) return lerp(3.2, 0, smooth(T.kick, 10.65, t))
  return 0
}

const DT = 1 / 240
const STANCE = 0.56
const strideOf = v => clamp(0.3 + 0.32 * Math.abs(v), 0.32, 1.05)

export function buildTimeline() {
  // ---------- robot body + gait simulation ----------
  const steps = Math.ceil(16 / DT)
  let x = -7.2, phi = 0.13, dir = 1
  const feet = [{ off: 0, x: x, from: x, to: x, lift: 0 }, { off: 0.5, x: x, from: x, to: x, lift: 0 }]
  const rec = []
  let prevF = feet.map(f => (phi + f.off) % 1)
  for (let i = 0; i <= steps; i++) {
    const t = i * DT
    const v = robotVel(t)
    const stride = strideOf(v)
    let dphi = v / stride
    // finish an unfinished step when nearly stopped
    const fr = feet.map(f => ((phi + f.off) % 1 + 1) % 1)
    const bothDown = fr.every(f => f < STANCE)
    if (Math.abs(v) < 0.25 && !bothDown) dphi = (v !== 0 ? Math.sign(v) : dir) * Math.max(Math.abs(dphi), 1.7)
    if (Math.abs(v) > 0.05) dir = Math.sign(v)
    if (t >= T.strike && t < 4.3) dphi = 0 // hop: feet tucked separately
    const xPrev = x
    x += v * DT
    phi += dphi * DT
    if (t >= T.strike && t < 4.3) {
      feet.forEach((f, k) => { f.x = x + (k ? -0.07 : 0.08); f.from = f.x; f.lift = 0; f.state = 'stance' })
      phi = Math.floor(phi) + 0.02
      if (i % 8 === 0) rec.push({ t, x, v, phi, f0: feet[0].x, f1: feet[1].x, l0: 0, l1: 0, s0: 'hop', s1: 'hop' })
      continue
    }
    feet.forEach((f, k) => {
      const u = phi + f.off, n = Math.floor(u), fpos = u - n
      if (fpos < STANCE) {
        if (prevF[k] >= STANCE || f.state !== 'stance') { f.state = 'stance' }
        // stance: planted
        f.lift = 0
      } else {
        if (f.state !== 'swing') { f.state = 'swing'; f.from = f.x }
        const g = (fpos - STANCE) / (1 - STANCE)
        const remain = (1 - fpos) + STANCE / 2
        f.to = x + remain * stride * Math.sign(dphi || 1) * (Math.abs(v) < 0.25 ? 0.4 : 1)
        if (Math.abs(v) < 0.25) f.to = x + (k ? -0.02 : 0.02)
        const e = g * g * (3 - 2 * g)
        f.x = lerp(f.from, f.to, e)
        f.lift = Math.sin(Math.PI * g) * clamp(0.05 + 0.07 * Math.abs(v), 0.04, 0.2)
      }
      prevF[k] = fpos
    })
    if (i % 8 === 0) rec.push({ t, x, v, phi, f0: feet[0].x, f1: feet[1].x, l0: feet[0].lift, l1: feet[1].lift, s0: feet[0].state, s1: feet[1].state })
  }
  const robotAt = t => rec[clamp(Math.round(t / (DT * 8)), 0, rec.length - 1)]

  // ---------- ball ----------
  const ball = []
  let bx = -6.62, bv = 2.6, rollAng = 0, prevX = bx, rollStart = null, strikeX = null, lastTouch = -1
  const restX = robotAt(T.kick).x + 0.34
  for (let i = 0; i <= steps; i++) {
    const t = i * DT
    const r = robotAt(t)
    let y = 0
    if (t < T.strike) {
      bv = Math.max(0, bv - 1.55 * DT)
      for (const [fx, lift] of [[r.f0, r.l0], [r.f1, r.l1]]) {
        if (lift > 0.02 && fx + 0.13 >= bx - BALL_R && t - lastTouch > 0.3 && bx - r.x < 0.75) { bv = r.v + 1.05; lastTouch = t }
      }
      bx += bv * DT
      strikeX = bx
    } else if (t < T.roll0) {
      const a = t - T.strike
      if (a < 0.42) { bx += Math.max(0, 0.9 - a * 3) * DT * 0.6; y = Math.sin(Math.PI * a / 0.42) * 0.22 }
      rollStart = bx
    } else if (t < T.kick) {
      const u = clamp((t - T.roll0) / (T.roll1 - T.roll0))
      const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2
      bx = lerp(rollStart, restX, e)
    }
    let pos, fly = 0
    if (t >= T.kick) {
      const tau = t - T.kick
      fly = 4.2 * tau + 0.6 * tau * tau + 300 * tau ** 3.1
      pos = { x: restX + Math.cos(SUN_ELEV) * fly, y: BALL_R + Math.sin(SUN_ELEV) * fly, z: 0 }
      rollAng += 25 * DT
    } else { pos = { x: bx, y: BALL_R + y, z: 0 }; rollAng += (bx - prevX) / BALL_R }
    prevX = bx
    if (i % 8 === 0) ball.push({ t, ...pos, roll: rollAng, fly })
  }
  const ballAt = t => ball[clamp(Math.round(t / (DT * 8)), 0, ball.length - 1)]
  return { robotAt, ballAt, strikeX, restX, rollStart }
}
