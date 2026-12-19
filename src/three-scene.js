import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

export const state = {
  bass: 4, treble: 2, anc: 80, glow: 60, spin: 1,
  colour: new THREE.Color('#c6f135'), colour2: new THREE.Color('#6c3df4'),
  explode: 0, scrollPose: 0, view: 'both', layers: { shell: true, driver: true, battery: true, case: true },
  energy: 1, bend: 0
}

let renderer, scene, camera, group, budL, budR, caseGroup, lidPivot, rings = [], particles, clock, gizmo
let ledMat, driverMats = [], shellMats = [], tipMats = [], rimC1, rimC2
let targetRotY = 0.4, targetRotX = 0.08, dragging = false, lastX = 0, lastY = 0, zoom = 7.2, zoomTarget = 7.2
let dropT = 99, curExplode = 0, elapsed = 0
const accent = new THREE.Color('#6c3df4')
const tmpColour = new THREE.Color()
const tmpWhite = new THREE.Color(0xffffff)

/* ---------- procedural textures ---------- */
function canvasTexture(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size
  draw(c.getContext('2d'), size)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
}
// subtle micro-variation so clearcoat highlights break up like moulded plastic
const shellRoughTex = canvasTexture(256, (x, s) => {
  x.fillStyle = '#b4b4b4'; x.fillRect(0, 0, s, s)
  for (let i = 0; i < 9000; i++) {
    const v = 150 + Math.random() * 70 | 0
    x.fillStyle = `rgb(${v},${v},${v})`
    x.fillRect(Math.random() * s, Math.random() * s, 1.6, 1.6)
  }
})
shellRoughTex.repeat.set(3, 3)
// acoustic mesh: fine dot grid
const meshTex = canvasTexture(128, (x, s) => {
  x.fillStyle = '#101016'; x.fillRect(0, 0, s, s)
  x.fillStyle = '#3a3a48'
  for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) {
    x.beginPath(); x.arc(6 + c * 10.5 + (r % 2) * 5, 6 + r * 10.5, 2.4, 0, 7); x.fill()
  }
})
const glowDotTex = canvasTexture(64, (x, s) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g; x.fillRect(0, 0, s, s)
})
const blobShadowTex = canvasTexture(256, (x, s) => {
  const g = x.createRadialGradient(128, 128, 8, 128, 128, 128)
  g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(0.55, 'rgba(0,0,0,.26)'); g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g; x.fillRect(0, 0, s, s)
})
function logoTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128
  const x = c.getContext('2d')
  x.font = '600 54px "Inter Tight", system-ui, sans-serif'
  x.textAlign = 'center'; x.textBaseline = 'middle'
  x.fillStyle = 'rgba(255,255,255,.20)'
  x.fillText('Z I K I D', 256, 66)
  x.fillStyle = 'rgba(0,0,0,.35)'
  x.fillText('Z I K I D', 256, 63)
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4
  return tex
}

/* ---------- geometry helpers ---------- */
// smooth lathe from [radius, y] control points
function latheFromProfile(profile, segments = 72, samples = 110) {
  const curve = new THREE.SplineCurve(profile.map(p => new THREE.Vector2(p[0], p[1])))
  const pts = curve.getPoints(samples).map(p => new THREE.Vector2(Math.max(p.x, 0.0001), p.y))
  return new THREE.LatheGeometry(pts, segments)
}
const smoothstep = (a, b, v) => { const t = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

/* One-piece bud shell: stem flowing into a teardrop head (lathe + sculpt). */
function budShellGeometry(side) {
  const geo = latheFromProfile([
    [0.001, -1.20], [0.09, -1.195], [0.155, -1.16], [0.185, -1.08],
    [0.195, -0.88], [0.2, -0.62], [0.222, -0.42], [0.285, -0.27],
    [0.375, -0.13], [0.455, -0.01], [0.51, 0.13], [0.535, 0.28],
    [0.535, 0.40], [0.50, 0.54], [0.42, 0.65], [0.30, 0.73],
    [0.16, 0.78], [0.001, 0.80]
  ])
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    z *= 0.80                                            // oval cross-section, not a tube
    z += 0.045 * Math.exp(-((y - 0.24) ** 2) / 0.09)    // head swells toward the ear side
    const stemT = smoothstep(-0.2, -1.15, y)            // stem drifts out + back
    x += side * 0.07 * stemT
    z -= 0.055 * stemT
    // gently flatten the inner head face where the nozzle seats
    const inner = smoothstep(-0.18, -0.44, x * side) * smoothstep(-0.05, 0.22, y) * (1 - smoothstep(0.42, 0.62, y))
    x += side * 0.05 * inner
    pos.setXYZ(i, x, y, z)
  }
  geo.computeVertexNormals()
  return geo
}

