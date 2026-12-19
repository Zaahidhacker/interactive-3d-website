import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { initStage, state, setColourway, replayDrop, resetView, zoomIn, applyLayers, applyView } from './three-scene.js'

gsap.registerPlugin(ScrollTrigger)
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

const lenis = new Lenis({ lerp: reduced ? 1 : 0.09 })
lenis.on('scroll', ScrollTrigger.update)
gsap.ticker.add(t => lenis.raf(t * 1000))
gsap.ticker.lagSmoothing(0)
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const t = $(a.getAttribute('href')); if (t) { e.preventDefault(); lenis.scrollTo(t, { offset: -60 }) }
}))

/* ---------- data ---------- */
const COLOURWAYS = [
  { name: 'Volt', mood: 'loud', c1: '#c6f135', c2: '#6c3df4', trio: 'lime / ink / violet', emoji: '🎧' },
  { name: 'Ultraviolet', mood: 'night', c1: '#6c3df4', c2: '#bd9fff', trio: 'violet / plum / lilac', emoji: '🌌' },
  { name: 'Toxic', mood: 'sport', c1: '#14e0a0', c2: '#0a5c46', trio: 'toxic green / deep / snow', emoji: '🧪' },
  { name: 'Baila Pink', mood: 'loud', c1: '#ff5c8a', c2: '#ff9e3d', trio: 'pink / marigold / plum', emoji: '💃' },
  { name: 'Lagoon', mood: 'calm', c1: '#2ec5e8', c2: '#1450a0', trio: 'lagoon / deep blue / snow', emoji: '🌊' },
  { name: 'Midnight', mood: 'night', c1: '#23232e', c2: '#4a4a5e', trio: 'ink / graphite / volt', emoji: '🌑' },
  { name: 'Apricot', mood: 'calm', c1: '#ffb37a', c2: '#ff7a59', trio: 'apricot / coral / cream', emoji: '🍑' }
]
let current = COLOURWAYS[0]
const config = { model: 'Zikid One', price: 'Rs 24,990*' }

function toast(msg, undo) {
  const t = $('#toast')
  t.innerHTML = msg + (undo ? '<button id="toast-undo">Undo</button>' : '')
  t.classList.add('show')
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3400)
  if (undo) $('#toast-undo').onclick = () => { undo(); t.classList.remove('show') }
}
function syncConfig() {
  const txt = `Your Zikid: ${current.name} · Bass ${state.bass >= 0 ? '+' : ''}${state.bass} · ANC ${state.anc}%`
  $('#config-summary').textContent = txt
  $('#buy-pill-config').textContent = txt
  $('#buy-pill-text').textContent = `${config.model} · ${current.name}`
  $('#buy-pill-price').textContent = config.price
  $('#recipe-finish').textContent = `${current.name} — ${current.trio}`
  document.documentElement.style.setProperty('--cb1', current.c1)
  document.documentElement.style.setProperty('--cb2', current.c2)
  const cb = $('#config-bud'); cb.style.setProperty('--cb1', current.c1); cb.style.setProperty('--cb2', current.c2)
}

/* ---------- 3D stage ---------- */
try { initStage($('#stage')) } catch (e) { console.error('WebGL failed', e) }
setColourway(current.c1, current.c2)
ScrollTrigger.create({
  trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 0.6,
  onUpdate: s => { state.scrollPose = s.progress; state.explode = Math.max(state.explode * 0.9, s.progress * 0.55) }
})
gsap.from('.hero-copy > *', { y: 44, opacity: 0, stagger: 0.1, duration: 1, ease: 'power3.out', delay: 0.15 })
gsap.from('.float-card', { scale: 0, opacity: 0, stagger: 0.12, duration: 0.9, ease: 'back.out(1.8)', delay: 0.55 })
gsap.from('#dial-panel', { x: 60, opacity: 0, duration: 0.9, ease: 'power3.out', delay: 0.8 })
addEventListener('pointermove', e => {
  const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5
  $$('.float-card').forEach(c => {
    const d = +c.dataset.depth
    gsap.to(c, { x: nx * d, y: ny * d, duration: 0.7, ease: 'power2.out' })
  })
})

/* dial panel */
const eqName = () => {
  const b = state.bass, t = state.treble
  return b > 6 && t > 4 ? 'EQ · FULL V — BAILA MODE' : b > 3 ? 'EQ · WARM V' : b < -2 ? 'EQ · PODCAST FLAT' : t > 6 ? 'EQ · BRIGHT / AIRY' : 'EQ · STUDIO NEUTRAL'
}
const bindDial = (id, out, fmt, apply) => {
  const el = $(id)
  el.addEventListener('input', () => { const v = +el.value; $(out).textContent = fmt(v); apply(v); $('#eq-name').textContent = eqName(); syncConfig() })
}
bindDial('#d-bass', '#o-bass', v => (v >= 0 ? '+' : '') + v, v => state.bass = v)
bindDial('#d-treble', '#o-treble', v => (v >= 0 ? '+' : '') + v, v => state.treble = v)
bindDial('#d-anc', '#o-anc', v => v + '%', v => state.anc = v)
bindDial('#d-glow', '#o-glow', v => v + '%', v => state.glow = v)
bindDial('#d-spin', '#o-spin', v => (v / 10).toFixed(1) + '×', v => state.spin = v / 10)
$('#dial-reset').onclick = () => {
  Object.assign(state, { bass: 4, treble: 2, anc: 80, glow: 60, spin: 1 })
  ;[['#d-bass', 4, '#o-bass', '+4'], ['#d-treble', 2, '#o-treble', '+2'], ['#d-anc', 80, '#o-anc', '80%'], ['#d-glow', 60, '#o-glow', '60%'], ['#d-spin', 10, '#o-spin', '1.0×']]
    .forEach(([i, v, o, t]) => { $(i).value = v; $(o).textContent = t })
  $('#eq-name').textContent = eqName(); syncConfig(); toast('Panel reset — back to Warm V')
}
$('#replay-drop').onclick = () => { replayDrop(); gsap.fromTo('.hero-copy h1', { scale: 0.985 }, { scale: 1, duration: 0.7, ease: 'elastic.out(1,0.45)' }) }
$$('.fx').forEach(b => b.onclick = () => {
  b.classList.toggle('active')
  document.body.classList.toggle(b.dataset.fx + '-on', b.classList.contains('active'))
})
$('#tool-reset').onclick = resetView
$('#tool-zoom').onclick = zoomIn
$('#tool-full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : $('#hero').requestFullscreen?.()

/* hotspots */
const pop = $('#hotspot-pop')
$$('.hotspot').forEach(h => h.addEventListener('click', () => {
  pop.textContent = h.dataset.pop
  pop.style.left = `calc(${h.style.getPropertyValue('--x')} + 18px)`
  pop.style.top = h.style.getPropertyValue('--y')
  pop.classList.add('show')
  clearTimeout(pop._h); pop._h = setTimeout(() => pop.classList.remove('show'), 3200)
}))

/* scramble word */
const scrambleEl = $('#scramble'), words = ['bass.', 'baila.', 'beats.', 'bass.']
let wi = 0
setInterval(() => {
  if (reduced) return
  wi = (wi + 1) % words.length
  const target = words[wi], chars = '!<>-_\\/[]{}=+*^?#'
  let frame = 0
  const iv = setInterval(() => {
    frame++
    scrambleEl.textContent = target.split('').map((c, i) => i < frame / 2 ? c : chars[Math.random() * chars.length | 0]).join('')
    if (frame > target.length * 2) { scrambleEl.textContent = target; clearInterval(iv) }
  }, 34)
}, 3400)

/* dotfield backdrop */
const df = $('#dotfield'), dfx = df.getContext('2d')
let dfT = 0
function drawDots() {
  const w = df.width = df.clientWidth / 2, h = df.height = df.clientHeight / 2
  dfx.clearRect(0, 0, w, h)
  const gap = 15
  for (let y = gap; y < h; y += gap) for (let x = gap; x < w; x += gap) {
    const v = Math.sin(x * 0.014 + dfT) * Math.cos(y * 0.017 - dfT * 0.8)
    const r = Math.max(0.4, (v + 1) * 1.9)
    dfx.fillStyle = v > 0.55 ? 'rgba(198,241,53,.85)' : 'rgba(189,159,255,.5)'
    dfx.beginPath(); dfx.arc(x, y, r, 0, 7); dfx.fill()
  }
  dfT += 0.016 * state.energy
  if (!reduced && scrollY < innerHeight * 1.2) requestAnimationFrame(drawDots)
}
drawDots()

/* ---------- chrome: progress, chapter, cursor, buy pill ---------- */
addEventListener('scroll', () => {
  const p = scrollY / (document.body.scrollHeight - innerHeight)
  $('#progress').style.width = p * 100 + '%'
  $('#buy-pill').classList.toggle('show', scrollY > innerHeight * 0.75)
}, { passive: true })
const chapterIO = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) $('#chapter').textContent = `${e.target.dataset.chapter} / 09` })
}, { rootMargin: '-45% 0px -45% 0px' })
$$('section[data-chapter]').forEach(s => chapterIO.observe(s))
const cursor = $('#cursor'), cursorLabel = $('#cursor-label')
addEventListener('pointermove', e => { cursor.style.left = e.clientX + 'px'; cursor.style.top = e.clientY + 'px' })
const hoverables = [['#stage', 'DRAG TO SPIN'], ['#ring-stage', 'DRAG'], ['a,button,.chip', ''], ['.index-list li', 'TAP']]
hoverables.forEach(([sel, label]) => $$(sel).forEach(el => {
  el.addEventListener('pointerenter', () => { cursor.classList.add('big'); cursorLabel.textContent = label })
  el.addEventListener('pointerleave', () => cursor.classList.remove('big'))
}))
$('#buy-pill-main').onclick = () => $('#buy-pill').classList.toggle('open')
$('#buy-pill-close').onclick = () => $('#buy-pill').classList.remove('open')

