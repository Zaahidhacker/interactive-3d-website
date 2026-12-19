import * as THREE from 'three'

export const state = {
  bass: 4, treble: 2, anc: 80, glow: 60, spin: 1,
  colour: new THREE.Color('#c6f135'), colour2: new THREE.Color('#6c3df4'),
  explode: 0, scrollPose: 0, view: 'both', layers: { shell: true, driver: true, battery: true, case: true },
  energy: 1, bend: 0
}

let renderer, scene, camera, group, budL, budR, caseGroup, lid, rings = [], particles, ledMat, shellMats = [], clock
let targetRotY = 0.4, targetRotX = 0.08, dragging = false, lastX = 0, lastY = 0, zoom = 7.2, zoomTarget = 7.2
let dropT = 99

function roundedBox(w, h, d, r, mat) {
  const shape = new THREE.Shape()
  const x = -w / 2, y = -h / 2
  shape.moveTo(x + r, y); shape.lineTo(x + w - r, y); shape.quadraticCurveTo(x + w, y, x + w, y + r)
  shape.lineTo(x + w, y + h - r); shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  shape.lineTo(x + r, y + h); shape.quadraticCurveTo(x, y + h, x, y + h - r)
  shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y)
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d - r * 2, bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.9, bevelSegments: 4, curveSegments: 24 })
  geo.center()
  return new THREE.Mesh(geo, mat)
}

function makeBud(side) {
  const bud = new THREE.Group()
  const shellMat = new THREE.MeshPhysicalMaterial({ color: state.colour.clone(), roughness: 0.22, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.18 })
  shellMats.push(shellMat)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 48, 40), shellMat)
  head.scale.set(0.94, 1.18, 0.96); head.name = 'shell'
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.34, 32),
    new THREE.MeshPhysicalMaterial({ color: 0xf2f0ff, roughness: 0.55, clearcoat: 0.4 }))
  tip.rotation.z = side * Math.PI / 1.9; tip.position.set(side * 0.52, 0.28, 0.08); tip.name = 'shell'
  const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 1.05, 8, 24), shellMat)
  stem.position.set(-side * 0.16, -0.92, 0); stem.rotation.z = side * 0.14; stem.name = 'shell'
  const driver = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 40),
    new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: 0.35, metalness: 0.85, emissive: 0x6c3df4, emissiveIntensity: 0.25 }))
  driver.rotation.z = Math.PI / 2; driver.position.set(side * 0.45, 0.15, 0); driver.name = 'driver'
  const battery = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.5, 6, 18),
    new THREE.MeshStandardMaterial({ color: 0xffb020, roughness: 0.3, metalness: 0.6, emissive: 0xff8a00, emissiveIntensity: 0.35 }))
  battery.position.copy(stem.position); battery.rotation.copy(stem.rotation); battery.name = 'battery'
  ledMat = new THREE.MeshBasicMaterial({ color: 0xc6f135 })
  const led = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.028, 12, 64), ledMat)
  led.rotation.x = Math.PI / 2.4; led.name = 'led'
  bud.add(head, tip, stem, driver, battery, led)
  bud.userData = { head, tip, stem, driver, battery, led, side }
  return bud
}