/* Silicone eartip: sleeve + flange dome + open bore, lathed along +Y. */
function tipGeometry() {
  return latheFromProfile([
    [0.09, -0.02], [0.104, 0.015], [0.13, 0.05], [0.155, 0.095],
    [0.16, 0.14], [0.145, 0.195], [0.115, 0.245], [0.082, 0.285],
    [0.055, 0.305], [0.044, 0.3], [0.039, 0.28]
  ], 56, 70)
}

function makeBud(side) {
  const bud = new THREE.Group()
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: state.colour.clone(), roughness: 0.27, roughnessMap: shellRoughTex,
    metalness: 0, clearcoat: 1, clearcoatRoughness: 0.17,
    ior: 1.46, specularIntensity: 1, envMapIntensity: 0.45
  })
  shellMats.push(shellMat)
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14141c, roughness: 0.55, metalness: 0.25, envMapIntensity: 0.5 })
  const meshMat = new THREE.MeshStandardMaterial({ map: meshTex, color: 0xcfcfe0, roughness: 0.8, metalness: 0.1 })
  const chromeMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, metalness: 1, envMapIntensity: 1.7 })

  const body = new THREE.Mesh(budShellGeometry(side), shellMat)
  body.name = 'shell'; body.castShadow = true
  bud.add(body)

  // parting-line seam around the head
  const seam = new THREE.Mesh(new THREE.TorusGeometry(0.532, 0.004, 8, 90),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.08 }))
  seam.rotation.x = Math.PI / 2; seam.scale.set(1, 0.84, 1); seam.position.y = 0.36; seam.name = 'shell'
  bud.add(seam)

  /* nozzle + silicone tip, angled in / down / toward viewer like a real bud */
  const axis = new THREE.Vector3(-side, -0.2, 0.26).normalize()
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
  const nozzleBase = new THREE.Vector3(-side * 0.38, 0.37, 0.1)

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.125, 0.18, 40), shellMat)
  nozzle.quaternion.copy(quat)
  nozzle.position.copy(nozzleBase).addScaledVector(axis, 0.04)
  nozzle.name = 'shell'; nozzle.castShadow = true
  bud.add(nozzle)

  const tipMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f2ff, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.5,
    transparent: true, opacity: 0.86, sheen: 0.6, sheenRoughness: 0.6, sheenColor: 0xffffff,
    envMapIntensity: 0.55, side: THREE.DoubleSide
  })
  tipMats.push(tipMat)
  const tipGroup = new THREE.Group()
  const tip = new THREE.Mesh(tipGeometry(), tipMat)
  tip.castShadow = true
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.04, 28), meshMat)
  bore.rotation.x = -Math.PI / 2; bore.position.y = 0.272
  tipGroup.add(tip, bore)
  tipGroup.quaternion.copy(quat)
  tipGroup.position.copy(nozzleBase).addScaledVector(axis, 0.1)
  tipGroup.name = 'shell'
  tipGroup.traverse(o => { o.name = 'shell' })
  bud.add(tipGroup)

  /* driver (revealed by explode / layers) */
  const driverMat = new THREE.MeshStandardMaterial({
    color: 0x2a2a36, roughness: 0.32, metalness: 0.9,
    emissive: accent.clone(), emissiveIntensity: 0.35, envMapIntensity: 0.9
  })
  driverMats.push(driverMat)
  const driver = new THREE.Group()
  const dRing = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.09, 48), driverMat)
  const dDome = new THREE.Mesh(new THREE.SphereGeometry(0.19, 40, 24),
    new THREE.MeshPhysicalMaterial({ color: 0xb87333, roughness: 0.28, metalness: 1, clearcoat: 0.6, envMapIntensity: 1.1 }))
  dDome.scale.y = 0.42; dDome.position.y = 0.045
  const dCap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 28), darkMat)
  dCap.position.y = 0.115
  driver.add(dRing, dDome, dCap)
  driver.quaternion.copy(quat)
  driver.position.set(-side * 0.05, 0.34, 0.02)
  driver.traverse(o => { o.name = 'driver' })
  bud.add(driver)

  /* battery cell inside the stem */
  const battery = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.42, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xd98a1f, roughness: 0.3, metalness: 0.75, emissive: 0xcc6600, emissiveIntensity: 0.28, envMapIntensity: 0.8 }))
  battery.position.set(side * 0.04, -0.72, -0.03)
  battery.rotation.z = -side * 0.045
  battery.name = 'battery'
  bud.add(battery)

  /* stem details: touch panel sheen, chrome ring, LED dot, mic holes, vent */
  const touchMat = shellMat.clone(); touchMat.roughness = 0.27; touchMat.clearcoatRoughness = 0.03; touchMat.clearcoatRoughness = 0.05
  shellMats.push(touchMat)
  const touch = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.46, 0.03, 4, 0.015), touchMat)
  touch.position.set(side * 0.034, -0.58, 0.148)
  touch.rotation.x = -0.04; touch.name = 'shell'
  bud.add(touch)

  const ringBand = new THREE.Mesh(new THREE.CylinderGeometry(0.199, 0.196, 0.042, 48), chromeMat)
  ringBand.scale.z = 0.84
  ringBand.position.set(side * 0.06, -1.09, -0.048)
  ringBand.name = 'shell'; ringBand.castShadow = true
  bud.add(ringBand)

  const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.14, 0.035, 40), darkMat)
  endCap.scale.z = 0.84
  endCap.position.set(side * 0.065, -1.185, -0.052)
  endCap.name = 'shell'
  bud.add(endCap)

  if (!ledMat) ledMat = new THREE.MeshBasicMaterial({ color: accent.clone() })
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.024, 18, 14), ledMat)
  led.scale.z = 0.55
  led.position.set(side * 0.052, -0.88, 0.15)
  led.name = 'shell'
  bud.add(led)
  const ledHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowDotTex, color: accent.clone(), transparent: true, opacity: 0.55,
    depthWrite: false, blending: THREE.AdditiveBlending
  }))
  ledHalo.scale.setScalar(0.17)
  ledHalo.position.copy(led.position).z += 0.02
  ledHalo.name = 'shell'
  bud.add(ledHalo)

  // mic pinholes low on the stem front + acoustic vent on the outer head
  const holeGeo = new THREE.CircleGeometry(0.011, 14)
  ;[[-0.035, -1.0], [0.035, -1.0]].forEach(([dx, y]) => {
    const h = new THREE.Mesh(holeGeo, darkMat)
    h.position.set(side * 0.058 + dx, y, 0.15 - Math.abs(dx) * 0.4)
    h.name = 'shell'
    bud.add(h)
  })
  const vent = new THREE.Mesh(new THREE.CircleGeometry(0.085, 28), meshMat)
  vent.scale.set(1, 1.45, 1)
  vent.position.set(side * 0.475, 0.52, -0.06)
  vent.rotation.y = side * (Math.PI / 2 - 0.35)
  vent.rotation.x = -0.25
  vent.name = 'shell'
  bud.add(vent)

  bud.userData = {
    side, axis, tipGroup, tipBase: tipGroup.position.clone(),
    driver, driverBase: driver.position.clone(),
    battery, batteryBase: battery.position.clone(), ledHalo
  }
  return bud
}