/* ---------- reveal headlines (affectui text reveal) ---------- */
$$('.reveal').forEach(h => {
  h.innerHTML = h.innerHTML.split(/(<br\/?>|<em>.*?<\/em>)/g).map(part => {
    if (!part || part.startsWith('<br')) return part
    if (part.startsWith('<em>')) return `<span class="w">${part}</span>`
    return part.split(' ').filter(Boolean).map(w => `<span class="w">${w}</span>`).join(' ')
  }).join(' ')
  gsap.to(h.querySelectorAll('.w'), {
    filter: 'blur(0px)', opacity: 1, y: 0, stagger: 0.07, duration: 0.8, ease: 'power3.out',
    scrollTrigger: { trigger: h, start: 'top 82%', once: true }
  })
})

/* ---------- finder ---------- */
function fitAnswer(msg) {
  const el = $('#fit-answer')
  el.textContent = ''
  gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.4 })
  el.textContent = '→ ' + msg
}
$$('.intent').forEach(b => b.onclick = () => { fitAnswer(b.dataset.msg); lenis.scrollTo(b.dataset.target, { offset: -40 }) })
$('#fit-go').onclick = () => {
  const q = $('#fit-input').value.toLowerCase()
  const msg = /run|gym|sport/.test(q) ? 'Sport fit · Toxic world · ANC Max, sweat-proof IPX5.'
    : /call|work|office|zoom/.test(q) ? 'Call clarity · 6-mic array · Transparency for the office.'
    : /bass|baila|party|drop/.test(q) ? 'Bass +9 · Baila Pink · Texture Lab: Toxic metaballs.'
    : /sleep|night|quiet|study/.test(q) ? 'Ultraviolet world · ANC 100% · podcast-flat EQ.'
    : 'Zikid One · Volt · Warm V — the all-rounder. Configure it below.'
  fitAnswer(msg)
}
$('#fit-input').addEventListener('keydown', e => { if (e.key === 'Enter') $('#fit-go').click() })

/* ---------- tickers ---------- */
const tick = (id, items) => {
  const html = items.map(t => `<span>${t} ✦</span>`).join('')
  $(id).innerHTML = html + html
}
tick('#ticker1', ['SILENCE', 'BASS', 'ZIKID ONE', '−48dB ANC', '40 HOURS', 'TUNED IN COLOMBO'])
tick('#ticker2', ['SHOWCASE', 'SHOWCASE', 'SHOWCASE', 'WHAT ZIKIDERS SAY..', 'TESTIMONIALS', 'TESTIMONIALS'])

/* ---------- index ---------- */
const POSES = {
  anc: ['🔇', '<strong>ANC</strong> — adaptive silence that reads the room 48,000 times a second.*', 'radial-gradient(circle at 32% 30%,#8f6bff,#6c3df4 55%,#2a1470)'],
  bass: ['🔊', '<strong>BASS</strong> — 11mm bio-cellulose with a baila-ready low end. Feel the drop in your ribs.*', 'radial-gradient(circle at 32% 30%,#d8ff6a,#7ac70c 55%,#2c4d00)'],
  calls: ['📞', '<strong>CALLS</strong> — six mics isolate your voice from bus, wind and Pettah traffic.*', 'radial-gradient(circle at 32% 30%,#7ad9ff,#3074fe 55%,#0a2a6e)'],
  battery: ['🔋', '<strong>BATTERY</strong> — 10 hours in the buds, 30 more in the case. 10 minutes buys 5 hours.*', 'radial-gradient(circle at 32% 30%,#ffd76a,#ff9e1a 55%,#7a3d00)'],
  fit: ['👂', '<strong>FIT</strong> — 4.1 grams, six tip sizes, a stem that disappears. All-day, no ache.*', 'radial-gradient(circle at 32% 30%,#ffb3c8,#ff5c8a 55%,#7a1030)']
}
function setPose(key) {
  const [emoji, copy, bg] = POSES[key]
  $$('.index-list li').forEach(li => li.classList.toggle('active', li.dataset.pose === key))
  gsap.fromTo('#index-orb', { scale: 0.82, rotate: -8 }, { scale: 1, rotate: 0, duration: 0.8, ease: 'elastic.out(1,0.5)' })
  $('#index-orb').style.background = bg
  $('#index-emoji').textContent = emoji
  $('#index-copy').innerHTML = copy
}
let indexHover = false
$$('.index-list li').forEach(li => {
  li.tabIndex = 0; li.setAttribute('role', 'button')
  li.addEventListener('pointerenter', () => { indexHover = true; setPose(li.dataset.pose) })
  li.addEventListener('pointerleave', () => indexHover = false)
  li.addEventListener('click', () => setPose(li.dataset.pose))
  li.addEventListener('focus', () => setPose(li.dataset.pose))
  li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPose(li.dataset.pose) } })
})
setPose('anc')
ScrollTrigger.create({
  trigger: '#index', start: 'top 60%', end: 'bottom 40%',
  onUpdate: s => {
    if (indexHover) return
    const keys = Object.keys(POSES)
    setPose(keys[Math.min(keys.length - 1, Math.floor(s.progress * keys.length))])
  }
})

