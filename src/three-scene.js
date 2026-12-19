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
let ledMat, driverMats = [], shellMats = [], tipMats = [], rimC1, rimC2, shellShaders = []
let targetRotY = 0.4, targetRotX = 0.08, dragging = false, lastX = 0, lastY = 0, zoom = 7.2, zoomTarget = 7.2
let dropT = 99, curExplode = 0, elapsed = 0
const accent = new THREE.Color('#6c3df4')
const tmpColour = new THREE.Color()
const tmpWhite = new THREE.Color(0xffffff)
const tmpHSL = {}
/* Colourways are specified flat; the shell renders them richer — deeper
   and more saturated — so volt reads as volt, not pastel lime. */
function richen(hex) {
  const c = new THREE.Color(hex)
  c.getHSL(tmpHSL)
  c.setHSL(tmpHSL.h, Math.min(1, tmpHSL.s * 1.3 + 0.06), tmpHSL.l * 0.72)
  return c
}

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
  x.fillStyle = '#c9c9c9'; x.fillRect(0, 0, s, s)
  for (let i = 0; i < 9000; i++) {
    const v = 178 + Math.random() * 58 | 0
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
function latheFromProfile(profile, segments = 72, samples = 140) {
  const pts = []
  const y0 = profile[0][1], y1 = profile[profile.length - 1][1]
  for (let i = 0; i <= samples; i++) {
    const y = y0 + (y1 - y0) * i / samples
    let k = 0
    while (k < profile.length - 2 && profile[k + 1][1] < y) k++
    const p1 = profile[k], p2 = profile[k + 1]
    const p0 = profile[Math.max(0, k - 1)], p3 = profile[Math.min(profile.length - 1, k + 2)]
    const t = THREE.MathUtils.clamp((y - p1[1]) / Math.max(p2[1] - p1[1], 1e-6), 0, 1)
    const t2 = t * t, t3 = t2 * t
    let r = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
    const lo = Math.min(p1[0], p2[0]), hi = Math.max(p1[0], p2[0])
    r = THREE.MathUtils.clamp(r, lo - 0.004, hi + 0.004)
    pts.push(new THREE.Vector2(Math.max(r, 0.0001), y))
  }
  return new THREE.LatheGeometry(pts, segments)
}
const smoothstep = (a, b, v) => { const t = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

/* One-piece bud shell, AirPods-Pro side-profile ratios: total height 2.18,
   head Ø 0.81 wide x 0.63 tall (wider than tall, compact bulb), stem
   Ø 0.24 running 1.4 below the neck. Crucially the head is OFFSET from the
   stem axis — it bulges inward/forward of the stem, which emerges from the
   outer underside — instead of tapering on one axis like a bowling pin.
   Vertex colours carry a vertical gradient (bright crown -> deep stem)
   plus a matte, dimmed inner face, so the shell has modelling depth. */
function budShellGeometry(side) {
  const geo = latheFromProfile([
    [0.001, -1.55], [0.06, -1.548], [0.095, -1.53], [0.112, -1.49],
    [0.12, -1.40], [0.122, -1.15], [0.123, -0.85], [0.125, -0.55],
    [0.128, -0.30], [0.134, -0.16], [0.155, -0.07], [0.205, 0.0],
    [0.27, 0.07], [0.33, 0.14], [0.372, 0.21], [0.392, 0.28],
    [0.386, 0.36], [0.362, 0.44], [0.328, 0.51], [0.278, 0.565],
    [0.21, 0.605], [0.12, 0.632], [0.001, 0.645]
  ])
  const pos = geo.attributes.position
  const colours = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const headT = smoothstep(-0.14, 0.16, y)             // 0 on stem, 1 in head
    const stemT = smoothstep(-0.1, -1.5, y)              // 0 at neck, 1 at stem foot
    // asymmetric head in lathe-local space: outer face full, inner flattened
    if (x * side > 0) x *= 1 + 0.05 * headT
    else x *= 1 - 0.18 * headT
    const inner = smoothstep(-0.10, -0.30, x * side) * smoothstep(-0.02, 0.2, y) * (1 - smoothstep(0.42, 0.6, y))
    x += side * 0.04 * inner
    z *= 0.84                                            // oval cross-section, not a tube
    z += 0.03 * Math.exp(-((y - 0.3) ** 2) / 0.05) * headT // head swells toward the ear side
    // the offset: head hangs inward + forward of the stem axis
    x += -side * 0.16 * headT + side * 0.03 * stemT
    z += 0.045 * headT - 0.05 * smoothstep(0.38, 0.628, y) - 0.035 * stemT
    pos.setXYZ(i, x, y, z)
    // vertical gradient: luminous crown, saturated mid, deep stem foot;
    // inner face dimmed + cooled on top of that
    const g = 0.56 + 0.38 * smoothstep(-1.55, 0.645, y)
    const dim = 1 - 0.18 * inner
    colours.set([
      g * dim * (0.94 + 0.06 * smoothstep(-1.55, 0.3, y)),
      g * dim,
      g * Math.min(1, dim + 0.05 * inner) * (0.82 + 0.18 * smoothstep(-1.55, 0.3, y))
    ], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  geo.computeVertexNormals()
  return geo
}

/* Silicone eartip: sleeve + flange dome + recessed bore, lathed along +Y.
   Small (max Ø 0.22 vs head Ø 0.81) so it reads as a tip, never an eyeball. */
function tipGeometry() {
  return latheFromProfile([
    [0.06, -0.02], [0.072, 0.01], [0.088, 0.04], [0.104, 0.075],
    [0.11, 0.11], [0.101, 0.155], [0.083, 0.195], [0.062, 0.23],
    [0.042, 0.25], [0.033, 0.244], [0.029, 0.224]
  ], 56, 70)
}

function makeBud(side) {
  const bud = new THREE.Group()
  // satin premium shell: roughness ~0.42 (map brings it to ~0.35 effective),
  // restrained clearcoat, richer env — moulded plastic, not a glossy bulb.
  // Vertex colours + shader tweak make the inner head face matte two-tone.
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: richen(state.colour.getHex()), roughness: 0.38, roughnessMap: shellRoughTex,
    metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.34,
    ior: 1.46, specularIntensity: 0.9, envMapIntensity: 0.3, vertexColors: true,
    sheen: 0.45, sheenRoughness: 0.55, sheenColor: accent.clone().lerp(tmpWhite, 0.25)
  })
  // matte inner face (roughness) + accent fresnel sheen at grazing angles,
  // so the shell edge glows violet instead of reading flat pastel
  const shellShader = shader => {
    shader.uniforms.uSide = { value: side }
    shader.uniforms.uAccent = { value: accent.clone() }
    shellShaders.push(shader)
    shader.vertexShader = 'uniform float uSide;\nvarying float vInner;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vInner = smoothstep(-0.08, -0.28, position.x * uSide)
              * smoothstep(-0.02, 0.2, position.y)
              * (1.0 - smoothstep(0.42, 0.6, position.y));`)
    shader.fragmentShader = 'uniform vec3 uAccent;\nvarying float vInner;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         roughnessFactor = mix(roughnessFactor, 0.64, vInner * 0.85);`)
      .replace('#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
         totalEmissiveRadiance += uAccent * fres * 0.22;`)
  }
  shellMat.onBeforeCompile = shellShader
  shellMat.customProgramCacheKey = () => 'zikid-shell'
  shellMats.push(shellMat)
  const plainShellMat = shellMat.clone()          // nozzle/touch: no vertex colours on their geometry
  plainShellMat.vertexColors = false
  plainShellMat.onBeforeCompile = shellShader
  plainShellMat.customProgramCacheKey = () => 'zikid-shell'
  shellMats.push(plainShellMat)
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14141c, roughness: 0.55, metalness: 0.25, envMapIntensity: 0.5 })
  const meshMat = new THREE.MeshStandardMaterial({ map: meshTex, color: 0x77778c, roughness: 0.9, metalness: 0.05 })
  const chromeMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, metalness: 1, envMapIntensity: 1.7 })

  const body = new THREE.Mesh(budShellGeometry(side), shellMat)
  body.name = 'shell'; body.castShadow = true
  bud.add(body)

  // parting-line seam around the head
  const seam = new THREE.Mesh(new THREE.TorusGeometry(0.389, 0.0035, 8, 90),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.06 }))
  seam.rotation.x = Math.PI / 2; seam.scale.set(1, 0.86, 1)
  seam.position.set(-side * 0.16, 0.36, 0.045); seam.name = 'shell'
  bud.add(seam)

  /* Nozzle + silicone tip: angled ~32° down from horizontal, pointing
     inward and slightly forward — the real canal direction. The bore is
     seen obliquely (thin ellipse, recessed, dark), never head-on, so the
     tip cannot read as an eyeball. */
  const axis = new THREE.Vector3(-side * 0.76, -0.6, 0.3).normalize()
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
  const nozzleBase = new THREE.Vector3(-side * 0.425, 0.32, 0.09)

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.14, 40), plainShellMat)
  nozzle.quaternion.copy(quat)
  nozzle.position.copy(nozzleBase).addScaledVector(axis, 0.02)
  nozzle.name = 'shell'; nozzle.castShadow = true
  bud.add(nozzle)

  // tip tinted into the shell family (shell colour, only lightly lifted) —
  // matte silicone, not a white ball
  const tipMat = new THREE.MeshPhysicalMaterial({
    color: richen(state.colour.getHex()).lerp(tmpWhite, 0.06), roughness: 0.6, metalness: 0,
    clearcoat: 0.08, clearcoatRoughness: 0.6,
    transparent: true, opacity: 0.97, sheen: 0.18, sheenRoughness: 0.8, sheenColor: 0xd8d8e8,
    envMapIntensity: 0.35, side: THREE.DoubleSide
  })
  tipMats.push(tipMat)
  const tipGroup = new THREE.Group()
  const tip = new THREE.Mesh(tipGeometry(), tipMat)
  tip.castShadow = true
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.024, 28),
    new THREE.MeshStandardMaterial({ map: meshTex, color: 0x3c3c4a, roughness: 0.95, metalness: 0 }))
  bore.rotation.x = -Math.PI / 2; bore.position.y = 0.2
  tipGroup.add(tip, bore)
  tipGroup.quaternion.copy(quat)
  tipGroup.position.copy(nozzleBase).addScaledVector(axis, 0.055)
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
  const dRing = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.08, 48), driverMat)
  const dDome = new THREE.Mesh(new THREE.SphereGeometry(0.15, 40, 24),
    new THREE.MeshPhysicalMaterial({ color: 0xb87333, roughness: 0.28, metalness: 1, clearcoat: 0.6, envMapIntensity: 1.1 }))
  dDome.scale.y = 0.42; dDome.position.y = 0.045
  const dCap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 28), darkMat)
  dCap.position.y = 0.115
  driver.add(dRing, dDome, dCap)
  driver.quaternion.copy(quat)
  driver.position.set(-side * 0.19, 0.3, 0.05)
  driver.traverse(o => { o.name = 'driver' })
  bud.add(driver)

  /* battery cell inside the stem */
  const battery = new THREE.Mesh(new THREE.CapsuleGeometry(0.086, 0.58, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xd98a1f, roughness: 0.3, metalness: 0.75, emissive: 0xcc6600, emissiveIntensity: 0.28, envMapIntensity: 0.8 }))
  battery.position.set(side * 0.02, -0.88, -0.02)
  battery.rotation.z = -side * 0.045
  battery.name = 'battery'
  bud.add(battery)

  /* stem details: touch panel sheen, chrome ring, LED dot, mic holes, vent */
  const touchMat = plainShellMat.clone(); touchMat.roughness = 0.3; touchMat.clearcoat = 0.65; touchMat.clearcoatRoughness = 0.2
  touchMat.onBeforeCompile = shellShader; touchMat.customProgramCacheKey = () => 'zikid-shell'
  shellMats.push(touchMat)
  const touch = new THREE.Mesh(new RoundedBoxGeometry(0.082, 0.52, 0.022, 4, 0.011), touchMat)
  touch.position.set(side * 0.018, -0.72, 0.094)
  touch.rotation.x = -0.04; touch.name = 'shell'
  bud.add(touch)

  const ringBand = new THREE.Mesh(new THREE.CylinderGeometry(0.121, 0.119, 0.036, 48), chromeMat)
  ringBand.scale.z = 0.85
  ringBand.position.set(side * 0.029, -1.38, -0.034)
  ringBand.name = 'shell'; ringBand.castShadow = true
  bud.add(ringBand)

  const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.092, 0.03, 40), darkMat)
  endCap.scale.z = 0.85
  endCap.position.set(side * 0.03, -1.525, -0.035)
  endCap.name = 'shell'
  bud.add(endCap)

  if (!ledMat) ledMat = new THREE.MeshBasicMaterial({ color: accent.clone() })
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.024, 18, 14), ledMat)
  led.scale.z = 0.55
  led.position.set(side * 0.026, -1.06, 0.096)
  led.name = 'shell'
  bud.add(led)
  const ledHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowDotTex, color: accent.clone(), transparent: true, opacity: 0.55,
    depthWrite: false, blending: THREE.AdditiveBlending
  }))
  ledHalo.scale.setScalar(0.13)
  ledHalo.position.copy(led.position).z += 0.02
  ledHalo.name = 'shell'
  bud.add(ledHalo)

  // mic pinholes low on the stem front; the acoustic vent is three
  // micro-dots low on the outer head — detail, never an "eye"
  const holeGeo = new THREE.CircleGeometry(0.009, 14)
  ;[[-0.026, -1.2], [0.026, -1.2]].forEach(([dx, y]) => {
    const h = new THREE.Mesh(holeGeo, darkMat)
    h.position.set(side * 0.028 + dx, y, 0.098 - Math.abs(dx) * 0.4)
    h.name = 'shell'
    bud.add(h)
  })
  const ventMat = new THREE.MeshBasicMaterial({ color: 0x0a0f05, transparent: true, opacity: 0.38 })
  ;[[0, 0], [0.032, -0.02], [-0.03, -0.022]].forEach(([dx, dy]) => {
    const v = new THREE.Mesh(new THREE.CircleGeometry(0.011, 12), ventMat)
    v.position.set(side * 0.22 + dx, 0.13 + dy, 0.17)
    v.rotation.y = side * 0.95
    v.rotation.x = 0.35
    v.name = 'shell'
    bud.add(v)
  })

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
    color: 0x1b1528, roughness: 0.38, roughnessMap: shellRoughTex, metalness: 0,
    clearcoat: 0.5, clearcoatRoughness: 0.34, ior: 1.46, envMapIntensity: 1.15
  })
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x1a1429, roughness: 0.62, metalness: 0.05, envMapIntensity: 0.45 })
  const wellMat = new THREE.MeshStandardMaterial({ color: 0x161126, roughness: 0.8, metalness: 0 })
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x2c2342, roughness: 0.45, metalness: 0.1, envMapIntensity: 0.7 })

  const body = new THREE.Mesh(new RoundedBoxGeometry(2.6, 1.05, 0.88, 6, 0.3), caseMat)
  body.castShadow = true; body.receiveShadow = true
  g.add(body)

  // recessed deck with two bud wells
  const deck = new THREE.Mesh(new RoundedBoxGeometry(2.38, 0.12, 0.7, 4, 0.055), deckMat)
  deck.position.y = 0.52; deck.receiveShadow = true
  g.add(deck)
  ;[-0.72, 0.72].forEach(x => {
    const well = new THREE.Mesh(new THREE.CircleGeometry(0.42, 44), wellMat)
    well.rotation.x = -Math.PI / 2; well.scale.set(1, 0.8, 1)
    well.position.set(x, 0.582, 0.01)
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.02, 12, 52), rimMat)
    lip.rotation.x = Math.PI / 2; lip.scale.set(1, 0.8, 1)
    lip.position.set(x, 0.575, 0.01)
    const stemHole = new THREE.Mesh(new THREE.CircleGeometry(0.13, 30),
      new THREE.MeshBasicMaterial({ color: 0x000000 }))
    stemHole.rotation.x = -Math.PI / 2
    stemHole.position.set(x, 0.586, 0.03)
    g.add(well, lip, stemHole)
  })

  // hinged lid (pivot on the back top edge)
  lidPivot = new THREE.Group()
  lidPivot.position.set(0, 0.55, -0.41)
  const lid = new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.46, 0.88, 6, 0.22), caseMat)
  lid.position.set(0, 0.21, 0.41)
  lid.castShadow = true
  lidPivot.add(lid)
  const lidDeck = new THREE.Mesh(new RoundedBoxGeometry(2.38, 0.08, 0.7, 4, 0.04), deckMat)
  lidDeck.position.set(0, 0.0, 0.41)
  lidPivot.add(lidDeck)
  ;[-0.72, 0.72].forEach(x => {
    const dome = new THREE.Mesh(new THREE.CircleGeometry(0.405, 44), wellMat)
    dome.rotation.x = Math.PI / 2; dome.scale.set(1, 0.8, 1)
    dome.position.set(x, -0.045, 0.42)
    lidPivot.add(dome)
  })
  g.add(lidPivot)

  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.55, 24),
    new THREE.MeshPhysicalMaterial({ color: 0x8a8a96, roughness: 0.3, metalness: 1, envMapIntensity: 1.1 }))
  hinge.rotation.z = Math.PI / 2
  hinge.position.set(0, 0.55, -0.44)
  g.add(hinge)

  // front LED dot + debossed logo
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.032, 18, 14), ledMat)
  led.scale.z = 0.5
  led.position.set(0, -0.08, 0.438)
  g.add(led)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowDotTex, color: accent.clone(), transparent: true, opacity: 0.5,
    depthWrite: false, blending: THREE.AdditiveBlending
  }))
  halo.scale.setScalar(0.2); halo.position.set(0, -0.08, 0.49)
  g.add(halo)
  g.userData.halo = halo
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.24),
    new THREE.MeshBasicMaterial({ map: logoTexture(), transparent: true, depthWrite: false }))
  logo.position.set(0, 0.2, 0.442)
  g.add(logo)
  return g
}

export function initStage(el) {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.99
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  el.appendChild(renderer.domElement)
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100)
  camera.position.set(0, 0.4, zoom)

  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.46
  pmrem.dispose()

  scene.add(new THREE.AmbientLight(0x8f7bff, 0.14))
  const key = new THREE.DirectionalLight(0xffffff, 2.25)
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
  const fill = new THREE.PointLight(0xfff2e0, 2.4, 30)
  fill.position.set(-2, 0.5, 7); scene.add(fill)

  group = new THREE.Group(); scene.add(group)
  // seated: stem feet (local y -1.55) sit 0.12 inside the case wells
  // (deck top y -0.96, wells x ±0.72 z -0.14) — no floating stems
  budL = makeBud(-1); budL.position.set(-0.76, 0.47, -0.14); budL.rotation.z = 0.045
  budR = makeBud(1); budR.position.set(0.76, 0.47, -0.14); budR.rotation.z = -0.045
  group.add(budL, budR)

  caseGroup = makeCase()
  caseGroup.position.set(0, -1.54, -0.15)
  group.add(caseGroup)

  // grounding: real shadow catcher + soft radial blob under the case
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(11, 11),
    new THREE.ShadowMaterial({ opacity: 0.17 }))
  catcher.rotation.x = -Math.PI / 2; catcher.position.y = -2.09
  catcher.receiveShadow = true
  group.add(catcher)
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.5),
    new THREE.MeshBasicMaterial({ map: blobShadowTex, transparent: true, depthWrite: false }))
  blob.rotation.x = -Math.PI / 2; blob.position.set(0, -2.08, -0.12)
  blob.scale.set(1.15, 1, 1)
  group.add(blob)

  // ANC rings — thin, quiet
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.35 + i * 0.55, 0.006, 8, 128),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xbd9fff : 0xc6f135, transparent: true, opacity: 0.3, depthWrite: false }))
    ring.rotation.x = Math.PI / 2.18; ring.position.set(0, -0.05, -1.05)
    rings.push(ring); group.add(ring)
  }

  const N = 150, pos = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    const r = 3.6 + Math.random() * 4.5, a = Math.random() * Math.PI * 2
    pos.set([Math.cos(a) * r, (Math.random() - 0.5) * 5.5, Math.sin(a) * r - 2.6], i * 3)
  }
  const pgeo = new THREE.BufferGeometry()
  pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  particles = new THREE.Points(pgeo, new THREE.PointsMaterial({
    color: 0xbd9fff, size: 0.045, map: glowDotTex, transparent: true,
    opacity: 0.27, depthWrite: false
  }))
  scene.add(particles)

  const resize = () => {
    const w = el.clientWidth, h = el.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, w <= 760 ? 1.5 : 2))
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix()
    group.position.x = w > 900 ? 1.52 : 0
    group.position.y = w > 900 ? 0.32 : -0.14
    group.scale.setScalar(w > 900 ? 0.84 : 0.48)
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
    const floatL = reduced ? 0 : Math.sin(t * 1.25) * 0.035 * state.energy
    const floatR = reduced ? 0 : Math.sin(t * 1.25 + 1.4) * 0.035 * state.energy
    budL.position.y = 0.47 + floatL + ex * 0.5
    budR.position.y = 0.47 + floatR + ex * 0.5
    const spread = 0.76 + ex * 0.55
    budL.position.x = -spread; budR.position.x = spread
    budL.scale.setScalar(bassPulse); budR.scale.setScalar(bassPulse)
    budL.rotation.y = 0.38 + Math.sin(t * 0.7) * 0.13
    budR.rotation.y = -0.38 - Math.sin(t * 0.7) * 0.13
    // exploded internals slide along the nozzle axis / down the stem
    for (const bud of [budL, budR]) {
      const u = bud.userData
      u.tipGroup.position.copy(u.tipBase).addScaledVector(u.axis, ex * 0.85)
      u.driver.position.copy(u.driverBase).addScaledVector(u.axis, ex * 0.55)
      u.battery.position.copy(u.batteryBase); u.battery.position.y -= ex * 0.8
    }
    lidPivot.rotation.x = -0.98 - state.scrollPose * 0.4 - ex * 0.3
    caseGroup.position.y = -1.54 - ex * 0.3
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i]
      r.scale.setScalar(1 + Math.sin(t * 1.6 - i * 0.9) * 0.045 * (state.anc / 60))
      r.rotation.z = t * 0.1 * (i % 2 ? -1 : 1)
      r.material.opacity = (0.015 + state.anc / 100 * 0.12) * (1 - i * 0.3)
    }
    const glowK = 0.45 + state.glow / 100 * 1.5
    ledMat.color.copy(accent).multiplyScalar(glowK)
    const haloO = 0.08 + state.glow / 100 * 0.34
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
  shellMats.forEach(m => {                                // both shells c1 — always, richened
    m.color.copy(richen(hex1))
    if (m.sheenColor) m.sheenColor.set(hex2).lerp(tmpWhite, 0.25)
  })
  shellShaders.forEach(sh => sh.uniforms.uAccent.value.set(hex2))
  tipMats.forEach(m => m.color.copy(richen(hex1)).lerp(tmpWhite, 0.06))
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