function makeCase() {
  const g = new THREE.Group(); g.name = 'case'
  const caseMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b1528, roughness: 0.3, roughnessMap: shellRoughTex, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.16, ior: 1.46, envMapIntensity: 1.0
  })
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x1a1429, roughness: 0.62, metalness: 0.05, envMapIntensity: 0.45 })
  const wellMat = new THREE.MeshStandardMaterial({ color: 0x07050e, roughness: 0.85, metalness: 0 })
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x2c2342, roughness: 0.45, metalness: 0.1, envMapIntensity: 0.7 })

  const body = new THREE.Mesh(new RoundedBoxGeometry(2.0, 1.04, 0.94, 6, 0.3), caseMat)
  body.castShadow = true; body.receiveShadow = true
  g.add(body)

  // recessed deck with two bud wells
  const deck = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.12, 0.76, 4, 0.055), deckMat)
  deck.position.y = 0.5; deck.receiveShadow = true
  g.add(deck)
  ;[-0.48, 0.48].forEach(x => {
    const well = new THREE.Mesh(new THREE.CircleGeometry(0.345, 44), wellMat)
    well.rotation.x = -Math.PI / 2; well.scale.set(1, 0.8, 1)
    well.position.set(x, 0.562, 0.01)
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.032, 12, 52), rimMat)
    lip.rotation.x = Math.PI / 2; lip.scale.set(1, 0.8, 1)
    lip.position.set(x, 0.555, 0.01)
    const stemHole = new THREE.Mesh(new THREE.CircleGeometry(0.135, 30),
      new THREE.MeshBasicMaterial({ color: 0x000000 }))
    stemHole.rotation.x = -Math.PI / 2
    stemHole.position.set(x, 0.566, 0.03)
    g.add(well, lip, stemHole)
  })

  // hinged lid (pivot on the back top edge)
  lidPivot = new THREE.Group()
  lidPivot.position.set(0, 0.53, -0.43)
  const lid = new THREE.Mesh(new RoundedBoxGeometry(2.0, 0.56, 0.94, 6, 0.26), caseMat)
  lid.position.set(0, 0.26, 0.43)
  lid.castShadow = true
  lidPivot.add(lid)
  const lidDeck = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.08, 0.76, 4, 0.04), deckMat)
  lidDeck.position.set(0, 0.0, 0.43)
  lidPivot.add(lidDeck)
  ;[-0.48, 0.48].forEach(x => {
    const dome = new THREE.Mesh(new THREE.CircleGeometry(0.33, 44), wellMat)
    dome.rotation.x = Math.PI / 2; dome.scale.set(1, 0.8, 1)
    dome.position.set(x, -0.045, 0.44)
    lidPivot.add(dome)
  })
  g.add(lidPivot)

  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.25, 24),
    new THREE.MeshPhysicalMaterial({ color: 0x8a8a96, roughness: 0.3, metalness: 1, envMapIntensity: 1.1 }))
  hinge.rotation.z = Math.PI / 2
  hinge.position.set(0, 0.53, -0.46)
  g.add(hinge)

  // front LED dot + debossed logo
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.032, 18, 14), ledMat)
  led.scale.z = 0.5
  led.position.set(0, -0.08, 0.468)
  g.add(led)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowDotTex, color: accent.clone(), transparent: true, opacity: 0.5,
    depthWrite: false, blending: THREE.AdditiveBlending
  }))
  halo.scale.setScalar(0.24); halo.position.set(0, -0.08, 0.52)
  g.add(halo)
  g.userData.halo = halo
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.24),
    new THREE.MeshBasicMaterial({ map: logoTexture(), transparent: true, depthWrite: false }))
  logo.position.set(0, 0.2, 0.472)
  g.add(logo)
  return g
}