/* waveform + ANC modes */
let ancMode = 'on'
$$('[data-anc]').forEach(b => b.onclick = () => {
  $$('[data-anc]').forEach(x => x.classList.toggle('active', x === b))
  ancMode = b.dataset.anc
  state.anc = ancMode === 'on' ? 100 : ancMode === 'trans' ? 35 : 0
  $('#d-anc').value = state.anc; $('#o-anc').textContent = state.anc + '%'; syncConfig()
  toast(ancMode === 'on' ? 'ANC on — the world, muted' : ancMode === 'trans' ? 'Transparency — hear the announcement' : 'ANC off — raw Colombo')
})
const wave = $('#wave'), wx = wave.getContext('2d')
let waveT = 0
;(function drawWave() {
  const { width: w, height: h } = wave
  wx.clearRect(0, 0, w, h)
  const amp = ancMode === 'on' ? 6 : ancMode === 'trans' ? 26 : 40
  for (let x = 0; x < w; x += 7) {
    const v = Math.sin(x * 0.045 + waveT) * Math.cos(x * 0.013 - waveT * 0.7)
    const bh = Math.max(3, Math.abs(v) * amp)
    wx.fillStyle = ancMode === 'on' ? '#c6f135' : ancMode === 'trans' ? '#bd9fff' : '#ff5c8a'
    wx.beginPath(); wx.roundRect(x, h / 2 - bh / 2, 4, bh, 2); wx.fill()
  }
  waveT += 0.09
  if (!reduced) requestAnimationFrame(drawWave)
})()

/* ---------- tunnel ---------- */
const tunnelWords = ['TRAFFIC', 'HORNS', 'AC HUM', 'CROWD', 'RAIN', 'ENGINE', 'CHATTER', 'WIND', 'SIREN', 'STATIC']
const scene = $('#tunnel-scene')
const slabs = tunnelWords.map((w, i) => {
  const el = document.createElement('div')
  el.className = 'tunnel-word'; el.textContent = w
  el.style.fontSize = (2 + (i % 4)) + 'rem'
  scene.appendChild(el); return el
})
function setTunnel(p) {
  slabs.forEach((el, i) => {
    const depth = ((i / slabs.length) + p) % 1
    const scale = 0.25 + depth * 2.6
    const angle = i * 137.5
    const rad = (1 - depth) * 42
    el.style.transform = `translate(-50%,-50%) translate(${Math.cos(angle) * rad}vw,${Math.sin(angle) * rad * 0.62}vh) scale(${scale}) rotate(${(i % 2 ? -1 : 1) * depth * 24}deg)`
    el.style.opacity = depth > 0.86 ? (1 - depth) * 7 : Math.min(1, depth * 2.4) * (1 - p * 0.55)
    el.style.color = depth > 0.7 ? '#c6f135' : '#4a3a8a'
  })
  gsap.set('.tunnel-title', { scale: 0.95 + p * 0.13, opacity: 0.78 + p * 0.22 })
  $('#tunnel-scrub').value = Math.round(p * 100)
}
setTunnel(0)
ScrollTrigger.create({
  trigger: '#tunnel', start: 'top top', end: '+=140%', pin: true, scrub: 0.5,
  onUpdate: s => setTunnel(s.progress)
})
$('#tunnel-scrub').addEventListener('input', e => setTunnel(e.target.value / 100))

/* ---------- ring ---------- */
const ringTrack = $('#ring-track')
let ringCards = []
function buildRing(list) {
  ringTrack.innerHTML = ''
  ringCards = list.map(c => {
    const el = document.createElement('button')
    el.className = 'ring-card' + (['Volt','Apricot','Lagoon','Toxic','Baila Pink'].includes(c.name) ? ' light' : '')
    el.style.background = `linear-gradient(155deg,${c.c1},${c.c2})`
    el.innerHTML = `<span class="rc-bud">${c.emoji}</span><strong>${c.name}</strong><small>${c.mood.toUpperCase()} · ${c.trio.toUpperCase()}</small>`
    el.onclick = () => selectColourway(c, true)
    ringTrack.appendChild(el)
    return { el, c }
  })
  layoutRing()
}
let ringAngle = 0, ringVel = 0, ringDragging = false, ringLastX = 0
function layoutRing() {
  const n = ringCards.length, R = Math.min(430, innerWidth * (innerWidth < 760 ? 0.33 : 0.42))
  let front = null, best = -2
  ringCards.forEach(({ el, c }, i) => {
    const a = ringAngle + (i / n) * Math.PI * 2
    const x = Math.sin(a) * R, z = Math.cos(a)
    el.style.transform = `translate(${x}px,${Math.sin(a * 2) * 12}px) scale(${0.62 + (z + 1) * 0.26}) rotateY(${-Math.sin(a) * 32}deg)`
    el.style.opacity = 0.35 + (z + 1) * 0.325
    el.style.zIndex = Math.round(z * 10) + 10
    const sm = el.querySelector('small'); if (sm) sm.style.opacity = z > 0.72 ? 0.9 : 0
    if (z > best) { best = z; front = c }
  })
  if (front && front !== current && !ringDragging) selectColourway(front, false)
  if (front) { $('#ring-name').textContent = front.name; $('#ring-mood').textContent = `${front.mood.toUpperCase()} · ${front.trio.toUpperCase()}` }
}
function selectColourway(c, announce) {
  const prev = current
  current = c
  setColourway(c.c1, c.c2)
  $('#ring').style.background = `linear-gradient(180deg,${c.c1}33,#fff)`
  $('.hero-glow').style.background = `radial-gradient(50% 50% at 50% 50%,${c.c2}99,${c.c1}44 55%,transparent 75%)`
  $$('.swatch').forEach(s => s.classList.toggle('active', s.dataset.name === c.name))
  $('#ring-name').textContent = c.name
  $('#ring-mood').textContent = `${c.mood.toUpperCase()} · ${c.trio.toUpperCase()}`
  const g1 = document.getElementById('cbg1'), g2 = document.getElementById('cbg2')
  if (g1) { g1.setAttribute('stop-color', c.c1); g2.setAttribute('stop-color', c.c2) }
  syncConfig()
  if (announce && prev !== c) toast(`Colour: ${c.name}`, () => selectColourway(prev, false))
}
const ringStage = $('#ring-stage')
ringStage.addEventListener('pointerdown', e => { ringDragging = true; ringLastX = e.clientX; ringVel = 0; ringStage.setPointerCapture(e.pointerId) })
ringStage.addEventListener('pointermove', e => {
  if (!ringDragging) return
  const dx = e.clientX - ringLastX; ringLastX = e.clientX
  ringAngle += dx * 0.006; ringVel = dx * 0.006; layoutRing()
})
const ringEnd = () => {
  ringDragging = false
  const n = ringCards.length, step = Math.PI * 2 / n
  const target = Math.round(ringAngle / step) * step
  gsap.to({ a: ringAngle }, { a: target, duration: 0.7, ease: 'back.out(1.4)', onUpdate: function () { ringAngle = this.targets()[0].a; layoutRing() } })
}
ringStage.addEventListener('pointerup', ringEnd); ringStage.addEventListener('pointercancel', ringEnd)
buildRing(COLOURWAYS)
$$('.mood').forEach(b => b.onclick = () => {
  $$('.mood').forEach(x => x.classList.toggle('active', x === b))
  const list = b.dataset.mood === 'all' ? COLOURWAYS : COLOURWAYS.filter(c => c.mood === b.dataset.mood)
  ringAngle = 0; buildRing(list.length ? list : COLOURWAYS)
  if (list[0]) selectColourway(list[0], true)
})
$('#roll-look').onclick = () => {
  const idx = Math.random() * ringCards.length | 0
  const c = ringCards[idx].c
  const step = Math.PI * 2 / ringCards.length
  const base = Math.ceil(ringAngle / (Math.PI * 2)) * Math.PI * 2 + Math.PI * 2
  gsap.to({ a: ringAngle }, {
    a: base - idx * step, duration: 1.4, ease: 'power3.out',
    onUpdate: function () { ringAngle = this.targets()[0].a; layoutRing() },
    onComplete: () => { layoutRing(); selectColourway(c, true) }
  })
  state.bass = Math.round(Math.random() * 14 - 3); $('#d-bass').value = state.bass; $('#o-bass').textContent = (state.bass >= 0 ? '+' : '') + state.bass
}