export function initStage(el) {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  el.appendChild(renderer.domElement)
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100)
  camera.position.set(0, 0.4, zoom)

  scene.add(new THREE.AmbientLight(0x8f7bff, 0.85))
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(4, 6, 6); scene.add(key)
  const rim = new THREE.PointLight(0xc6f135, 30, 30); rim.position.set(-5, 2, -3); scene.add(rim)
  const fill = new THREE.PointLight(0xff5c8a, 14, 30); fill.position.set(5, -3, 2); scene.add(fill)
  scene.userData.rim = rim

  group = new THREE.Group(); scene.add(group)
  budL = makeBud(-1); budL.position.set(-0.95, 1.0, 0); budL.rotation.z = 0.16
  budR = makeBud(1); budR.position.set(0.95, 1.0, 0); budR.rotation.z = -0.16
  group.add(budL, budR)

  caseGroup = new THREE.Group(); caseGroup.position.y = -1.42; caseGroup.position.z = -0.35; caseGroup.scale.setScalar(0.86); caseGroup.name = 'case'
  const caseMat = new THREE.MeshPhysicalMaterial({ color: 0x14101f, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.25 })
  const body = roundedBox(2.15, 1.0, 1.05, 0.32, caseMat)
  lid = roundedBox(2.15, 0.62, 1.05, 0.28, caseMat.clone())
  lid.position.set(0, 0.92, -0.1)
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.07, 0.03), ledMat)
  strip.position.set(0, 0.1, 0.6)
  caseGroup.add(body, lid, strip)
  group.add(caseGroup)

  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9 + i * 0.55, 0.016, 8, 110),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xbd9fff : 0xc6f135, transparent: true, opacity: 0.5 - i * 0.12 }))
    ring.rotation.x = Math.PI / 2.15; ring.position.y = 0.35
    rings.push(ring); group.add(ring)
  }

  const N = 420, pos = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    const r = 3 + Math.random() * 4.5, a = Math.random() * Math.PI * 2
    pos.set([Math.cos(a) * r, (Math.random() - 0.5) * 5.5, Math.sin(a) * r - 1.5], i * 3)
  }
  const pgeo = new THREE.BufferGeometry()
  pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const pc = document.createElement('canvas'); pc.width = pc.height = 32
  const px = pc.getContext('2d'); const pg = px.createRadialGradient(16,16,0,16,16,16)
  pg.addColorStop(0,'rgba(255,255,255,1)'); pg.addColorStop(1,'rgba(255,255,255,0)')
  px.fillStyle = pg; px.fillRect(0,0,32,32)
  particles = new THREE.Points(pgeo, new THREE.PointsMaterial({ color: 0xbd9fff, size: 0.09, map: new THREE.CanvasTexture(pc), transparent: true, opacity: 0.75, depthWrite: false }))
  scene.add(particles)

  const resize = () => {
    const w = el.clientWidth, h = el.clientHeight
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix()
    group.position.x = w > 900 ? 1.75 : 0
    group.position.y = w > 900 ? 0.35 : -0.55
    const s = w > 900 ? 0.82 : 0.44; group.scale.setScalar(s)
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
  let visible = true
  new IntersectionObserver(([e]) => visible = e.isIntersecting).observe(el)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  renderer.setAnimationLoop(() => {
    if (!visible) return
    const t = clock.getElapsedTime()
    const dt = Math.min(clock.getDelta(), 0.05)
    dropT += dt
    const drop = dropT < 1.4 ? Math.sin(Math.min(dropT / 1.4, 1) * Math.PI) : 0
    const bassPulse = 1 + Math.max(0, state.bass) * 0.006 * Math.sin(t * 6) + drop * 0.12
    const floatY = reduced ? 0 : Math.sin(t * 1.25) * 0.13 * state.energy
    budL.position.y = 1.0 + floatY + state.explode * 0.5
    budR.position.y = 1.0 + (reduced ? 0 : Math.sin(t * 1.25 + 1.4) * 0.13 * state.energy) + state.explode * 0.5
    const spread = 0.95 + state.explode * 0.85
    budL.position.x = -spread; budR.position.x = spread
    budL.scale.setScalar(bassPulse); budR.scale.setScalar(bassPulse)
    budL.rotation.y = Math.sin(t * 0.7) * 0.35; budR.rotation.y = -Math.sin(t * 0.7) * 0.35
    lid.rotation.x = -0.25 - state.scrollPose * 0.85 - state.explode * 0.4
    lid.position.y = 0.92 + state.explode * 0.55
    caseGroup.position.y = -1.42 - state.explode * 0.35
    rings.forEach((r, i) => {
      const s = 1 + Math.sin(t * 1.6 - i * 0.9) * 0.05 * (state.anc / 60)
      r.scale.setScalar(s); r.rotation.z = t * 0.12 * (i % 2 ? -1 : 1)
      r.material.opacity = (0.14 + state.anc / 100 * 0.45) * (1 - i * 0.22)
    })
    if (ledMat) ledMat.color.copy(state.colour).multiplyScalar(0.35 + state.glow / 100 * 1.15)
    particles.rotation.y = t * 0.03
    if (!dragging && !reduced) targetRotY += 0.0016 * state.spin
    group.rotation.y += (targetRotY + state.scrollPose * 2.4 - group.rotation.y) * 0.055
    group.rotation.x += (targetRotX - group.rotation.x) * 0.055
    zoom += (zoomTarget - zoom) * 0.06
    camera.position.z = zoom
    camera.lookAt(group.position.x * 0.55, 0.1, 0)
    renderer.render(scene, camera)
    const giz = document.getElementById('gizmo')
    if (giz) giz.style.transform = `rotate(${(-group.rotation.y * 57.3) % 360}deg)`
  })
  document.getElementById('stage-fallback')?.remove()
}

export function setColourway(hex1, hex2) {
  state.colour.set(hex1); state.colour2.set(hex2)
  shellMats.forEach(m => m.color.set(hex1))
  if (scene?.userData.rim) scene.userData.rim.color.set(hex1)
}
export function replayDrop() { dropT = 0 }
export function resetView() { targetRotY = 0.4; targetRotX = 0.08; zoomTarget = 7.2 }
export function zoomIn() { zoomTarget = zoomTarget > 5.6 ? 4.9 : 7.2 }
export function applyLayers() {
  ;[budL, budR].forEach(bud => {
    if (!bud) return
    bud.children.forEach(c => {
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