export function initStage(el) {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  el.appendChild(renderer.domElement)
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100)
  camera.position.set(0, 0.4, zoom)

  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.36
  pmrem.dispose()

  scene.add(new THREE.AmbientLight(0x8f7bff, 0.22))
  const key = new THREE.DirectionalLight(0xffffff, 3.3)
  key.position.set(3.2, 8, 5.5)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.left = key.shadow.camera.bottom = -4.2
  key.shadow.camera.right = key.shadow.camera.top = 4.2
  key.shadow.camera.near = 1; key.shadow.camera.far = 22
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02
  scene.add(key)
  rimC1 = new THREE.DirectionalLight(state.colour.getHex(), 2.1)
  rimC1.position.set(6, 2.5, -4.5); scene.add(rimC1)
  rimC2 = new THREE.DirectionalLight(accent.getHex(), 2.7)
  rimC2.position.set(-6, 3, -4); scene.add(rimC2)
  const fill = new THREE.PointLight(0xfff2e0, 4, 30)
  fill.position.set(-2, 0.5, 7); scene.add(fill)

  group = new THREE.Group(); scene.add(group)
  budL = makeBud(-1); budL.position.set(-1.02, 0.95, 0); budL.rotation.z = 0.13
  budR = makeBud(1); budR.position.set(1.02, 0.95, 0); budR.rotation.z = -0.13
  group.add(budL, budR)

  caseGroup = makeCase()
  caseGroup.position.set(0, -1.62, -0.55)
  caseGroup.scale.setScalar(0.79)
  group.add(caseGroup)

  // grounding: real shadow catcher + soft radial blob under the case
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(11, 11),
    new THREE.ShadowMaterial({ opacity: 0.17 }))
  catcher.rotation.x = -Math.PI / 2; catcher.position.y = -2.16
  catcher.receiveShadow = true
  group.add(catcher)
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.35),
    new THREE.MeshBasicMaterial({ map: blobShadowTex, transparent: true, depthWrite: false }))
  blob.rotation.x = -Math.PI / 2; blob.position.set(0, -2.15, -0.45)
  group.add(blob)

  // ANC rings — thin, quiet
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.0 + i * 0.5, 0.011, 8, 128),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xbd9fff : 0xc6f135, transparent: true, opacity: 0.3, depthWrite: false }))
    ring.rotation.x = Math.PI / 2.18; ring.position.set(0, 0.12, -0.35)
    rings.push(ring); group.add(ring)
  }

  const N = 240, pos = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    const r = 3.2 + Math.random() * 4.5, a = Math.random() * Math.PI * 2
    pos.set([Math.cos(a) * r, (Math.random() - 0.5) * 5.5, Math.sin(a) * r - 1.8], i * 3)
  }
  const pgeo = new THREE.BufferGeometry()
  pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  particles = new THREE.Points(pgeo, new THREE.PointsMaterial({
    color: 0xbd9fff, size: 0.065, map: glowDotTex, transparent: true,
    opacity: 0.5, depthWrite: false
  }))
  scene.add(particles)

  const resize = () => {
    const w = el.clientWidth, h = el.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, w <= 760 ? 1.5 : 2))
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix()
    group.position.x = w > 900 ? 1.72 : 0
    group.position.y = w > 900 ? 0.35 : -0.55
    group.scale.setScalar(w > 900 ? 0.82 : 0.44)
  }
  resize(); addEventListener('resize', resize)

  el.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; lastY = e.clientY; el.setPointerCapture(e.pointerId) })
  el.addEventListener('pointermove', e => {
    if (!dragging) return
    targetRotY += (e.clientX - lastX) * 0.008
    targetRotX = THREE.MathUtils.clamp(targetRotX + (e.clientY - lastY) * 0.005, -0.7, 0.7)
    lastX = e.clientX; lastY = e.clientY
  })
  const end = () => dragging = false
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end)

  clock = new THREE.Clock()
  gizmo = document.getElementById('gizmo')
  let visible = true
  new IntersectionObserver(([e]) => visible = e.isIntersecting).observe(el)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  renderer.setAnimationLoop(() => {
    if (!visible || document.hidden) return
    const dt = Math.min(clock.getDelta(), 0.05)
    elapsed += dt
    const t = elapsed
    dropT += dt
    curExplode += (state.explode - curExplode) * 0.08
    const ex = curExplode
    const drop = dropT < 1.4 ? Math.sin(Math.min(dropT / 1.4, 1) * Math.PI) : 0
    const bassPulse = 1 + Math.max(0, state.bass) * 0.005 * Math.sin(t * 6) + drop * 0.1
    const floatL = reduced ? 0 : Math.sin(t * 1.25) * 0.12 * state.energy
    const floatR = reduced ? 0 : Math.sin(t * 1.25 + 1.4) * 0.12 * state.energy
    budL.position.y = 0.95 + floatL + ex * 0.45
    budR.position.y = 0.95 + floatR + ex * 0.45
    const spread = 1.02 + ex * 0.8
    budL.position.x = -spread; budR.position.x = spread
    budL.scale.setScalar(bassPulse); budR.scale.setScalar(bassPulse)
    budL.rotation.y = -0.16 + Math.sin(t * 0.7) * 0.3
    budR.rotation.y = 0.16 - Math.sin(t * 0.7) * 0.3
    // exploded internals slide along the nozzle axis / down the stem
    for (const bud of [budL, budR]) {
      const u = bud.userData
      u.tipGroup.position.copy(u.tipBase).addScaledVector(u.axis, ex * 0.6)
      u.driver.position.copy(u.driverBase).addScaledVector(u.axis, ex * 0.3)
      u.battery.position.copy(u.batteryBase); u.battery.position.y -= ex * 0.55
    }
    lidPivot.rotation.x = -0.52 - state.scrollPose * 0.65 - ex * 0.3
    caseGroup.position.y = -1.62 - ex * 0.3
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i]
      r.scale.setScalar(1 + Math.sin(t * 1.6 - i * 0.9) * 0.045 * (state.anc / 60))
      r.rotation.z = t * 0.1 * (i % 2 ? -1 : 1)
      r.material.opacity = (0.05 + state.anc / 100 * 0.3) * (1 - i * 0.24)
    }
    const glowK = 0.45 + state.glow / 100 * 1.5
    ledMat.color.copy(accent).multiplyScalar(glowK)
    const haloO = 0.14 + state.glow / 100 * 0.55
    budL.userData.ledHalo.material.opacity = haloO
    budR.userData.ledHalo.material.opacity = haloO
    caseGroup.userData.halo.material.opacity = haloO
    for (const m of driverMats) m.emissiveIntensity = 0.25 + Math.max(0, state.bass) * 0.05 * (0.6 + 0.4 * Math.sin(t * 6))
    particles.rotation.y = t * 0.025
    if (!dragging && !reduced) targetRotY += dt * 0.1 * state.spin
    group.rotation.y += (targetRotY + state.scrollPose * 2.4 - group.rotation.y) * 0.055
    group.rotation.x += (targetRotX - group.rotation.x) * 0.055
    zoom += (zoomTarget - zoom) * 0.06
    camera.position.z = zoom
    camera.lookAt(group.position.x * 0.55, 0.1, 0)
    renderer.render(scene, camera)
    if (gizmo) gizmo.style.transform = `rotate(${(-group.rotation.y * 57.3) % 360}deg)`
  })
  document.getElementById('stage-fallback')?.remove()
}