/* gradient stop editor */
const gradTrack = $('#grad-track')
let stops = [8, 92]
function paintGrad() {
  const [a, b] = stops
  const g = `linear-gradient(90deg,${current.c1} ${a}%,${current.c2} ${b}%)`
  gradTrack.style.background = g; $('#grad-preview').style.background = g
  const g1 = document.getElementById('cbg1'), g2 = document.getElementById('cbg2')
  if (g1) { g1.setAttribute('offset', a / 100); g2.setAttribute('offset', b / 100) }
  $('#gs1').style.left = a + '%'; $('#gs2').style.left = b + '%'
}
;[0, 1].forEach(i => {
  const el = i ? $('#gs2') : $('#gs1')
  el.addEventListener('pointerdown', e => {
    el.setPointerCapture(e.pointerId)
    const move = ev => {
      const r = gradTrack.getBoundingClientRect()
      stops[i] = Math.round(Math.min(100, Math.max(0, (ev.clientX - r.left) / r.width * 100)))
      paintGrad()
    }
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); toast(`Gradient stops ${stops[0]}% → ${stops[1]}%`) }
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up)
  })
})
paintGrad()

/* ---------- bento tickers + tilt ---------- */
$$('.ticker-num').forEach(el => {
  ScrollTrigger.create({
    trigger: el, start: 'top 88%', once: true,
    onEnter: () => gsap.fromTo(el, { textContent: 0 }, { textContent: +el.dataset.to, duration: 1.4, ease: 'power2.out', snap: { textContent: 1 } })
  })
})
ScrollTrigger.create({
  trigger: '.bento.big', start: 'top 80%', once: true,
  onEnter: () => $('.ring-fg').style.strokeDashoffset = 264 * 0.12
})
$$('.tilt').forEach(card => {
  card.addEventListener('pointermove', e => {
    const r = card.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5
    gsap.to(card, { rotateY: x * 10, rotateX: -y * 10, transformPerspective: 800, duration: 0.5, ease: 'power2.out' })
  })
  card.addEventListener('pointerleave', () => gsap.to(card, { rotateX: 0, rotateY: 0, duration: 0.9, ease: 'elastic.out(1,0.5)' }))
})
const lat = $('#lat-wave'), lx = lat.getContext('2d')
let latT = 0
;(function drawLat() {
  lx.clearRect(0, 0, lat.width, lat.height)
  lx.strokeStyle = '#6c3df4'; lx.lineWidth = 3; lx.beginPath()
  for (let x = 0; x < lat.width; x += 4) {
    const y = 30 + Math.sin(x * 0.03 + latT) * 16 * Math.sin(x * 0.004)
    x === 0 ? lx.moveTo(x, y) : lx.lineTo(x, y)
  }
  lx.stroke(); latT += 0.12
  if (!reduced) requestAnimationFrame(drawLat)
})()

/* ---------- texture lab ---------- */
const lab = $('#lab-canvas'), labx = lab.getContext('2d')
let pattern = 'bayer', labT = 0
const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
function field(x, y, t) {
  return (Math.sin(x * 0.012 + t) + Math.cos(y * 0.014 - t * 0.8) + Math.sin((x + y) * 0.007 + t * 0.5)) / 3 * 0.5 + 0.5
}
function drawLab() {
  const w = lab.width, h = lab.height
  const dot = +$('#lab-dot').value, silence = +$('#lab-noise').value / 100
  labx.fillStyle = '#07040f'; labx.fillRect(0, 0, w, h)
  for (let y = dot; y < h; y += dot * 1.6) for (let x = dot; x < w; x += dot * 1.6) {
    const cx = x - w / 2, cy = y - h / 2
    const budShape = Math.exp(-(cx * cx / 52000 + cy * cy / 90000))
    let v = field(x, y, labT) * 0.65 + budShape * 0.75
    v = v * (1 - silence * 0.55) + silence * 0.18
    const gx = Math.floor(x / dot) % 4, gy = Math.floor(y / dot) % 4
    let on = false, r = dot * 0.42
    if (pattern === 'bayer') on = v > bayer[gy][gx] / 16
    else if (pattern === 'halftone') { on = true; r = dot * 0.55 * v }
    else if (pattern === 'cross') on = v > ((gx + gy) % 4) / 4
    else if (pattern === 'spiral') on = v > ((Math.atan2(cy, cx) + Math.PI) / (Math.PI * 2) + Math.hypot(cx, cy) / 260) % 1
    else if (pattern === 'ascii') {
      const chars = ' .·:+=#%@'
      labx.fillStyle = v > 0.62 ? '#c6f135' : '#8f7bff'
      labx.font = `${dot * 1.7}px "JetBrains Mono"`
      labx.fillText(chars[Math.min(9, Math.floor(v * 10))], x - dot / 2, y + dot / 2)
      continue
    }
    if (!on || r < 0.4) continue
    labx.fillStyle = v > 0.72 ? '#c6f135' : v > 0.5 ? '#14e0a0' : '#6c3df4'
    labx.beginPath(); labx.arc(x, y, r, 0, 7); labx.fill()
  }
  labT += 0.02 * state.energy
  if (!reduced && lab.getBoundingClientRect().top < innerHeight) requestAnimationFrame(drawLab)
  else setTimeout(() => requestAnimationFrame(drawLab), 600)
}
drawLab()
$$('.lab-preset').forEach(b => b.onclick = () => {
  $$('.lab-preset').forEach(x => x.classList.toggle('active', x === b))
  pattern = b.dataset.pattern
  toast(`Pattern: ${b.textContent}`)
})
const labBind = (id, out, fmt, apply) => $(id).addEventListener('input', e => { $(out).textContent = fmt(+e.target.value); apply?.(+e.target.value) })
labBind('#lab-noise', '#o-noise', v => v + '%')
labBind('#lab-dot', '#o-dot', v => v + 'px')
labBind('#lab-energy', '#o-energy', v => (v / 10).toFixed(1) + '×', v => state.energy = v / 10)
labBind('#lab-bend', '#o-bend', v => v + '°', v => {
  $('#bend-headline').style.transform = `perspective(700px) rotateX(${v}deg) skewX(${v * 0.6}deg)`
})

