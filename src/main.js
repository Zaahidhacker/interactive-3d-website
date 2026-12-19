import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { initStage, state, setColourway, replayDrop, resetView, zoomIn, applyLayers, applyView } from './three-scene.js'

gsap.registerPlugin(ScrollTrigger)
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
if (reduced) gsap.defaults({ duration: 0, ease: 'none' })
const fmtRs = n => 'Rs ' + Math.round(n).toLocaleString('en-US') + '*'
const signed = v => (v >= 0 ? '+' : '') + v
/* inline SVG bud glyph — replaces every emoji the JS used to inject */
const budSVG = (c1 = '#c6f135', c2 = '#6c3df4', size = 64) =>
  `<svg viewBox="0 0 80 100" width="${size}" height="${size * 1.25}" aria-hidden="true" focusable="false"><defs><linearGradient id="bg${c1.slice(1)}${c2.slice(1)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><ellipse cx="35" cy="33" rx="26" ry="31" fill="url(#bg${c1.slice(1)}${c2.slice(1)})"/><path d="M50 18 q16 4 14 16 q-12 6 -21 -3 z" fill="#f2f0ff"/><rect x="21" y="52" width="17" height="44" rx="8.5" fill="url(#bg${c1.slice(1)}${c2.slice(1)})" transform="rotate(8 27 73)"/><circle cx="30" cy="30" r="5.5" fill="#17102b"/></svg>`
const initials = name => name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()

/* Real perf gating: a gated loop only runs rAF while its canvas is on
   screen AND the tab is visible AND motion is allowed. Reduced motion
   gets exactly one static frame per visibility change / refresh(). */
const gatedLoops = []
const loopIO = new IntersectionObserver(entries => {
  entries.forEach(e => gatedLoops.forEach(([el, api]) => { if (el === e.target) api.set(e.isIntersecting) }))
}, { threshold: 0.02 })
function gatedLoop(el, frame) {
  if (!el) return { set() {}, refresh() {}, get running() { return false } }
  let raf = 0, on = false
  const tick = () => {
    raf = 0
    if (!on || reduced || document.hidden) return
    frame()
    raf = requestAnimationFrame(tick)
  }
  const api = {
    set(v) {
      on = v; el.dataset.onScreen = v ? '1' : ''
      if (v) { if (reduced) frame(); else if (!raf && !document.hidden) raf = requestAnimationFrame(tick) }
      else if (raf) { cancelAnimationFrame(raf); raf = 0 }
    },
    refresh() { if (on && reduced) frame() },
    resume() { if (on && !reduced && !raf && !document.hidden) raf = requestAnimationFrame(tick) },
    get running() { return !!raf },
    get on() { return on }
  }
  gatedLoops.push([el, api]); loopIO.observe(el)
  return api
}
document.addEventListener('visibilitychange', () => gatedLoops.forEach(([, api]) => api.resume()))

const lenis = new Lenis({ lerp: reduced ? 1 : 0.09 })
lenis.on('scroll', ScrollTrigger.update)
gsap.ticker.add(t => lenis.raf(t * 1000))
gsap.ticker.lagSmoothing(0)
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const t = $(a.getAttribute('href')); if (t) { e.preventDefault(); lenis.scrollTo(t, { offset: -60 }) }
}))

/* ---------- data ---------- */
const COLOURWAYS = [
  { name: 'Volt', mood: 'loud', c1: '#c6f135', c2: '#6c3df4', trio: 'lime / ink / violet' },
  { name: 'Ultraviolet', mood: 'night', c1: '#6c3df4', c2: '#bd9fff', trio: 'violet / plum / lilac' },
  { name: 'Toxic', mood: 'sport', c1: '#14e0a0', c2: '#0a5c46', trio: 'toxic green / deep / snow' },
  { name: 'Baila Pink', mood: 'loud', c1: '#ff5c8a', c2: '#ff9e3d', trio: 'pink / marigold / plum' },
  { name: 'Lagoon', mood: 'calm', c1: '#2ec5e8', c2: '#1450a0', trio: 'lagoon / deep blue / snow' },
  { name: 'Midnight', mood: 'night', c1: '#23232e', c2: '#4a4a5e', trio: 'ink / graphite / volt' },
  { name: 'Apricot', mood: 'calm', c1: '#ffb37a', c2: '#ff7a59', trio: 'apricot / coral / cream' }
]
let current = COLOURWAYS[0]
const config = { model: 'Zikid One', price: 'Rs 24,990*' }
/* kit: pinned colourway is included; extras carry real concept prices that
   flow into the buy pill total + price note */
const KIT_PRICES = { 'XS tips': 990, 'Wireless case': 4990, 'Engraving': 1490 }
const kitState = { pinned: null, extras: new Set() }
const kitExtraTotal = () => [...kitState.extras].reduce((t, k) => t + (KIT_PRICES[k] || 0), 0)
const kitLabels = () => [...(kitState.pinned ? [`${kitState.pinned} colourway (included)`] : []), ...[...kitState.extras].map(k => `${k} +${fmtRs(KIT_PRICES[k])}`)]
const basePrice = () => parseInt(config.price.replace(/[^0-9]/g, ''), 10) || 0
state.eq = [6, 3, 0, 2, 4]

function toast(msg, undo) {
  const t = $('#toast')
  t.innerHTML = msg + (undo ? '<button id="toast-undo">Undo</button>' : '')
  t.classList.add('show')
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3400)
  if (undo) $('#toast-undo').onclick = () => { undo(); t.classList.remove('show') }
}
function syncConfig() {
  const extra = kitExtraTotal(), total = basePrice() + extra
  const kitNote = kitLabels().length ? ` · Kit: ${kitLabels().join(', ')}` : ''
  const txt = `Your Zikid: ${current.name} · Bass ${signed(state.bass)} · ANC ${state.anc}%${kitNote}`
  $('#config-summary').textContent = txt
  $('#buy-pill-config').textContent = `${txt} · Total ${fmtRs(total)}${extra ? ` (incl. ${fmtRs(extra)} kit extras)` : ''}`
  $('#buy-pill-text').textContent = `${config.model} · ${current.name}${kitLabels().length ? ` + kit (${kitLabels().length})` : ''}`
  $('#buy-pill-price').textContent = fmtRs(total)
  $('#buy-pill-price').title = extra ? `${config.price} base + ${fmtRs(extra)} kit extras` : config.price
  const rf = $('#recipe-finish'); if (rf) rf.textContent = `${current.name} — ${current.trio}`
  document.documentElement.style.setProperty('--cb1', current.c1)
  document.documentElement.style.setProperty('--cb2', current.c2)
  const cb = $('#config-bud'); if (cb) { cb.style.setProperty('--cb1', current.c1); cb.style.setProperty('--cb2', current.c2) }
  $$('.ring-card').forEach(card => {
    const name = card.dataset.name
    card.setAttribute('aria-pressed', String(name === current.name))
    card.setAttribute('aria-label', `Colourway ${name}${name === current.name ? ' (selected)' : ''}`)
  })
}