export function setColourway(hex1, hex2) {
  state.colour.set(hex1); state.colour2.set(hex2); accent.set(hex2)
  shellMats.forEach(m => m.color.set(hex1))               // both shells c1 — always
  tipMats.forEach(m => m.color.copy(tmpColour.set(hex1)).lerp(tmpWhite, 0.52))
  driverMats.forEach(m => m.emissive.set(hex2))           // c2 = accents only
  if (rimC1) rimC1.color.set(hex1)
  if (rimC2) rimC2.color.set(hex2)
  if (ledMat) ledMat.color.set(hex2)
  ;[budL, budR].forEach(b => { if (b) b.userData.ledHalo.material.color.set(hex2) })
  if (caseGroup) caseGroup.userData.halo.material.color.set(hex2)
}
export function replayDrop() { dropT = 0 }
export function resetView() { targetRotY = 0.4; targetRotX = 0.08; zoomTarget = 7.2 }
export function zoomIn() { zoomTarget = zoomTarget > 5.6 ? 4.9 : 7.2 }
export function applyLayers() {
  ;[budL, budR].forEach(bud => {
    if (!bud) return
    bud.traverse(c => {
      if (c.name === 'shell') c.visible = state.layers.shell
      if (c.name === 'driver') c.visible = state.layers.driver
      if (c.name === 'battery') c.visible = state.layers.battery
    })
  })
  if (caseGroup) caseGroup.visible = state.layers.case
  state.explode = Object.values(state.layers).some(v => !v) ? 1 : state.explode
}
export function applyView() {
  if (!budL) return
  budL.visible = state.view !== 'case'
  budR.visible = state.view === 'both'
  caseGroup.visible = state.view !== 'left' && state.layers.case
}