/* ---------- gallery ---------- */
const PROFILES = [
  { name: 'Nimal Perera', handle: '@nimalruns', bio: 'Marathoner. Zikid ANC ate the Galle Road traffic for breakfast.', tag: 'anc', grad: 'linear-gradient(120deg,#c6f135,#14e0a0)', emoji: '🏃', meta: 'Colombo · 12.4K followers' },
  { name: 'Shenali Fernando', handle: '@shenali.codes', bio: 'Deep-work mode = Ultraviolet + podcast flat. Ship it.', tag: 'fit', grad: 'linear-gradient(120deg,#6c3df4,#bd9fff)', emoji: '💻', meta: 'Kandy · 8.1K followers' },
  { name: 'Ravindu Silva', handle: '@raviFPS', bio: '45ms latency. Heard the footsteps before the peek. GG.', tag: 'gaming', grad: 'linear-gradient(120deg,#ff5c8a,#ff9e3d)', emoji: '🎮', meta: 'Negombo · 31K followers' },
  { name: 'Amaya Dias', handle: '@amaya.eats', bio: 'Calls from the Pettah market and mum hears only me?? Sorcery.', tag: 'calls', grad: 'linear-gradient(120deg,#2ec5e8,#1450a0)', emoji: '🍛', meta: 'Colombo · 5.7K followers' },
  { name: 'Kasun Bandara', handle: '@kasunbass', bio: 'Baila drop through Baila Pink buds should be illegal.', tag: 'anc', grad: 'linear-gradient(120deg,#ffb37a,#ff7a59)', emoji: '💃', meta: 'Galle · 19K followers' },
  { name: 'Tharushi W.', handle: '@tharu.reads', bio: 'Tiny ears, finally. XS tips + 4.1g = invisible.', tag: 'fit', grad: 'linear-gradient(120deg,#23232e,#4a4a5e)', emoji: '📚', meta: 'Jaffna · 3.2K followers' }
]
$('#profile-grid').innerHTML = PROFILES.map(p => `
  <article class="profile-card" data-tag="${p.tag}">
    <div class="pc-banner" style="background:${p.grad}"><div class="pc-avatar">${p.emoji}</div></div>
    <div class="pc-body">
      <p class="pc-name">${p.name} <span style="color:var(--accent)" title="Concept profile">✦</span></p>
      <p class="pc-handle">${p.handle}</p>
      <p class="pc-bio">“${p.bio}”</p>
      <p class="pc-meta"><span>📍 ${p.meta}</span><span>Joined 2026</span></p>
      <div class="pc-tabs"><b>Posts</b><span>Replies</span><span>Media</span></div>
    </div>
  </article>`).join('')
const CREATORS = [
  ['@dropculture.lk', 'Unboxing · 15s', '“The case LED matched my fit”', 'linear-gradient(150deg,#6c3df4,#17102b)', '128K views'],
  ['@studio9audio', 'Sound test · 42s', '“Warm V, zero harshness”', 'linear-gradient(150deg,#14c8b8,#0a5c46)', '86K views'],
  ['@busridebeats', 'Commute test · 30s', '“Route 138 went silent”', 'linear-gradient(150deg,#ff9e3d,#ff5c8a)', '210K views'],
  ['@tinyearsclub', 'Fit check · 20s', '“XS tips changed my life”', 'linear-gradient(150deg,#2ec5e8,#6c3df4)', '54K views']
]
$('#creator-wall').innerHTML = CREATORS.map(([h, f, hook, g, v]) => `
  <article class="creator-card" style="background:${g}">
    <span class="mono">${f} · ${v}</span><strong>${hook}</strong><span>${h}</span>
  </article>`).join('')
$('#circle-strip').innerHTML = COLOURWAYS.concat(COLOURWAYS).map(c =>
  `<div class="circle-item" style="background:linear-gradient(150deg,${c.c1},${c.c2})" title="${c.name}">${c.emoji}</div>`).join('')
function galleryCount() {
  const n = $$('.profile-card:not(.hide)').length
  $('#gallery-count').textContent = `${n} ZIKIDERS SHOWN · HAND-PICKED`
}
galleryCount()
$$('.gfilter').forEach(b => b.onclick = () => {
  $$('.gfilter').forEach(x => x.classList.toggle('active', x === b))
  $$('.profile-card').forEach(card => card.classList.toggle('hide', b.dataset.f !== 'all' && card.dataset.tag !== b.dataset.f))
  galleryCount()
})
gsap.fromTo('.profile-card', { y: 50, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.08, duration: 0.8, ease: 'power3.out', immediateRender: false, scrollTrigger: { trigger: '#profile-grid', start: 'top 92%', once: true } })

/* ---------- config ---------- */
$('#config-swatches').innerHTML = COLOURWAYS.map(c =>
  `<button class="swatch${c === current ? ' active' : ''}" data-name="${c.name}" title="${c.name}" style="background:linear-gradient(140deg,${c.c1},${c.c2})" aria-label="${c.name}"></button>`).join('')
$$('.swatch').forEach(s => s.onclick = () => selectColourway(COLOURWAYS.find(c => c.name === s.dataset.name), true))
$$('.layer-btn').forEach(b => b.onclick = () => {
  b.classList.toggle('active')
  state.layers[b.dataset.layer] = b.classList.contains('active')
  const exploded = Object.values(state.layers).some(v => !v)
  state.explode = exploded ? 1 : 0
  $('#config-bud').classList.toggle('exploded', exploded)
  applyLayers()
  toast(exploded ? 'Exploded view — layers apart' : 'Assembled')
})
$$('.view-btn').forEach(b => b.onclick = () => {
  $$('.view-btn').forEach(x => x.classList.toggle('active', x === b))
  state.view = b.dataset.view; applyView()
})
/* XY pad */
const xy = $('#xy-pad'), xyDot = $('#xy-dot')
let xyDown = false
const xyMove = e => {
  const r = xy.getBoundingClientRect()
  const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
  const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))
  xyDot.style.left = x * 100 + '%'; xyDot.style.top = y * 100 + '%'
  state.bass = Math.round((1 - x) * 16 - 4); state.treble = Math.round(x * 16 - 4)
  $('#d-bass').value = state.bass; $('#o-bass').textContent = (state.bass >= 0 ? '+' : '') + state.bass
  $('#d-treble').value = state.treble; $('#o-treble').textContent = (state.treble >= 0 ? '+' : '') + state.treble
  state.explode = (1 - y) * 0.8
  $('#eq-name').textContent = eqName(); syncConfig()
}
xy.addEventListener('pointerdown', e => { xyDown = true; xy.setPointerCapture(e.pointerId); xyMove(e) })
xy.addEventListener('pointermove', e => xyDown && xyMove(e))
xy.addEventListener('pointerup', () => xyDown = false)
/* EQ mixer */
const bands = ['60', '230', '910', '3.6K', '14K']
$('#eq-mixer').innerHTML = bands.map((b, i) =>
  `<div class="eq-band"><input type="range" min="-12" max="12" value="${[6, 3, 0, 2, 4][i]}" aria-label="EQ ${b}Hz"><span>${b}</span></div>`).join('')
