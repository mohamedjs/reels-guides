// Replace this stub with your film.
import * as THREE from 'three/webgpu'
import 'weedsjs'
import 'allweatherjs'
const renderer = new THREE.WebGPURenderer({ antialias: true })
renderer.setPixelRatio(1); renderer.setSize(1920, 1080); document.body.append(renderer.domElement)
await renderer.init()
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100); camera.position.z = 5
scene.background = new THREE.Color('#345'); const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshNormalMaterial()); scene.add(box)
window.renderFrame = async i => { box.rotation.y = i / 30; await renderer.render(scene, camera) }
window.sceneReady = true
