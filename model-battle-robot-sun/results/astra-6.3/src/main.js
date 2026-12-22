import * as T from 'three/webgpu'
import {
  createWeather, createWeatherSky, createDirectedStrikes, createPrecipitation
} from 'allweatherjs'
import { scene, camera, aim, setTime, s, day } from './stage.js'
import { upper, drawSky } from './sky.js'
import { lightBall } from './spark.js'
import { bend, resetPlants } from './meadow.js'
import { animateRobot } from './robot.js'
import { gust } from './wind.js'
import { expose } from './lens.js'

const renderer = new T.WebGPURenderer({ antialias: true })
renderer.setPixelRatio(1)
renderer.setSize(1920, 1080)
document.body.append(renderer.domElement)
await renderer.init()
if (!renderer.backend.isWebGPUBackend) throw Error('Native WebGPU required')
camera.coordinateSystem = T.WebGPUCoordinateSystem

// The volumetric pass supplies cloud density, movement and lightning to the painted sky.
const weather = createWeather({
  preset: 'rain', hour: 17.25, day: 260, north: 57, seed: 191, flashes: false,
  cloudscape: {
    bearing: 355, development: .58, streets: .61, shelf: .88, cirrus: .24, ripples: .52, stratus: .28
  }
}).update(0)
const sky = await createWeatherSky({ renderer, scene: upper, camera, quality: 'medium' })
const strikes = createDirectedStrikes({
  scene, groundAt: () => 0, glow: .37, radiance: 12,
  strikes: [{
    time: 3.5, seed: 27,
    start: { x: -1.6, y: 12, z: -1 },
    via: [{ x: .43, y: 2.6, z: .16 }, { x: -.22, y: 1.41, z: .18 }],
    end: { x: 0, y: .68, z: .185 },
    width: .052, sway: .072, discharge: .22, afterglow: .42,
    branches: [
      { height: [.86, 2.46], bearing: 247, spread: 1.45 },
      { height: [.75, 1.8], bearing: 74, spread: .94 }
    ]
  }]
})
const rain = createPrecipitation({
  scene, quality: 'high', seed: 41, volume: { radius: 8, above: 6, below: 4 },
  groundAt: () => .02, ringAt: () => false, rainDensity: 2.8, exposure: .025,
  dropDiameters: [.0014, .003]
})

// Rain and plant recovery are the only persistent simulations. Rewind them
// together, then replay just their fixed ticks without drawing intermediate frames.
let last = -1
function advance(i) {
  if (i <= last) {
    last = -1
    resetPlants()
  }
  for (let j = last + 1; j <= i; j++) {
    const t = j / 30
    const focus = aim(t)
    bend(t)
    rain.update(camera, {
      time: t, rain: .82 * (1 - s(10.72, 11.78, t)), windX: -6.8, windZ: 1,
      wind: 1, wetness: 1, daylight: .74
    }, j === 0 ? 1 : 1 / 30, { focus, height: 1080, aperture: .008, maxRadius: 15 })
  }
  last = i
}

window.renderFrame = async i => {
  advance(i)
  const t = i / 30
  setTime(t)
  animateRobot(t)
  lightBall(t)
  gust(t)
  strikes.setTime(t)
  const state = strikes.applyTo({
    ...weather, time: t, flow: { ...weather.flow, x: weather.flow.x + t * 9 },
    airTravel: t * 3, clouds: .7 - .43 * day.value
  }, {})
  sky.invalidateHistory()
  sky.update(state)
  drawSky(renderer)
  strikes.update(camera, { height: 1080 })
  expose(renderer)
  await renderer.backend.device.queue.onSubmittedWorkDone()
}
if (!new URLSearchParams(location.search).has('capture')) await window.renderFrame(0)
window.sceneReady = true