$$('#eq-mixer input').forEach((el, i) => el.addEventListener('input', () => {
  if (i === 0) { state.bass = +el.value; $('#d-bass').value = state.bass; $('#o-bass').textContent = (state.bass >= 0 ? '+' : '') + state.bass }
  if (i === 4) { state.treble = +el.value; $('#d-treble').value = state.treble; $('#o-treble').textContent = (state.treble >= 0 ? '+' : '') + state.treble }
  $('#eq-name').textContent = eqName(); syncConfig()
}))
/* spring graph */
function drawSpring(bounce) {
  const c = $('#spring-graph'), x = c.getContext('2d')
  x.clearRect(0, 0, c.width, c.height)
  x.strokeStyle = '#e3e3e8'; x.beginPath(); x.moveTo(0, 62); x.lineTo(c.width, 62); x.stroke()
  x.strokeStyle = '#6c3df4'; x.lineWidth = 3; x.beginPath()
  for (let i = 0; i <= 100; i++) {
    const t = i / 100
    const y = 62 - (1 - Math.exp(-t * 5) * Math.cos(t * (4 + bounce / 9))) * 48
    i === 0 ? x.moveTo(6, y) : x.lineTo(6 + t * (c.width - 12), y)
  }
  x.stroke()
}
drawSpring(55)
$('#spring-bounce').addEventListener('input', e => {
  drawSpring(+e.target.value)
  gsap.fromTo('#config-bud', { scale: 0.94 }, { scale: 1, duration: 0.9, ease: `elastic.out(1,${1.1 - e.target.value / 130})` })
})
/* save looks + export */
const looks = JSON.parse(localStorage.getItem('zikid-looks') || '[]')
function paintLooks() {
  $('#look-strip').innerHTML = looks.map((l, i) =>
    `<button class="look-thumb" data-i="${i}" title="${l.name} · Bass ${l.bass} · ANC ${l.anc}%" style="background:linear-gradient(140deg,${l.c1},${l.c2})"></button>`).join('')
  $$('.look-thumb').forEach(t => t.onclick = () => {
    const l = looks[+t.dataset.i]
    selectColourway(COLOURWAYS.find(c => c.name === l.name) || current, false)
    state.bass = l.bass; state.anc = l.anc
    $('#d-bass').value = l.bass; $('#o-bass').textContent = (l.bass >= 0 ? '+' : '') + l.bass
    $('#d-anc').value = l.anc; $('#o-anc').textContent = l.anc + '%'
    syncConfig(); toast(`Look restored: ${l.name}`)
  })
}
paintLooks()
$('#save-look').onclick = () => {
  looks.push({ name: current.name, c1: current.c1, c2: current.c2, bass: state.bass, anc: state.anc })
  localStorage.setItem('zikid-looks', JSON.stringify(looks.slice(-8)))
  paintLooks(); toast(`Saved look: ${current.name} · Bass ${state.bass} · ANC ${state.anc}%`)
}
$('#export-card').onclick = () => {
  const c = document.createElement('canvas'); c.width = 900; c.height = 1200
  const x = c.getContext('2d')
  const g = x.createLinearGradient(0, 0, 900, 1200); g.addColorStop(0, current.c1); g.addColorStop(1, current.c2)
  x.fillStyle = g; x.fillRect(0, 0, 900, 1200)
  x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.roundRect(60, 760, 780, 340, 44); x.fill()
  x.fillStyle = '#fff'; x.font = '900 120px "Inter Tight"'; x.fillText('ZIKID', 80, 240)
  x.font = 'italic 64px Georgia'; x.fillText(current.name, 80, 340)
  x.font = '600 44px "Inter Tight"'
  x.fillText(`${config.model} · ${config.price}`, 80, 870)
  x.fillText(`Bass ${state.bass >= 0 ? '+' : ''}${state.bass} · ANC ${state.anc}%`, 80, 940)
  x.font = '32px monospace'; x.fillText('SILENCE, THEN BASS.', 80, 1030)
  const a = document.createElement('a')
  a.download = `zikid-${current.name.toLowerCase().replace(/\s/g, '-')}-card.png`
  a.href = c.toDataURL('image/png'); a.click()
  toast('Share card exported 📸')
}
/* kit tray */
const kit = new Set()
$$('[data-kit]').forEach(b => b.onclick = () => {
  kit.has(b.dataset.kit) ? kit.delete(b.dataset.kit) : kit.add(b.dataset.kit)
  b.classList.toggle('active')
  $('#kit-items').textContent = kit.size ? [...kit].join(' · ') : 'empty — pin a colourway, tips, a case finish'
})

/* anatomy hover */
$$('#anatomy li').forEach(li => li.addEventListener('pointerenter', () => {
  gsap.fromTo('#config-bud', { rotate: -2 }, { rotate: 0, duration: 0.6, ease: 'elastic.out(1,0.4)' })
}))

/* buy */
$$('.buy-btn').forEach(b => b.onclick = () => {
  config.model = b.dataset.model
  config.price = b.closest('.buy-card').querySelector('.price').textContent
  syncConfig()
  toast(`${config.model} selected — ${config.price} (concept checkout)`)
  $('#buy-pill').classList.add('show', 'open')
})
$('#notify').addEventListener('submit', e => {
  e.preventDefault()
  $('#notify-msg').textContent = '✓ You\'re on the drop list. Silence incoming.'
  e.target.reset()
})

/* footer case opens */
ScrollTrigger.create({
  trigger: '#footer', start: 'top 65%',
  onEnter: () => { $('#footer').classList.add('open'); $('.footer-keep').textContent = 'CASE OPEN — SILENCE, THEN BASS.' },
  onLeaveBack: () => { $('#footer').classList.remove('open'); $('.footer-keep').textContent = 'KEEP SCROLLING TO OPEN THE CASE ↓' }
})
gsap.utils.toArray('.bento,.buy-card,.creator-card').forEach((el, i) => {
  gsap.fromTo(el, { y: 56, opacity: 0 }, { y: 0, opacity: 1, duration: 0.85, delay: (i % 4) * 0.07, ease: 'power3.out', immediateRender: false, scrollTrigger: { trigger: el, start: 'top 95%', once: true } })
})

syncConfig()
console.log('%cZIKID%c silence, then bass.', 'background:#c6f135;font-weight:900;padding:2px 8px', '')

/* QA screenshot helper: ?shot=<section-id> jumps instantly */
const shotId = new URLSearchParams(location.search).get('shot')
if (shotId) { lenis.stop(); setTimeout(() => { const el = document.getElementById(shotId); if (el) { window.scrollTo(0, el.offsetTop - 40); ScrollTrigger.refresh(); ScrollTrigger.update() } }, 800) }