/* ---------- 3D stage ---------- */
try { initStage($('#stage')) } catch (e) { console.error('WebGL failed', e) }
setColourway(current.c1, current.c2)
ScrollTrigger.create({
  trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 0.6,
  onUpdate: s => { state.scrollPose = s.progress; state.explode = Math.max(state.explode * 0.9, s.progress * 0.55) }
})
if (!reduced) {
  gsap.from('.hero-copy > *', { y: 44, opacity: 0, stagger: 0.1, duration: 1, ease: 'power3.out', delay: 0.15 })
  gsap.from('.float-card', { scale: 0, opacity: 0, stagger: 0.12, duration: 0.9, ease: 'back.out(1.8)', delay: 0.55 })
  gsap.from('#dial-panel', { x: 60, opacity: 0, duration: 0.9, ease: 'power3.out', delay: 0.8 })
}
addEventListener('pointermove', e => {
  if (reduced) return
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
$('#replay-drop').onclick = () => { replayDrop(); if (!reduced) gsap.fromTo('.hero-copy h1', { scale: 0.985 }, { scale: 1, duration: 0.7, ease: 'elastic.out(1,0.45)' }) }
$$('.fx').forEach(b => b.onclick = () => {
  b.classList.toggle('active')
  document.body.classList.toggle(b.dataset.fx + '-on', b.classList.contains('active'))
})
$('#tool-reset').onclick = resetView
$('#tool-zoom').onclick = zoomIn
$('#tool-full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : $('#hero').requestFullscreen?.()

/* hotspots: anchored to the bud group safe zone (right-of-centre on
   desktop where three-scene offsets the group, centre on small screens),
   never over the left-hand copy/CTAs; hidden on phones where the buds sit
   behind the dial slab. 28px hit area set inline so it holds even if CSS
   changes. */
const pop = $('#hotspot-pop')
const HOTSPOTS = [ // [desktop x, desktop y, tablet x, tablet y] in % of hero
  [69, 31, 62, 30], // driver — right bud head
  [52, 50, 42, 42], // mic — left bud stem
  [60, 67, 52, 58]  // LED — case front, clear of dial panel
]
function placeHotspots() {
  const mobile = matchMedia('(max-width: 760px)').matches
  const tablet = !mobile && matchMedia('(max-width: 1100px)').matches
  $$('.hotspot').forEach((h, i) => {
    const [dx, dy, tx, ty] = HOTSPOTS[i] || HOTSPOTS[0]
    h.style.setProperty('--x', (tablet ? tx : dx) + '%')
    h.style.setProperty('--y', (tablet ? ty : dy) + '%')
    h.style.width = h.style.height = '28px'
    h.style.minWidth = h.style.minHeight = '28px'
    h.classList.toggle('hotspot-hidden', mobile)
    h.style.display = mobile ? 'none' : ''
    h.setAttribute('aria-hidden', String(mobile))
    h.tabIndex = mobile ? -1 : 0
  })
  if (mobile) pop.classList.remove('show')
}
placeHotspots(); addEventListener('resize', placeHotspots)
$$('.hotspot').forEach(h => h.addEventListener('click', () => {
  pop.textContent = h.dataset.pop
  const hero = $('#hero').getBoundingClientRect(), r = h.getBoundingClientRect()
  pop.style.left = Math.max(12, Math.min(hero.width - 260, r.left - hero.left + 20)) + 'px'
  pop.style.top = Math.max(12, r.top - hero.top - 8) + 'px'
  pop.classList.add('show')
  clearTimeout(pop._h); pop._h = setTimeout(() => pop.classList.remove('show'), 3200)
}))

/* scramble word */
const scrambleEl = $('#scramble'), words = ['bass.', 'baila.', 'beats.', 'bass.']
let wi = 0, heroOnScreen = true
new IntersectionObserver(([e]) => heroOnScreen = e.isIntersecting, { threshold: 0.05 }).observe($('#hero'))
setInterval(() => {
  if (reduced || document.hidden || !heroOnScreen) return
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
  const cw = Math.max(2, df.clientWidth / 2), ch = Math.max(2, df.clientHeight / 2)
  if (df.width !== cw || df.height !== ch) { df.width = cw; df.height = ch }
  const w = df.width, h = df.height
  dfx.clearRect(0, 0, w, h)
  const gap = 15
  for (let y = gap; y < h; y += gap) for (let x = gap; x < w; x += gap) {
    const v = Math.sin(x * 0.014 + dfT) * Math.cos(y * 0.017 - dfT * 0.8)
    const r = Math.max(0.4, (v + 1) * 1.9)
    dfx.fillStyle = v > 0.55 ? 'rgba(198,241,53,.85)' : 'rgba(189,159,255,.5)'
    dfx.beginPath(); dfx.arc(x, y, r, 0, 7); dfx.fill()
  }
  dfT += 0.016 * state.energy
}
const dotLoop = gatedLoop(df, drawDots)

/* ---------- chrome: progress, chapter, cursor, buy pill ---------- */
addEventListener('scroll', () => {
  const p = scrollY / (document.body.scrollHeight - innerHeight)
  $('#progress').style.width = p * 100 + '%'
  $('#buy-pill').classList.toggle('show', scrollY > innerHeight * 0.75)
}, { passive: true })
/* Chapter counter — deterministic midpoint rule, not IO entry order:
   the chapter is the LAST section (in DOM order) whose top has crossed
   the viewport midpoint. Un-numbered sections map to the nearest chapter
   (editorial keeps 08, specs/buy/footer keep 09) so the counter never
   drifts or blanks. Ring anchor => 05/09, Config/footer => 09/09. */
const CHAPTER_MAP = { editorial: '08', specs: '09', buy: '09', footer: '09' }
const chapterEls = $$('section, footer').map(el => ({
  el, ch: el.dataset.chapter || el.dataset.chapterMap || CHAPTER_MAP[el.id]
})).filter(x => x.ch)
let lastChapter = ''
function updateChapter() {
  const mid = innerHeight * 0.5
  let cur = chapterEls[0]?.ch || '01'
  for (const { el, ch } of chapterEls) if (el.getBoundingClientRect().top <= mid) cur = ch
  if (cur !== lastChapter) { lastChapter = cur; const c = $('#chapter'); if (c) c.textContent = `${cur} / 09` }
  return cur
}
let chapterRaf = 0
const queueChapter = () => { if (!chapterRaf) chapterRaf = requestAnimationFrame(() => { chapterRaf = 0; updateChapter() }) }
addEventListener('scroll', queueChapter, { passive: true })
lenis.on('scroll', queueChapter)
addEventListener('resize', queueChapter)
new IntersectionObserver(queueChapter, { rootMargin: '-50% 0px -50% 0px' }).observe(document.body)
updateChapter()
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
  if (reduced) gsap.set(h.querySelectorAll('.w'), { filter: 'blur(0px)', opacity: 1, y: 0 })
  else gsap.to(h.querySelectorAll('.w'), {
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
function highlightTarget(sel) {
  const el = $(sel); if (!el) return
  el.style.transition = 'box-shadow .45s ease'
  el.style.boxShadow = 'inset 0 0 0 4px var(--volt, #c6f135)'
  setTimeout(() => { el.style.boxShadow = 'inset 0 0 0 0 transparent' }, reduced ? 1600 : 2100)
  if (!reduced) gsap.fromTo(el, { scale: 0.998 }, { scale: 1, duration: 0.6, ease: 'power2.out', clearProps: 'scale' })
}
$$('.intent').forEach(b => b.onclick = () => {
  $$('.intent').forEach(x => x.setAttribute('aria-pressed', String(x === b)))
  fitAnswer(b.dataset.msg)
  lenis.scrollTo(b.dataset.target, { offset: -40, duration: reduced ? 0 : 1.1,
    onComplete: () => { toast(b.dataset.msg); highlightTarget(b.dataset.target); updateChapter() } })
  if (reduced) setTimeout(() => { toast(b.dataset.msg); highlightTarget(b.dataset.target) }, 60)
})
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
/* CSS marquee/drift animations rest while off-screen (and under reduced) */
const restIO = new IntersectionObserver(entries => entries.forEach(e => {
  e.target.style.animationPlayState = (!reduced && e.isIntersecting && !document.hidden) ? 'running' : 'paused'
  e.target.dataset.resting = e.isIntersecting ? '' : '1'
}), { threshold: 0.02 })
const restWhenOffscreen = sel => $$(sel).forEach(el => { if (reduced) el.style.animationPlayState = 'paused'; restIO.observe(el) })
restWhenOffscreen('.ticker-track')

/* ---------- index ---------- */
const POSE_GLYPH = {
  anc: '<svg viewBox="0 0 100 100" width="92" height="92" aria-hidden="true"><circle cx="50" cy="50" r="34" fill="none" stroke="#fff" stroke-width="7"/><line x1="26" y1="74" x2="74" y2="26" stroke="#c6f135" stroke-width="9" stroke-linecap="round"/></svg>',
  bass: '<svg viewBox="0 0 100 100" width="92" height="92" aria-hidden="true"><rect x="14" y="38" width="10" height="24" rx="5" fill="#17102b"/><rect x="32" y="26" width="10" height="48" rx="5" fill="#17102b"/><rect x="50" y="14" width="10" height="72" rx="5" fill="#fff"/><rect x="68" y="30" width="10" height="40" rx="5" fill="#17102b"/></svg>',
  calls: '<svg viewBox="0 0 100 100" width="92" height="92" aria-hidden="true"><circle cx="50" cy="50" r="10" fill="#fff"/><path d="M32 32 a26 26 0 0 0 0 36 M68 32 a26 26 0 0 1 0 36 M22 22 a40 40 0 0 0 0 56 M78 22 a40 40 0 0 1 0 56" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/></svg>',
  battery: '<svg viewBox="0 0 100 100" width="92" height="92" aria-hidden="true"><rect x="12" y="32" width="66" height="36" rx="10" fill="none" stroke="#17102b" stroke-width="6"/><rect x="18" y="38" width="44" height="24" rx="5" fill="#17102b"/><rect x="82" y="43" width="7" height="14" rx="3" fill="#17102b"/></svg>',
  fit: budSVG('#ffffff', '#ffd3e0', 74)
}
const POSES = {
  anc: ['<strong>ANC</strong> — adaptive silence that reads the room 48,000 times a second.*', 'radial-gradient(circle at 32% 30%,#8f6bff,#6c3df4 55%,#2a1470)'],
  bass: ['<strong>BASS</strong> — 11mm bio-cellulose with a baila-ready low end. Feel the drop in your ribs.*', 'radial-gradient(circle at 32% 30%,#d8ff6a,#7ac70c 55%,#2c4d00)'],
  calls: ['<strong>CALLS</strong> — six mics isolate your voice from bus, wind and Pettah traffic.*', 'radial-gradient(circle at 32% 30%,#7ad9ff,#3074fe 55%,#0a2a6e)'],
  battery: ['<strong>BATTERY</strong> — 10 hours in the buds, 30 more in the case. 10 minutes buys 5 hours.*', 'radial-gradient(circle at 32% 30%,#ffd76a,#ff9e1a 55%,#7a3d00)'],
  fit: ['<strong>FIT</strong> — 4.1 grams, six tip sizes, a stem that disappears. All-day, no ache.*', 'radial-gradient(circle at 32% 30%,#ffb3c8,#ff5c8a 55%,#7a1030)']
}
function setPose(key) {
  const [copy, bg] = POSES[key]
  $$('.index-list li').forEach(li => { li.classList.toggle('active', li.dataset.pose === key); li.setAttribute('aria-pressed', String(li.dataset.pose === key)) })
  if (!reduced) gsap.fromTo('#index-orb', { scale: 0.82, rotate: -8 }, { scale: 1, rotate: 0, duration: 0.8, ease: 'elastic.out(1,0.5)' })
  $('#index-orb').style.background = bg
  const orbGlyph = $('#index-emoji'); if (orbGlyph) orbGlyph.innerHTML = POSE_GLYPH[key]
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
function drawWave() {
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
}
const waveLoop = gatedLoop(wave, drawWave)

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
  /* at most 5 words legible at once: words outside the depth window
     [0.08, 0.72] are fully faded, and the ring radius keeps them clear
     of the centred title instead of piling behind it */
  slabs.forEach((el, i) => {
    const depth = ((i / slabs.length) + p) % 1
    const scale = 0.25 + depth * 2.1
    const angle = i * 137.5
    const rad = 16 + (1 - depth) * 30
    el.style.transform = `translate(-50%,-50%) translate(${Math.cos(angle) * rad}vw,${Math.sin(angle) * rad * 0.62}vh) scale(${scale}) rotate(${(i % 2 ? -1 : 1) * depth * 18}deg)`
    const fadeIn = Math.min(1, Math.max(0, (depth - 0.08) / 0.14))
    const fadeOut = Math.min(1, Math.max(0, (0.72 - depth) / 0.16))
    el.style.opacity = Math.min(fadeIn, fadeOut) * (1 - p * 0.45) * 0.92
    el.style.visibility = el.style.opacity <= 0.01 ? 'hidden' : 'visible'
    el.style.color = depth > 0.55 ? '#c6f135' : '#6a55b8'
  })
  gsap.set('.tunnel-title', { scale: reduced ? 1 : 0.97 + p * 0.1, opacity: 1 })
  const scrub = $('#tunnel-scrub'); if (scrub) scrub.value = Math.round(p * 100)
}
setTunnel(reduced ? 0.45 : 0)
if (!reduced) ScrollTrigger.create({
  trigger: '#tunnel', start: 'top top', end: '+=140%', pin: true, scrub: 0.5,
  onUpdate: s => setTunnel(s.progress)
})
$('#tunnel-scrub').addEventListener('input', e => setTunnel(e.target.value / 100))

/* ---------- ring ----------
   Invariant, at rest and mid-spin: front card == selected colourway ==
   #ring-name == 3D shell colour. layoutRing() selects the front card as
   it passes (fromRing, so no counter-rotation), and selectColourway()
   rotates the ring so the chosen card IS the front card. */
const ringTrack = $('#ring-track')
let ringCards = [], ringAngle = 0, ringDragging = false, ringLastX = 0, ringTween = null, ringRolling = false
const ringStep = () => Math.PI * 2 / Math.max(1, ringCards.length)
const frontCard = () => {
  let best = -2, front = null
  ringCards.forEach(({ c }, i) => { const z = Math.cos(ringAngle + i * ringStep()); if (z > best) { best = z; front = c } })
  return front
}
const angleFor = c => { const i = ringCards.findIndex(x => x.c === c); return i < 0 ? ringAngle : -i * ringStep() }
/* nearest equivalent angle to `target` from current ringAngle (+extra turns) */
const nearestAngle = (target, extraTurns = 0) => {
  const twoPi = Math.PI * 2
  let delta = ((target - ringAngle) % twoPi + twoPi * 1.5) % twoPi - Math.PI
  return ringAngle + delta + extraTurns * twoPi
}
function spinRingTo(target, { duration = 0.7, ease = 'back.out(1.4)', onComplete } = {}) {
  ringTween?.kill()
  if (reduced || duration === 0) { ringAngle = target; layoutRing(); onComplete?.(); return }
  const proxy = { a: ringAngle }
  ringTween = gsap.to(proxy, {
    a: target, duration, ease,
    onUpdate: () => { ringAngle = proxy.a; layoutRing() },
    onComplete: () => { ringAngle = target; layoutRing(); ringTween = null; onComplete?.() }
  })
}
function buildRing(list) {
  ringTrack.innerHTML = ''
  ringCards = list.map(c => {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'ring-card' + (['Volt', 'Apricot', 'Lagoon', 'Toxic', 'Baila Pink'].includes(c.name) ? ' light' : '')
    el.dataset.name = c.name
    el.style.background = `linear-gradient(155deg,${c.c1},${c.c2})`
    el.innerHTML = `<span class="rc-bud">${budSVG(c.c1, c.c2, 72)}</span><strong>${c.name}</strong><small>${c.mood.toUpperCase()} · ${c.trio.toUpperCase()}</small>`
    el.setAttribute('aria-pressed', String(c === current))
    el.setAttribute('aria-label', `Colourway ${c.name}${c === current ? ' (selected)' : ''}`)
    el.onclick = () => selectColourway(c, true)
    ringTrack.appendChild(el)
    return { el, c }
  })
  layoutRing()
}
function layoutRing() {
  const n = ringCards.length; if (!n) return
  const R = Math.min(430, innerWidth * (innerWidth < 760 ? 0.33 : 0.42))
  ringCards.forEach(({ el }, i) => {
    const a = ringAngle + (i / n) * Math.PI * 2
    const x = Math.sin(a) * R, z = Math.cos(a)
    el.style.transform = `translate(${x}px,${Math.sin(a * 2) * 12}px) scale(${0.62 + (z + 1) * 0.26}) rotateY(${-Math.sin(a) * 32}deg)`
    el.style.opacity = 0.35 + (z + 1) * 0.325
    el.style.zIndex = Math.round(z * 10) + 10
    const sm = el.querySelector('small'); if (sm) sm.style.opacity = z > 0.72 ? 0.9 : 0
  })
  const front = frontCard()
  if (front && front !== current) selectColourway(front, false, { fromRing: true })
  else if (front) { $('#ring-name').textContent = front.name; $('#ring-mood').textContent = `${front.mood.toUpperCase()} · ${front.trio.toUpperCase()}` }
}
function selectColourway(c, announce, opts = {}) {
  const prev = current
  current = c
  setColourway(c.c1, c.c2)
  const ring = $('#ring'); if (ring) ring.style.background = `linear-gradient(180deg,${c.c1}33,#fff)`
  const glow = $('.hero-glow'); if (glow) glow.style.background = `radial-gradient(50% 50% at 50% 50%,${c.c2}99,${c.c1}44 55%,transparent 75%)`
  $$('.swatch').forEach(sw => { sw.classList.toggle('active', sw.dataset.name === c.name); sw.setAttribute('aria-pressed', String(sw.dataset.name === c.name)) })
  $('#ring-name').textContent = c.name
  $('#ring-mood').textContent = `${c.mood.toUpperCase()} · ${c.trio.toUpperCase()}`
  const g1 = document.getElementById('cbg1'), g2 = document.getElementById('cbg2')
  if (g1) { g1.setAttribute('stop-color', c.c1); g2.setAttribute('stop-color', c.c2) }
  try { paintGrad() } catch { /* gradient editor not initialised yet */ }
  syncConfig()
  /* keep the invariant: chosen colourway must be the front card */
  if (!opts.fromRing && ringCards.length && frontCard() !== c && ringCards.some(x => x.c === c))
    spinRingTo(nearestAngle(angleFor(c)), { duration: announce ? 0.65 : 0 })
  if (announce && prev !== c && !opts.quiet) toast(`Colour: ${c.name}`, () => selectColourway(prev, false))
}
const ringStage = $('#ring-stage')
ringStage.addEventListener('pointerdown', e => { ringTween?.kill(); ringDragging = true; ringLastX = e.clientX; ringStage.setPointerCapture(e.pointerId) })
ringStage.addEventListener('pointermove', e => {
  if (!ringDragging) return
  const dx = e.clientX - ringLastX; ringLastX = e.clientX
  ringAngle += dx * 0.006; layoutRing()
})
const ringEnd = () => {
  if (!ringDragging) return
  ringDragging = false
  spinRingTo(Math.round(ringAngle / ringStep()) * ringStep())
}
ringStage.addEventListener('pointerup', ringEnd); ringStage.addEventListener('pointercancel', ringEnd)
buildRing(COLOURWAYS)
$$('.mood').forEach(b => {
  b.setAttribute('aria-pressed', String(b.classList.contains('active')))
  b.onclick = () => {
    $$('.mood').forEach(x => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', String(x === b)) })
    const list = b.dataset.mood === 'all' ? COLOURWAYS : COLOURWAYS.filter(c => c.mood === b.dataset.mood)
    ringTween?.kill(); ringAngle = 0; buildRing(list.length ? list : COLOURWAYS)
    if (list[0]) selectColourway(list[0], true, { fromRing: true })
  }
})
/* Roll a look: seeded, shown, and the landing card is the selected one */
const rollBtn = $('#roll-look')
const rollReadout = document.createElement('p')
rollReadout.id = 'roll-readout'; rollReadout.className = 'mono'; rollReadout.setAttribute('role', 'status')
rollReadout.style.cssText = 'margin-top:.7rem;font-size:.72rem;letter-spacing:.14em;opacity:.75'
rollReadout.textContent = 'SEED — · ANGLE 0° · VOLT'
rollBtn?.closest('.mood-chips')?.after(rollReadout)
if (rollBtn) rollBtn.onclick = () => {
  if (!ringCards.length) return
  const seed = Math.floor(Math.random() * 9000) + 1000
  const idx = seed % ringCards.length
  const c = ringCards[idx].c
  const target = nearestAngle(-idx * ringStep(), 2) // two full turns, land exactly front
  const bass = (seed % 15) - 3
  ringRolling = true
  spinRingTo(target, {
    duration: 1.4, ease: 'power3.out',
    onComplete: () => {
      ringRolling = false
      selectColourway(c, false, { fromRing: true })
      const deg = Math.round(((ringAngle * 180 / Math.PI) % 360 + 360) % 360)
      rollReadout.textContent = `SEED ${seed} · ANGLE ${deg}° · ${c.name.toUpperCase()} · BASS ${signed(bass)}`
      toast(`Rolled ${c.name} — seed ${seed}, angle ${deg}°`)
    }
  })
  state.bass = bass; state.eq[0] = bass
  $('#d-bass').value = bass; $('#o-bass').textContent = signed(bass)
  const eq0 = $$('#eq-mixer input')[0]; if (eq0) eq0.value = bass
  $('#eq-name').textContent = eqName(); syncConfig()
  rollReadout.textContent = `SEED ${seed} · ROLLING…`
}

/* gradient stop editor — stops repaint track, preview, ring section,
   config SVG offsets AND the shell accent vars, so nothing is theatre */
const gradTrack = $('#grad-track')
let stops = [8, 92]
const hexMix = (a, b, t) => {
  const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16))
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
function paintGrad() {
  const [a, b] = stops
  const g = `linear-gradient(90deg,${current.c1} ${a}%,${current.c2} ${b}%)`
  if (gradTrack) gradTrack.style.background = g
  const prev = $('#grad-preview'); if (prev) prev.style.background = g
  const accent = hexMix(current.c1, current.c2, (a + b) / 200)
  const root = document.documentElement.style
  root.setProperty('--shell-grad', g)
  root.setProperty('--shell-accent', accent)
  root.setProperty('--grad-a', a + '%'); root.setProperty('--grad-b', b + '%')
  const ring = $('#ring')
  if (ring) ring.style.background = `linear-gradient(180deg,${current.c1}40 ${a}%,${current.c2}2b ${b}%,#fff)`
  const centre = $('.ring-centre'); if (centre) centre.style.textShadow = `0 2px 24px ${accent}66`
  const cb = $('#config-bud'); if (cb) cb.style.setProperty('--shell-grad', g)
  const g1 = document.getElementById('cbg1'), g2 = document.getElementById('cbg2')
  if (g1) { g1.setAttribute('offset', a / 100); g2.setAttribute('offset', b / 100); g1.setAttribute('stop-color', current.c1); g2.setAttribute('stop-color', current.c2) }
  ;[0, 1].forEach(i => {
    const el = i ? $('#gs2') : $('#gs1'); if (!el) return
    el.style.left = stops[i] + '%'
    el.setAttribute('aria-valuenow', stops[i])
    el.setAttribute('aria-valuetext', `Stop ${i + 1} at ${stops[i]} percent`)
  })
}
;[0, 1].forEach(i => {
  const el = i ? $('#gs2') : $('#gs1'); if (!el) return
  el.setAttribute('role', 'slider'); el.setAttribute('aria-label', `Gradient stop ${i + 1}`)
  el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', 100)
  el.addEventListener('pointerdown', e => {
    el.setPointerCapture(e.pointerId)
    const move = ev => {
      const r = gradTrack.getBoundingClientRect()
      stops[i] = Math.round(Math.min(100, Math.max(0, (ev.clientX - r.left) / r.width * 100)))
      paintGrad()
    }
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); toast(`Gradient stops ${stops[0]}% to ${stops[1]}% — shell accent updated`) }
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up)
  })
  el.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    stops[i] = e.key === 'Home' ? 0 : e.key === 'End' ? 100 : Math.max(0, Math.min(100, stops[i] + (e.key === 'ArrowRight' ? 4 : -4)))
    paintGrad()
  })
})
paintGrad()

/* ---------- bento tickers + tilt ---------- */
$$('.ticker-num').forEach(el => {
  ScrollTrigger.create({
    trigger: el, start: 'top 88%', once: true,
    onEnter: () => reduced ? el.textContent = el.dataset.to : gsap.fromTo(el, { textContent: 0 }, { textContent: +el.dataset.to, duration: 1.4, ease: 'power2.out', snap: { textContent: 1 } })
  })
})
ScrollTrigger.create({
  trigger: '.bento.big', start: 'top 80%', once: true,
  onEnter: () => $('.ring-fg').style.strokeDashoffset = 264 * 0.12
})
$$('.tilt').forEach(card => {
  if (reduced) return
  card.addEventListener('pointermove', e => {
    const r = card.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5
    gsap.to(card, { rotateY: x * 10, rotateX: -y * 10, transformPerspective: 800, duration: 0.5, ease: 'power2.out' })
  })
  card.addEventListener('pointerleave', () => gsap.to(card, { rotateX: 0, rotateY: 0, duration: 0.9, ease: 'elastic.out(1,0.5)' }))
})
const lat = $('#lat-wave'), lx = lat.getContext('2d')
let latT = 0
function drawLat() {
  lx.clearRect(0, 0, lat.width, lat.height)
  lx.strokeStyle = '#6c3df4'; lx.lineWidth = 3; lx.beginPath()
  for (let x = 0; x < lat.width; x += 4) {
    const y = 30 + Math.sin(x * 0.03 + latT) * 16 * Math.sin(x * 0.004)
    x === 0 ? lx.moveTo(x, y) : lx.lineTo(x, y)
  }
  lx.stroke(); latT += 0.12
}
const latLoop = gatedLoop(lat, drawLat)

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
}
const labLoop = gatedLoop(lab, drawLab)
$$('.lab-preset').forEach(b => { b.setAttribute('aria-pressed', String(b.classList.contains('active'))); b.onclick = () => {
  $$('.lab-preset').forEach(x => x.classList.toggle('active', x === b))
  pattern = b.dataset.pattern
  $$('.lab-preset').forEach(x => x.setAttribute('aria-pressed', String(x === b)))
  labLoop.refresh()
  toast(`Pattern: ${b.textContent}`)
} })
const labBind = (id, out, fmt, apply) => $(id).addEventListener('input', e => { $(out).textContent = fmt(+e.target.value); apply?.(+e.target.value); labLoop.refresh() })
labBind('#lab-noise', '#o-noise', v => v + '%')
labBind('#lab-dot', '#o-dot', v => v + 'px')
labBind('#lab-energy', '#o-energy', v => (v / 10).toFixed(1) + '×', v => state.energy = v / 10)
labBind('#lab-bend', '#o-bend', v => v + '°', v => {
  $('#bend-headline').style.transform = `perspective(700px) rotateX(${v}deg) skewX(${v * 0.6}deg)`
})