/* dialkit keyboard: hold B/A + scroll adjusts bass/ANC */
let heldKey = null
addEventListener('keydown', e => { if (['b','a'].includes(e.key.toLowerCase()) && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) heldKey = e.key.toLowerCase() })
addEventListener('keyup', () => heldKey = null)
addEventListener('wheel', e => {
  if (!heldKey) return
  e.preventDefault()
  const d = e.deltaY < 0 ? 1 : -1
  if (heldKey === 'b') { state.bass = Math.max(-6, Math.min(12, state.bass + d)); $('#d-bass').value = state.bass; $('#o-bass').textContent = (state.bass >= 0 ? '+' : '') + state.bass }
  else { state.anc = Math.max(0, Math.min(100, state.anc + d * 5)); $('#d-anc').value = state.anc; $('#o-anc').textContent = state.anc + '%' }
  $('#eq-name').textContent = eqName(); syncConfig()
}, { passive: false })

/* premotio trail: bud dots follow cursor in editorial */
const editorial = $('#editorial')
let lastTrail = 0
editorial.addEventListener('pointermove', e => {
  if (reduced || performance.now() - lastTrail < 70) return
  lastTrail = performance.now()
  const r = editorial.getBoundingClientRect()
  const dot = document.createElement('span')
  dot.textContent = '🎧'
  dot.style.cssText = `position:absolute;left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;font-size:${14 + Math.random() * 16}px;pointer-events:none;z-index:3`
  editorial.appendChild(dot)
  gsap.to(dot, { y: -46, rotate: Math.random() * 50 - 25, opacity: 0, duration: 1.1, ease: 'power2.out', onComplete: () => dot.remove() })
})

/* testimonial marquee (whirrls loop cards) */
const TESTI = [
  ['@nimalruns', 'ANC ate the Galle Road traffic for breakfast.'],
  ['@raviFPS', 'Heard footsteps before the peek. GG.'],
  ['@amaya.eats', 'Mum hears only me from Pettah market. Sorcery.'],
  ['@kasunbass', 'Baila drop through Baila Pink should be illegal.'],
  ['@tharu.reads', 'Tiny ears, finally. Invisible fit.'],
  ['@shenali.codes', 'Deep-work mode: Ultraviolet + podcast flat.']
]
const testiHTML = TESTI.map(([h, q]) => `<div class="testi-card"><strong>“${q}”</strong><span>${h} · concept wearer*</span></div>`).join('')
$('#testi-track').innerHTML = testiHTML + testiHTML

/* voice orb (affectui bonus): dot sphere breathing with ANC */
const orb = $('#voice-orb'), ox = orb.getContext('2d')
let orbT = 0
;(function drawOrb() {
  const w = orb.width, h = orb.height, cx = w / 2, cy = h / 2
  ox.clearRect(0, 0, w, h)
  const breathe = 1 + Math.sin(orbT * 1.6) * 0.06 + (ancMode === 'on' ? Math.sin(orbT * 5) * 0.03 : 0)
  for (let i = 0; i < 260; i++) {
    const a = i * 2.39996, y = 1 - (i / 259) * 2, r = Math.sqrt(1 - y * y)
    const rot = orbT * 0.35
    const x3 = Math.cos(a) * r, z3 = Math.sin(a) * r
    const xr = x3 * Math.cos(rot) - z3 * Math.sin(rot)
    const zr = x3 * Math.sin(rot) + z3 * Math.cos(rot)
    const R = 52 * breathe
    ox.fillStyle = zr > 0 ? (ancMode === 'off' ? '#ff5c8a' : '#c6f135') : 'rgba(143,123,255,.45)'
    ox.beginPath(); ox.arc(cx + xr * R, cy + y * R, zr > 0 ? 2.1 : 1.3, 0, 7); ox.fill()
  }
  orbT += 0.022
  if (!reduced) requestAnimationFrame(drawOrb)
})()

/* --- critic fix pass: buy-pill occlusion, copy config, kit pin, aria, keys, perf gating --- */
const pillHide = new IntersectionObserver(entries => {
  const hide = entries.some(e => e.isIntersecting)
  $('#buy-pill').style.opacity = hide ? '0' : '1'
  $('#buy-pill').style.pointerEvents = hide ? 'none' : 'auto'
}, { threshold: 0.12 })
;['#ring', '#config', '#buy', '#footer'].forEach(sel => { const el = $(sel); if (el) pillHide.observe(el) })

$('#copy-config')?.addEventListener('click', async () => {
  const txt = `Zikid config — ${config.model} · ${current.name} · Bass ${state.bass >= 0 ? '+' : ''}${state.bass} · Treble ${state.treble >= 0 ? '+' : ''}${state.treble} · ANC ${state.anc}% · ${config.price} (concept)`
  try { await navigator.clipboard.writeText(txt); toast('Config copied 📋') }
  catch { toast(txt) }
})
$('#pin-colourway')?.addEventListener('click', e => {
  const label = `${current.name} colourway`
  kit.has(label) ? kit.delete(label) : kit.add(label)
  e.currentTarget.classList.toggle('active')
  $('#kit-items').textContent = kit.size ? [...kit].join(' · ') : 'empty — pin a colourway, tips, a case finish'
  toast(kit.has(label) ? `${current.name} pinned to your kit` : `${current.name} unpinned`)
})
$$('.seg-btn').forEach(b => {
  b.setAttribute('aria-pressed', b.classList.contains('active'))
  b.addEventListener('click', () => b.parentElement.querySelectorAll('.seg-btn').forEach(x => x.setAttribute('aria-pressed', x === b)))
})
;[0, 1].forEach(i => {
  const el = i ? $('#gs2') : $('#gs1')
  el.setAttribute('role', 'slider'); el.setAttribute('aria-label', `Gradient stop ${i + 1}`)
  el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', 100); el.setAttribute('aria-valuenow', stops[i])
  el.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    stops[i] = Math.max(0, Math.min(100, stops[i] + (e.key === 'ArrowRight' ? 4 : -4)))
    el.setAttribute('aria-valuenow', stops[i]); paintGrad()
  })
})
xy.addEventListener('keydown', e => {
  const step = 0.06
  let x = parseFloat(xyDot.style.left || 62) / 100, y = parseFloat(xyDot.style.top || 38) / 100
  if (e.key === 'ArrowLeft') x -= step; else if (e.key === 'ArrowRight') x += step
  else if (e.key === 'ArrowUp') y -= step; else if (e.key === 'ArrowDown') y += step; else return
  e.preventDefault()
  const r = xy.getBoundingClientRect()
  xyMove({ clientX: r.left + Math.max(0, Math.min(1, x)) * r.width, clientY: r.top + Math.max(0, Math.min(1, y)) * r.height })
})
/* pause heavy canvas loops off-screen */
const loopGate = new IntersectionObserver(entries => {
  entries.forEach(e => { e.target.dataset.onScreen = e.isIntersecting ? '1' : '' })
}, { threshold: 0.05 })
;['#wave', '#lat-wave', '#lab-canvas', '#voice-orb', '#dotfield'].forEach(sel => { const el = $(sel); if (el) loopGate.observe(el) })

/* --- depth pass 2: missing elements made real --- */
/* gallery colour filter */
const PROFILE_COLOURS = ['lime', 'violet', 'pink', 'blue', 'pink', 'violet']
$$('.profile-card').forEach((card, i) => card.dataset.col = PROFILE_COLOURS[i])
let gTag = 'all', gCol = 'all'
function applyGalleryFilters() {
  $$('.profile-card').forEach(card => {
    card.classList.toggle('hide', (gTag !== 'all' && card.dataset.tag !== gTag) || (gCol !== 'all' && card.dataset.col !== gCol))
  })
  galleryCount()
}
$$('.gfilter').forEach(b => b.addEventListener('click', () => { gTag = b.dataset.f; applyGalleryFilters() }))
$$('.gcol').forEach(b => b.onclick = () => {
  $$('.gcol').forEach(x => x.classList.toggle('active', x === b))
  gCol = b.dataset.col; applyGalleryFilters()
})
/* fading community grid */
$('#fade-grid').innerHTML = Array.from({ length: 24 }, (_, i) => {
  const c = COLOURWAYS[i % COLOURWAYS.length]
  return `<div class="fade-tile" style="background:linear-gradient(140deg,${c.c1},${c.c2})">${c.emoji}</div>`
}).join('')
/* blur-crossfade spec panel on colourway change */
const _select = selectColourway
selectColourway = function (c, announce) {
  const panel = $('#config-spec-panel')
  if (panel && c !== current) {
    gsap.to(panel, {
      filter: 'blur(8px)', opacity: 0.25, scale: 0.985, duration: 0.21, ease: 'power2.in',
      onComplete: () => {
        $('#csp-name').textContent = c.name
        $('#csp-line').textContent = `${c.mood[0].toUpperCase() + c.mood.slice(1)} world · ${c.trio} · LED matched`
        gsap.to(panel, { filter: 'blur(0px)', opacity: 1, scale: 1, duration: 0.42, ease: 'power3.out' })
      }
    })
  }
  _select(c, announce)
}
/* light-position pad relights config stage */
const lightPad = $('#light-pad'), lightDot = $('#light-dot')
let lightDown = false
const lightMove = e => {
  const r = lightPad.getBoundingClientRect()
  const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
  const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
  lightDot.style.left = x * 100 + '%'; lightDot.style.top = y * 100 + '%'
  lightPad.style.background = `radial-gradient(circle at ${x * 100}% ${y * 100}%,#fff7d6,#efeaff 70%)`
  const svg = $('.cb-svg')
  if (svg) svg.style.filter = `drop-shadow(${(x - 0.5) * -36}px ${(y - 0.3) * 30 + 18}px 34px rgba(23,16,43,.32)) brightness(${1.08 - y * 0.16})`
}
lightPad?.addEventListener('pointerdown', e => { lightDown = true; lightPad.setPointerCapture(e.pointerId); lightMove(e) })
lightPad?.addEventListener('pointermove', e => lightDown && lightMove(e))
lightPad?.addEventListener('pointerup', () => { lightDown = false; toast('Stage relit ☀') })
/* layers/view visibly affect SVG parts */
function syncSvgParts() {
  const left = $('[data-part="left"]'), right = $('[data-part="right"]'), casep = $('[data-part="casepart"]')
  if (!left) return
  left.style.opacity = state.view === 'case' || !state.layers.shell ? 0.12 : 1
  right.style.opacity = state.view !== 'both' || !state.layers.shell ? 0.12 : 1
  casep.style.opacity = state.view === 'left' || !state.layers.case ? 0.12 : 1
  $$('.cb-driver').forEach(d => d.style.opacity = state.layers.driver ? 1 : 0.1)
}
$$('.layer-btn,.view-btn').forEach(b => b.addEventListener('click', () => setTimeout(syncSvgParts, 30)))
syncSvgParts()
/* intent chips: answer also as toast so it is seen after scroll */
$$('.intent').forEach(b => b.addEventListener('click', () => setTimeout(() => toast(b.dataset.msg), 900)))
/* doodle sparkles scattered (whirrls system, more than two) */
const sparkSVG = '<svg viewBox="0 0 40 40" width="34" height="34"><path d="M20 2 L24 16 L38 20 L24 24 L20 38 L16 24 L2 20 L16 16 Z" fill="currentColor"/></svg>'
;[['#finder', '86%', '12%'], ['#finder', '6%', '78%'], ['#gallery', '92%', '8%'], ['#buy', '4%', '16%'], ['#config', '94%', '70%'], ['#bento', '3%', '10%']]
  .forEach(([sel, left, top], i) => {
    const host = $(sel); if (!host) return
    const s = document.createElement('span')
    s.className = 'doodle-spark'; s.innerHTML = sparkSVG
    s.style.left = left; s.style.top = top
    s.style.color = ['#ff5c8a', '#6c3df4', '#14c8b8'][i % 3]
    host.appendChild(s)
    if (!reduced) gsap.to(s, { rotate: 24, scale: 1.25, yoyo: true, repeat: -1, duration: 1.6 + i * 0.2, ease: 'sine.inOut' })
  })

/* final polish: aria values, ring pressed, kit->pill, profile tabs */
xy.setAttribute('aria-valuemin', 0); xy.setAttribute('aria-valuemax', 100); xy.setAttribute('aria-valuenow', 62)
xy.addEventListener('keydown', () => setTimeout(() => xy.setAttribute('aria-valuenow', Math.round(parseFloat(xyDot.style.left || 62))), 30))
lightPad?.setAttribute('aria-valuemin', 0); lightPad?.setAttribute('aria-valuemax', 100); lightPad?.setAttribute('aria-valuenow', 70)
lightPad?.addEventListener('keydown', e => {
  const r = lightPad.getBoundingClientRect()
  let x = parseFloat(lightDot.style.left || 70) / 100, y = parseFloat(lightDot.style.top || 30) / 100
  if (e.key === 'ArrowLeft') x -= 0.08; else if (e.key === 'ArrowRight') x += 0.08
  else if (e.key === 'ArrowUp') y -= 0.08; else if (e.key === 'ArrowDown') y += 0.08; else return
  e.preventDefault()
  lightMove({ clientX: r.left + Math.max(0, Math.min(1, x)) * r.width, clientY: r.top + Math.max(0, Math.min(1, y)) * r.height })
  lightPad.setAttribute('aria-valuenow', Math.round(x * 100))
})
const _sync = syncConfig
syncConfig = function () {
  _sync()
  $$('.ring-card').forEach(card => {
    const name = card.querySelector('strong')?.textContent
    card.setAttribute('aria-pressed', name === current.name)
    card.setAttribute('aria-label', `Colourway ${name}${name === current.name ? ' (selected)' : ''}`)
  })
  if (kit.size) $('#buy-pill-text').textContent = `${config.model} · ${current.name} + ${kit.size} kit item${kit.size > 1 ? 's' : ''}`
}
syncConfig()
$$('.pc-tabs span').forEach(tab => {
  tab.style.cursor = 'pointer'; tab.tabIndex = 0
  const go = () => toast(`${tab.textContent} — concept profile, nothing here yet ✦`)
  tab.addEventListener('click', go)
  tab.addEventListener('keydown', e => { if (e.key === 'Enter') go() })
})