/* ---------- gallery ---------- */
const PROFILES = [
  { name: 'Nimal Perera', handle: '@nimalruns', bio: 'Marathoner. Zikid ANC ate the Galle Road traffic for breakfast.', tag: 'anc', grad: 'linear-gradient(120deg,#c6f135,#14e0a0)', meta: 'Colombo · 12.4K followers' },
  { name: 'Shenali Fernando', handle: '@shenali.codes', bio: 'Deep-work mode = Ultraviolet + podcast flat. Ship it.', tag: 'fit', grad: 'linear-gradient(120deg,#6c3df4,#bd9fff)', meta: 'Kandy · 8.1K followers' },
  { name: 'Ravindu Silva', handle: '@raviFPS', bio: '45ms latency. Heard the footsteps before the peek. GG.', tag: 'gaming', grad: 'linear-gradient(120deg,#ff5c8a,#ff9e3d)', meta: 'Negombo · 31K followers' },
  { name: 'Amaya Dias', handle: '@amaya.eats', bio: 'Calls from the Pettah market and mum hears only me?? Sorcery.', tag: 'calls', grad: 'linear-gradient(120deg,#2ec5e8,#1450a0)', meta: 'Colombo · 5.7K followers' },
  { name: 'Kasun Bandara', handle: '@kasunbass', bio: 'Baila drop through Baila Pink buds should be illegal.', tag: 'anc', grad: 'linear-gradient(120deg,#ffb37a,#ff7a59)', meta: 'Galle · 19K followers' },
  { name: 'Tharushi W.', handle: '@tharu.reads', bio: 'Tiny ears, finally. XS tips + 4.1g = invisible.', tag: 'fit', grad: 'linear-gradient(120deg,#23232e,#4a4a5e)', meta: 'Jaffna · 3.2K followers' }
]
$('#profile-grid').innerHTML = PROFILES.map(p => `
  <article class="profile-card" data-tag="${p.tag}">
    <div class="pc-banner" style="background:${p.grad}"><div class="pc-avatar" aria-hidden="true" style="font-weight:900;font-size:1.05rem;letter-spacing:.04em">${initials(p.name)}</div></div>
    <div class="pc-body">
      <p class="pc-name">${p.name} <span style="color:var(--accent)" title="Concept profile">✦</span></p>
      <p class="pc-handle">${p.handle}</p>
      <p class="pc-bio">“${p.bio}”</p>
      <p class="pc-meta"><span>${p.meta}</span><span>Joined 2026</span></p>
      <div class="pc-tabs" role="group" aria-label="${p.name} profile sections"><button type="button" class="pc-tab active" data-tab="Posts" aria-pressed="true">Posts</button><button type="button" class="pc-tab" data-tab="Replies" aria-pressed="false">Replies</button><button type="button" class="pc-tab" data-tab="Media" aria-pressed="false">Media</button></div>
      <p class="pc-tab-panel mono" role="status"></p>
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
  `<div class="circle-item" style="background:linear-gradient(150deg,${c.c1},${c.c2})" title="${c.name}" aria-label="${c.name} colourway">${budSVG(c.c1, c.c2, 62)}</div>`).join('')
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
if (!reduced) gsap.fromTo('.profile-card', { y: 50, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.08, duration: 0.8, ease: 'power3.out', immediateRender: false, scrollTrigger: { trigger: '#profile-grid', start: 'top 92%', once: true } })
/* profile tabs actually switch the card's panel line */
const TAB_COPY = {
  Posts: p => `Latest post — “${p.bio}”`,
  Replies: p => `Replies — concept profile, no reply thread yet.`,
  Media: p => `Media — ${p.tag.toUpperCase()} shots would live here (concept).`
}
$$('.profile-card').forEach((card, i) => {
  const prof = PROFILES[i], panel = card.querySelector('.pc-tab-panel')
  const show = tab => {
    card.querySelectorAll('.pc-tab').forEach(t => { const on = t.dataset.tab === tab; t.classList.toggle('active', on); t.setAttribute('aria-pressed', String(on)); t.style.fontWeight = on ? '800' : '500'; t.style.textDecoration = on ? 'underline' : 'none' })
    if (panel) panel.textContent = TAB_COPY[tab](prof)
  }
  card.querySelectorAll('.pc-tab').forEach(t => t.addEventListener('click', () => show(t.dataset.tab)))
  show('Posts')
})

/* ---------- config ---------- */
$('#config-swatches').innerHTML = COLOURWAYS.map(c =>
  `<button class="swatch${c === current ? ' active' : ''}" data-name="${c.name}" title="${c.name}" style="background:linear-gradient(140deg,${c.c1},${c.c2})" aria-label="${c.name}"></button>`).join('')
$$('.swatch').forEach(s => { s.setAttribute('aria-pressed', String(s.dataset.name === current.name)); s.onclick = () => selectColourway(COLOURWAYS.find(c => c.name === s.dataset.name), true) })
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
  xy.setAttribute('aria-valuenow', Math.round(x * 100))
  xy.setAttribute('aria-valuetext', `Bass ${signed(state.bass)}, treble ${signed(state.treble)}, width ${Math.round((1 - y) * 100)} percent`)
  $('#eq-name').textContent = eqName(); syncConfig()
}
xy.addEventListener('pointerdown', e => { xyDown = true; xy.setPointerCapture(e.pointerId); xyMove(e) })
xy.addEventListener('pointermove', e => xyDown && xyMove(e))
xy.addEventListener('pointerup', () => xyDown = false)
/* EQ mixer */
const bands = ['60', '230', '910', '3.6K', '14K']
$('#eq-mixer').innerHTML = bands.map((b, i) =>
  `<div class="eq-band"><input type="range" min="-12" max="12" value="${state.eq[i]}" aria-label="EQ ${b}Hz"><span>${b}</span><output class="mono">${signed(state.eq[i])}</output></div>`).join('')
const eqInputs = $$('#eq-mixer input')
function applyEQ() {
  /* every band lands in state.eq; bass/treble/glow derive from the curve
     so 230Hz warmth, 910Hz presence and 3.6K bite all move something real */
  state.bass = Math.round(state.eq[0] * 0.7 + state.eq[1] * 0.3)
  state.treble = Math.round(state.eq[3] * 0.35 + state.eq[4] * 0.65)
  state.glow = Math.max(0, Math.min(100, 60 + state.eq[2] * 4))
  $('#d-bass').value = state.bass; $('#o-bass').textContent = signed(state.bass)
  $('#d-treble').value = state.treble; $('#o-treble').textContent = signed(state.treble)
  $('#d-glow').value = state.glow; $('#o-glow').textContent = state.glow + '%'
  eqInputs.forEach((el, i) => { const o = el.parentElement.querySelector('output'); if (o) o.textContent = signed(state.eq[i]) })
  $('#eq-name').textContent = eqName() + ' · ' + state.eq.map(signed).join('/')
  syncConfig()
}
eqInputs.forEach((el, i) => el.addEventListener('input', () => { state.eq[i] = +el.value; applyEQ() }))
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
  if (!reduced) gsap.fromTo('#config-bud', { scale: 0.94 }, { scale: 1, duration: 0.9, ease: `elastic.out(1,${1.1 - e.target.value / 130})` })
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
  toast('Share card exported — PNG downloaded')
}
/* kit tray — extras add real concept prices to the buy-pill total */
function renderKit() {
  const labels = kitLabels()
  $('#kit-items').textContent = labels.length
    ? `${labels.join(' · ')} — total ${fmtRs(basePrice() + kitExtraTotal())}`
    : 'empty — pin a colourway, tips, a case finish'
  $$('[data-kit]').forEach(b => {
    const on = kitState.extras.has(b.dataset.kit)
    b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on))
    if (!b.dataset.labelled) { b.dataset.labelled = '1'; b.textContent = `${b.textContent.replace(/^\+\s*/, '+ ')} · +${fmtRs(KIT_PRICES[b.dataset.kit] || 0)}` }
  })
  const pin = $('#pin-colourway')
  if (pin) {
    const on = kitState.pinned === current.name
    pin.classList.toggle('active', on); pin.setAttribute('aria-pressed', String(on))
    pin.textContent = on ? `Pinned: ${current.name}` : `Pin ${current.name} colourway`
  }
}
$$('[data-kit]').forEach(b => b.onclick = () => {
  kitState.extras.has(b.dataset.kit) ? kitState.extras.delete(b.dataset.kit) : kitState.extras.add(b.dataset.kit)
  renderKit(); syncConfig()
  toast(kitState.extras.has(b.dataset.kit)
    ? `${b.dataset.kit} added (+${fmtRs(KIT_PRICES[b.dataset.kit])}) — total ${fmtRs(basePrice() + kitExtraTotal())}`
    : `${b.dataset.kit} removed — total ${fmtRs(basePrice() + kitExtraTotal())}`)
})
renderKit()

/* anatomy hover */
$$('#anatomy li').forEach(li => li.addEventListener('pointerenter', () => {
  if (!reduced) gsap.fromTo('#config-bud', { rotate: -2 }, { rotate: 0, duration: 0.6, ease: 'elastic.out(1,0.4)' })
  const svg = $('.cb-svg'); if (svg) svg.style.outline = '2px dashed var(--shell-accent, #6c3df4)'
  li.addEventListener('pointerleave', () => { if (svg) svg.style.outline = '' }, { once: true })
}))

/* buy */
$$('.buy-btn').forEach(b => b.onclick = () => {
  config.model = b.dataset.model
  config.price = b.closest('.buy-card').querySelector('.price').textContent
  renderKit(); syncConfig()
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
if (!reduced) gsap.utils.toArray('.bento,.buy-card,.creator-card').forEach((el, i) => {
  gsap.fromTo(el, { y: 56, opacity: 0 }, { y: 0, opacity: 1, duration: 0.85, delay: (i % 4) * 0.07, ease: 'power3.out', immediateRender: false, scrollTrigger: { trigger: el, start: 'top 95%', once: true } })
})

syncConfig()
console.log('%cZIKID%c silence, then bass.', 'background:#c6f135;font-weight:900;padding:2px 8px', '')

/* QA screenshot helper: ?shot=<section-id> jumps instantly */
const shotId = new URLSearchParams(location.search).get('shot')
if (shotId) { lenis.stop(); setTimeout(() => { const el = document.getElementById(shotId); if (el) { window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 40); ScrollTrigger.refresh(); ScrollTrigger.update(); updateChapter(); setTimeout(updateChapter, 120) } }, 800) }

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
  dot.innerHTML = budSVG(current.c1, current.c2, 16 + Math.random() * 14)
  dot.style.cssText = `position:absolute;left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;pointer-events:none;z-index:3;line-height:0`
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
function drawOrb() {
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
}
const orbLoop = gatedLoop(orb, drawOrb)

/* --- buy-pill occlusion, copy config, kit pin, a11y, motion rests --- */
/* deterministic like the chapter counter: recompute from rects on scroll,
   IO entry batches alone left the pill visible over the ring in QA shots */
const pillHideEls = ['#ring', '#config', '#buy', '#footer', '#gallery'].map(sel => $(sel)).filter(Boolean)
function updatePillVisibility() {
  const pill = $('#buy-pill'); if (!pill) return
  const hide = pillHideEls.some(el => { const r = el.getBoundingClientRect(); return r.top < innerHeight * 0.88 && r.bottom > innerHeight * 0.12 })
  pill.style.opacity = hide ? '0' : '1'
  pill.style.pointerEvents = hide ? 'none' : 'auto'
  pill.dataset.hiddenBySection = hide ? '1' : ''
}
addEventListener('scroll', updatePillVisibility, { passive: true })
lenis.on('scroll', updatePillVisibility)
new IntersectionObserver(updatePillVisibility, { threshold: [0, 0.12, 0.5] }).observe(document.body)
updatePillVisibility()

$('#copy-config')?.addEventListener('click', async () => {
  const txt = `Zikid config — ${config.model} · ${current.name} · Bass ${signed(state.bass)} · Treble ${signed(state.treble)} · ANC ${state.anc}% · EQ ${state.eq.map(signed).join('/')}${kitLabels().length ? ' · Kit: ' + kitLabels().join(', ') : ''} · Total ${fmtRs(basePrice() + kitExtraTotal())} (concept)`
  try { await navigator.clipboard.writeText(txt); toast('Config copied to clipboard') }
  catch { toast(txt) }
})
$('#pin-colourway')?.addEventListener('click', () => {
  kitState.pinned = kitState.pinned === current.name ? null : current.name
  renderKit(); syncConfig()
  toast(kitState.pinned ? `${current.name} pinned to your kit (included)` : `${current.name} unpinned`)
})
/* no fake tablist anywhere: segmented controls are toggle buttons */
$$('[role="tablist"],[role="tab"]').forEach(el => el.removeAttribute('role'))
$$('.seg-btn,.gfilter,.gcol,.fx,.layer-btn').forEach(b => {
  b.setAttribute('aria-pressed', String(b.classList.contains('active')))
  b.addEventListener('click', () => setTimeout(() => {
    const group = b.parentElement
    group?.querySelectorAll('.seg-btn,.gfilter,.gcol').forEach(x => x.setAttribute('aria-pressed', String(x.classList.contains('active'))))
    b.setAttribute('aria-pressed', String(b.classList.contains('active')))
  }, 0))
})
/* XY pad: slider semantics + keyboard (pointer path sets values in xyMove) */
xy.setAttribute('role', 'slider'); xy.tabIndex = 0
xy.setAttribute('aria-valuemin', 0); xy.setAttribute('aria-valuemax', 100)
xy.setAttribute('aria-valuenow', 62)
xy.setAttribute('aria-valuetext', `Bass ${signed(state.bass)}, treble ${signed(state.treble)}`)
xy.addEventListener('keydown', e => {
  const step = 0.06
  let x = parseFloat(xyDot.style.left || 62) / 100, y = parseFloat(xyDot.style.top || 38) / 100
  if (e.key === 'ArrowLeft') x -= step; else if (e.key === 'ArrowRight') x += step
  else if (e.key === 'ArrowUp') y -= step; else if (e.key === 'ArrowDown') y += step
  else if (e.key === 'Home') x = 0; else if (e.key === 'End') x = 1; else return
  e.preventDefault()
  const r = xy.getBoundingClientRect()
  xyMove({ clientX: r.left + Math.max(0, Math.min(1, x)) * r.width, clientY: r.top + Math.max(0, Math.min(1, y)) * r.height })
})

/* gallery colour filter (tag + colour compose) */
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
/* fading community grid: SVG buds, not emoji */
const fadeGrid = $('#fade-grid')
if (fadeGrid) fadeGrid.innerHTML = Array.from({ length: 24 }, (_, i) => {
  const c = COLOURWAYS[i % COLOURWAYS.length]
  return `<div class="fade-tile" style="background:linear-gradient(140deg,${c.c1},${c.c2})">${budSVG(c.c1, c.c2, 34)}</div>`
}).join('')
/* blur-crossfade spec panel — skipped mid-roll and under reduced motion,
   where the name/line still update instantly and stay in sync */
const _select = selectColourway
selectColourway = function (c, announce, opts) {
  const panel = $('#config-spec-panel')
  const line = `${c.mood[0].toUpperCase() + c.mood.slice(1)} world · ${c.trio} · LED matched`
  if (panel && c !== current && !ringRolling && !reduced) {
    gsap.to(panel, {
      filter: 'blur(8px)', opacity: 0.25, scale: 0.985, duration: 0.21, ease: 'power2.in', overwrite: 'auto',
      onComplete: () => {
        $('#csp-name').textContent = c.name; $('#csp-line').textContent = line
        gsap.to(panel, { filter: 'blur(0px)', opacity: 1, scale: 1, duration: 0.42, ease: 'power3.out' })
      }
    })
  } else if (panel) { $('#csp-name').textContent = c.name; $('#csp-line').textContent = line }
  _select(c, announce, opts)
  renderKit() // pin button label follows the selected colourway
}
/* light-position pad: slider semantics, keyboard + pointer relight */
const lightPad = $('#light-pad'), lightDot = $('#light-dot')
let lightDown = false
const lightMove = e => {
  const r = lightPad.getBoundingClientRect()
  const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
  const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
  lightDot.style.left = x * 100 + '%'; lightDot.style.top = y * 100 + '%'
  lightPad.style.background = `radial-gradient(circle at ${x * 100}% ${y * 100}%,#fff7d6,#efeaff 70%)`
  lightPad.setAttribute('aria-valuenow', Math.round(x * 100))
  lightPad.setAttribute('aria-valuetext', `Light at ${Math.round(x * 100)} percent across, ${Math.round(y * 100)} percent down`)
  const svg = $('.cb-svg')
  if (svg) svg.style.filter = `drop-shadow(${(x - 0.5) * -36}px ${(y - 0.3) * 30 + 18}px 34px rgba(23,16,43,.32)) brightness(${1.08 - y * 0.16})`
}
if (lightPad) {
  lightPad.setAttribute('role', 'slider'); lightPad.tabIndex = 0
  lightPad.setAttribute('aria-valuemin', 0); lightPad.setAttribute('aria-valuemax', 100)
  lightPad.setAttribute('aria-valuenow', 70)
  lightPad.setAttribute('aria-valuetext', 'Light at 70 percent across, 30 percent down')
  if (lightDot) lightDot.textContent = '' // drop the sun glyph from markup
  lightPad.addEventListener('pointerdown', e => { lightDown = true; lightPad.setPointerCapture(e.pointerId); lightMove(e) })
  lightPad.addEventListener('pointermove', e => lightDown && lightMove(e))
  lightPad.addEventListener('pointerup', () => { lightDown = false; toast('Stage relit') })
  lightPad.addEventListener('keydown', e => {
    const r = lightPad.getBoundingClientRect()
    let x = parseFloat(lightDot.style.left || 70) / 100, y = parseFloat(lightDot.style.top || 30) / 100
    if (e.key === 'ArrowLeft') x -= 0.08; else if (e.key === 'ArrowRight') x += 0.08
    else if (e.key === 'ArrowUp') y -= 0.08; else if (e.key === 'ArrowDown') y += 0.08
    else if (e.key === 'Home') x = 0; else if (e.key === 'End') x = 1; else return
    e.preventDefault()
    lightMove({ clientX: r.left + Math.max(0, Math.min(1, x)) * r.width, clientY: r.top + Math.max(0, Math.min(1, y)) * r.height })
  })
}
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
/* doodle sparkles: twinkle only while their section is on screen */
const sparkSVG = '<svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><path d="M20 2 L24 16 L38 20 L24 24 L20 38 L16 24 L2 20 L16 16 Z" fill="currentColor"/></svg>'
;[['#finder', '86%', '12%'], ['#finder', '6%', '78%'], ['#gallery', '92%', '8%'], ['#buy', '4%', '16%'], ['#config', '94%', '70%'], ['#bento', '3%', '10%']]
  .forEach(([sel, left, top], i) => {
    const host = $(sel); if (!host) return
    const sp = document.createElement('span')
    sp.className = 'doodle-spark'; sp.innerHTML = sparkSVG
    sp.style.left = left; sp.style.top = top
    sp.style.color = ['#ff5c8a', '#6c3df4', '#14c8b8'][i % 3]
    host.appendChild(sp)
    if (!reduced) {
      const tw = gsap.to(sp, { rotate: 24, scale: 1.25, yoyo: true, repeat: -1, duration: 1.6 + i * 0.2, ease: 'sine.inOut', paused: true })
      new IntersectionObserver(([e]) => e.isIntersecting && !document.hidden ? tw.play() : tw.pause(), { threshold: 0.02 }).observe(host)
    }
  })
/* marquees/drift rest off-screen (testi + creator wall built above) */
restWhenOffscreen('.testi-track, .creator-wall, .ticker-track')
document.addEventListener('visibilitychange', () => {
  if (document.hidden) $$('.ticker-track,.testi-track,.creator-wall').forEach(el => el.style.animationPlayState = 'paused')
})
renderKit(); syncConfig(); updateChapter()
/* QA hooks: lets headless checks assert counter/ring/loop state honestly */
window.__zikidQA = {
  updateChapter,
  chapter: () => $('#chapter')?.textContent,
  ring: () => ({ front: frontCard()?.name, selected: current.name, ringName: $('#ring-name')?.textContent, angleDeg: Math.round(((ringAngle * 180 / Math.PI) % 360 + 360) % 360), readout: $('#roll-readout')?.textContent }),
  loops: () => gatedLoops.map(([el, api]) => ({ id: el.id, on: api.on, running: api.running })),
  kit: () => ({ labels: kitLabels(), total: basePrice() + kitExtraTotal(), pill: $('#buy-pill-text')?.textContent, price: $('#buy-pill-price')?.textContent }),
  eq: () => [...state.eq],
  selectColourway: name => { const c = COLOURWAYS.find(x => x.name === name); if (c) selectColourway(c, false) }
}
