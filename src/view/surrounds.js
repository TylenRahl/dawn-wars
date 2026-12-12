// AROUND THE TABLE: the scenery round the battle table (the Options screen's "Around the table", src/ui/options.js).
// Exports SURROUNDS (the choices) and createSurrounds. The six:
//   clouds  Above the clouds: the table floats in a blue sky, clouds drifting under it and past its edges, birds
//   dusk    Clouds at dusk: the same at sunset, the evening light on the table too
//   cycle   Day to night: the same going round day, dusk, night (stars, moon) and dawn in two minutes
//   sea     The sea: an island with sand and surf; fish, a dolphin, a whale, a sea serpent
//   field   Floating field: the battle map carried on a slab of earth over a valley (mountains, town, castle, fields,
//           a lake), a frog pond at its corner; its own weather comes and goes round the table but never falls on it
//   pond    In a pond: the table a tiny mossy island among giant lily pads, frogs, koi and dragonflies
// Drawn on a canvas at a third of the screen's resolution and enlarged with hard pixels, in inches through the board's
// camera (the world container's position and scale, src/view/board.js), so it pans and zooms with the table: one
// picture under the table, one over it for the clouds that cross its edges and the light. Decoration only: it decides
// nothing, reads no rule, and its randomness is its own seeded generator, never the game's dice.
//
// The scenery is drawn through the module's `buf` and `bc` (a canvas and its 2-D context), pointed at each layer in
// turn by createSurrounds at the bottom.
import { TABLE } from '../rules/table.js'
import { Sprite, Texture } from 'pixi.js'

const K = 3                       // screen pixels per scenery pixel (the hard-pixel look)
let buf = null                    // the canvas being drawn on now, and its 2-D context
let bc = null
let W = 0, Hh = 0, ppi = 1, pan = { x: 0, y: 0 }   // the screen's size and the board's camera, set each frame

// ---------------------------------------------------------------- the scenery
function rng (seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

// inches -> scenery pixels
const X = x => (pan.x + x * ppi) / K
const Y = y => (pan.y + y * ppi) / K
const R = r => Math.max(0.5, r * ppi / K)
// ---------------------------------------------------------------- drawing helpers (on the scenery buffer)
function circ (x, y, r, col, out) {
  if (out) { bc.fillStyle = out; bc.beginPath(); bc.arc(X(x), Y(y), R(r) + 1, 0, 7); bc.fill() }
  bc.fillStyle = col; bc.beginPath(); bc.arc(X(x), Y(y), R(r), 0, 7); bc.fill()
}
function ell (x, y, rx, ry, rot, col, out) {
  if (out) { bc.fillStyle = out; bc.beginPath(); bc.ellipse(X(x), Y(y), R(rx) + 1, R(ry) + 1, rot, 0, 7); bc.fill() }
  bc.fillStyle = col; bc.beginPath(); bc.ellipse(X(x), Y(y), R(rx), R(ry), rot, 0, 7); bc.fill()
}
function grow (x, y, k, draw) { bc.save(); bc.translate(X(x), Y(y)); bc.scale(k, k); bc.translate(-X(x), -Y(y)); draw(); bc.restore() }
function rect (x, y, w, h, col) { bc.fillStyle = col; bc.fillRect(Math.round(X(x)), Math.round(Y(y)), Math.round(R(w)), Math.round(R(h))) }
function poly (pts, col, out) {
  bc.beginPath(); pts.forEach(([x, y], i) => i ? bc.lineTo(X(x), Y(y)) : bc.moveTo(X(x), Y(y))); bc.closePath()
  if (out) { bc.strokeStyle = out; bc.lineWidth = 2; bc.stroke() }
  bc.fillStyle = col; bc.fill()
}
function line (pts, w, col) {
  bc.strokeStyle = col; bc.lineWidth = Math.max(1, R(w)); bc.lineCap = 'round'; bc.lineJoin = 'round'
  bc.beginPath(); pts.forEach(([x, y], i) => i ? bc.lineTo(X(x), Y(y)) : bc.moveTo(X(x), Y(y))); bc.stroke()
}
function roundRect (x, y, w, h, r, col, out, lw) {
  bc.beginPath(); bc.roundRect(X(x), Y(y), R(w), R(h), R(r))
  if (col) { bc.fillStyle = col; bc.fill() }
  if (out) { bc.strokeStyle = out; bc.lineWidth = lw || 2; bc.stroke() }
}
// the world rectangle the screen shows, in inches (with a margin)
function seen () { return { x0: (0 - pan.x) / ppi - 4, y0: (0 - pan.y) / ppi - 4, x1: (W - pan.x) / ppi + 4, y1: (Hh - pan.y) / ppi + 4 } }
const inTable = (x, y, m = 0) => x > -m && x < TABLE.w + m && y > -m && y < TABLE.h + m

// ---------------------------------------------------------------- the scenery pieces, placed once
const R0 = rng(1014)
const AREA = { x0: -90, y0: -70, x1: 162, y1: 118 }
const rand = (a, b) => a + (b - a) * R0()
const grassPatches = Array.from({ length: 900 }, () => ({ x: rand(AREA.x0, AREA.x1), y: rand(AREA.y0, AREA.y1), rx: rand(1, 4), ry: rand(0.6, 2.4), c: R0() < 0.5 ? '#557236' : '#64863f' }))
const flowers = Array.from({ length: 500 }, () => ({ x: rand(AREA.x0, AREA.x1), y: rand(AREA.y0, AREA.y1), c: ['#e8e070', '#f0f0e8', '#c870a0'][Math.floor(R0() * 3)] }))
const waves = Array.from({ length: 700 }, () => ({ x: rand(AREA.x0, AREA.x1), y: rand(AREA.y0, AREA.y1), l: rand(0.6, 1.8), s: rand(0.2, 0.6), p: R0() * 6 }))
const clouds = Array.from({ length: 44 }, () => { const n = 6 + Math.floor(R0() * 6); const w = rand(5, 13); return { x: rand(AREA.x0, AREA.x1), y: rand(AREA.y0, AREA.y1), v: rand(0.25, 0.7), puffs: Array.from({ length: n }, () => ({ dx: rand(-w, w), dy: rand(-w * 0.35, w * 0.35), r: rand(2, 4.5) })) } })
const front = clouds.slice(0, 10)
const birds = Array.from({ length: 6 }, (_, i) => ({ x: rand(-40, 110), y: rand(-20, 70), v: rand(1.2, 2), p: R0() * 6 }))
// fields bottom left: a patchwork with hedges between
const fields = []
for (let fx = -62; fx < -3; fx += 10) for (let fy = 30; fy < 100; fy += 8) {
  const k = Math.floor(R0() * 4)
  fields.push({ x: fx + rand(-0.4, 0.4), y: fy + rand(-0.4, 0.4), w: rand(8.5, 9.6), h: rand(6.5, 7.6), k })
}
const trees = Array.from({ length: 70 }, () => ({ x: rand(-70, 150), y: rand(-60, 110), r: rand(0.9, 1.6) }))
  .filter(t => !inTable(t.x, t.y, 4) && !(t.x < -2 && t.x > -30 && t.y < 12 && t.y > -30) && !(t.x > 70 && t.y > 46))
const hills = [{ x: 82, y: -10, rx: 14, ry: 8 }, { x: 102, y: -2, rx: 12, ry: 9 }, { x: 90, y: -28, rx: 14, ry: 9 }, { x: 118, y: -22, rx: 15, ry: 11 }]
const rocks = Array.from({ length: 40 }, () => { const h = hills[Math.floor(R0() * hills.length)]; const a = R0() * 6.3, d = R0() * 0.8; return { x: h.x + Math.cos(a) * h.rx * d, y: h.y + Math.sin(a) * h.ry * d, r: rand(0.25, 0.6) } })
// sheep: three flocks; each one wanders and grazes
const flocks = [{ x: -11, y: 26, r: 6 }, { x: 44, y: 52.5, r: 4 }, { x: 96, y: 22, r: 8 }, { x: 30, y: -5.5, r: 4 }]
const sheep = []
flocks.forEach((f, fi) => { for (let i = 0; i < 6; i++) sheep.push({ fi, x: f.x + rand(-f.r, f.r) * 0.7, y: f.y + rand(-f.r, f.r) * 0.6, h: R0() * 6.3, p: R0() * 9, black: R0() < 0.12 }) })
// sea creatures
const shoals = Array.from({ length: 7 }, (_, i) => ({ cx: [-12, -14, 20, 50, 20, 60, -8][i], cy: [20, 38, -5, -6, 52, 53, 8][i], r: rand(1.6, 3), v: rand(0.25, 0.45) * (R0() < 0.5 ? 1 : -1), n: 8 + Math.floor(R0() * 6), col: R0() < 0.5 ? '#e08a3a' : '#c8d4dc', fish: [] }))
shoals.forEach(s => { for (let i = 0; i < s.n; i++) s.fish.push({ a: R0() * 6.3, d: rand(0.2, 1), o: rand(-0.4, 0.4) }) })
const dolphins = [{ cx: 36, cy: -5, rx: 28, ry: 1.2, v: 0.04, p: 0 }, { cx: 37, cy: -4.5, rx: 28, ry: 1.2, v: 0.04, p: 0.06 }, { cx: 38, cy: 52.5, rx: 30, ry: 1, v: -0.035, p: 0.4 }, { cx: -10, cy: 28, rx: 2.5, ry: 11, v: 0.05, p: 0.7 }]

// ---------------------------------------------------------------- the backgrounds
// the sky's colours: day, dusk, night; Day to night goes round them — day, dusk, night, dawn, day again, two minutes
// round. The light falls on the table too.
const PAL = {
  day: { g: ['#4b86c8', '#74a8dc', '#9cc8ec'], shade: '#b9c9dc', body: '#f4f7fb', top: '#ffffff', cliff: '#6b4a2e', strata: '#86603c', side: '#583b24', bird: '#2a3a4a', stars: 0, light: [255, 240, 210, 0] },
  dusk: { g: ['#2a2350', '#b85a48', '#f0a050'], shade: '#9a5878', body: '#f2b888', top: '#ffe0a8', cliff: '#5a3a2a', strata: '#7a4a30', side: '#4a2e22', bird: '#2a1a2a', stars: 0.25, light: [255, 120, 60, 0.12] },
  night: { g: ['#070a1c', '#141a3a', '#232a4e'], shade: '#252a42', body: '#454b6a', top: '#666c8c', cliff: '#2a2018', strata: '#3a2a1e', side: '#20180f', bird: '#05060c', stars: 1, light: [10, 15, 45, 0.5] }
}
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const mixHex = (a, b, f) => { const A = hexRgb(a), B = hexRgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * f).toString(16).padStart(2, '0')).join('') }
function mixPal (a, b, f) {
  const o = {}
  for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => typeof v === 'string' ? mixHex(v, b[k][i], f) : v + (b[k][i] - v) * f) : typeof a[k] === 'string' ? mixHex(a[k], b[k], f) : a[k] + (b[k] - a[k]) * f
  return o
}
const CYCLE = 120
const KEYS = [[0, 'day'], [0.3, 'day'], [0.42, 'dusk'], [0.52, 'night'], [0.78, 'night'], [0.9, 'dusk'], [1, 'day']]
function cyclePal (t) {
  const u = (t / CYCLE) % 1
  for (let i = 1; i < KEYS.length; i++) if (u <= KEYS[i][0]) { const f = (u - KEYS[i - 1][0]) / (KEYS[i][0] - KEYS[i - 1][0]); return mixPal(PAL[KEYS[i - 1][1]], PAL[KEYS[i][1]], f) }
  return PAL.day
}
const stars = Array.from({ length: 220 }, () => ({ x: R0(), y: R0(), p: R0() * 6, b: R0() }))
function sky (t, P) {
  const g = bc.createLinearGradient(0, 0, 0, buf.height)
  g.addColorStop(0, P.g[0]); g.addColorStop(0.55, P.g[1]); g.addColorStop(1, P.g[2])
  bc.fillStyle = g; bc.fillRect(0, 0, buf.width, buf.height)
  if (P.stars > 0.02) {
    for (const s of stars) { bc.globalAlpha = P.stars * (0.4 + 0.6 * s.b) * (0.7 + 0.3 * Math.sin(t * 2 + s.p)); bc.fillStyle = '#ffffff'; bc.fillRect(s.x * buf.width, s.y * buf.height, 1, 1) }
    bc.globalAlpha = P.stars; circ(60, -7.5, 2.2, '#f4f0dc'); circ(59.2, -8, 0.5, '#d8d4c0'); circ(60.8, -6.8, 0.35, '#d8d4c0'); bc.globalAlpha = 1
  }
  // the table's shadow on the clouds below
  roundRect(3, 7, TABLE.w, TABLE.h, 2, 'rgba(20,30,60,.18)')
  for (const c of clouds) drawCloud(c, t, P, 1)
  // the table is a floating island: an earth cliff beneath its bottom edge
  const cliff = [[0, TABLE.h]]
  for (let x = 0; x <= TABLE.w; x += 3) cliff.push([x, TABLE.h + 2.2 + 1.6 * Math.abs(Math.sin(x * 0.7)) + (x % 9 === 0 ? 1.4 : 0)])
  cliff.push([TABLE.w, TABLE.h])
  poly(cliff, P.cliff, '#2c1c10')
  for (let x = 1; x < TABLE.w; x += 4) rect(x, TABLE.h + 0.6 + (x % 3) * 0.3, 2.2, 0.35, P.strata)
  rect(-0.2, TABLE.h - 0.1, TABLE.w + 0.4, 0.6, '#4f6a32')
  // the right side of the cliff, seen at an angle
  poly([[TABLE.w, 0], [TABLE.w + 1.2, 1.5], [TABLE.w + 1.2, TABLE.h + 1.8], [TABLE.w, TABLE.h]], P.side, '#2c1c10')
  for (const b of birds) {
    if (P.stars > 0.8) break   // (no birds at night)
    const x = ((b.x + b.v * t) - AREA.x0) % (AREA.x1 - AREA.x0) + AREA.x0
    const y = b.y + Math.sin(t * 0.3 + b.p) * 2
    const f = Math.sin(t * 6 + b.p) * 0.35
    line([[x - 0.8, y - 0.2 - f], [x, y], [x + 0.8, y - 0.2 - f]], 0.18, P.bird)
  }
}
function frontClouds (t, P) {
  bc.save()
  bc.beginPath(); bc.rect(0, 0, buf.width, buf.height); bc.rect(X(2.5), Y(2.5), R(TABLE.w - 5), R(TABLE.h - 5)); bc.clip('evenodd')
  bc.globalAlpha = 0.86
  for (const c of front) {
    const y = c === front[0] ? -1 : c === front[1] ? TABLE.h + 1 : c.y
    drawCloud({ ...c, y }, t * 1.3, P, 0.8)
  }
  bc.restore(); bc.globalAlpha = 1
}
function drawCloud (c, t, P, scale) {
  const span = AREA.x1 - AREA.x0
  const x = ((c.x + c.v * t) - AREA.x0) % span + AREA.x0
  for (const p of c.puffs) circ(x + p.dx * scale, c.y + p.dy * scale + 0.7, p.r * scale, P.shade)
  for (const p of c.puffs) circ(x + p.dx * scale, c.y + p.dy * scale, p.r * scale * 0.92, P.body)
  for (const p of c.puffs) circ(x + p.dx * scale - p.r * 0.3, c.y + p.dy * scale - p.r * 0.35, p.r * scale * 0.45, P.top)
}
// clouds that pass in front, over the table's edges only (never over the units)

function grass () {
  bc.fillStyle = '#5b7a3c'; bc.fillRect(0, 0, buf.width, buf.height)
  const s = seen()
  for (const p of grassPatches) if (p.x > s.x0 - 5 && p.x < s.x1 + 5 && p.y > s.y0 - 5 && p.y < s.y1 + 5) ell(p.x, p.y, p.rx, p.ry, 0, p.c)
  for (const f of flowers) if (f.x > s.x0 && f.x < s.x1 && f.y > s.y0 && f.y < s.y1) rect(f.x, f.y, 0.15, 0.15, f.c)
}
function road (pts) { line(pts, 2.2, '#6e5a3c'); line(pts, 1.7, '#8f7650'); line(pts, 0.5, '#a08860') }

function castle (cx, cy, t) {
  // the moat and its bank
  roundRect(cx - 11, cy - 11, 22, 22, 3, '#3d6f9a', '#24435e', 2)
  for (let i = 0; i < 10; i++) rect(cx - 10 + ((i * 7 + Math.floor(t * 0.6)) % 20), cy - 10.5 + (i % 5) * 0.2, 0.9, 0.12, '#6a9cc4')
  roundRect(cx - 8.6, cy - 8.6, 17.2, 17.2, 1.5, '#5b7a3c')
  // the curtain wall, the courtyard, the battlements
  rect(cx - 7.4, cy - 7.4, 14.8, 14.8, '#4a4740')
  rect(cx - 7, cy - 7, 14, 14, '#8d8a80')
  rect(cx - 5.8, cy - 5.8, 11.6, 11.6, '#9b8b6a')
  for (let i = 0; i < 14; i += 1.2) { rect(cx - 7 + i, cy - 7, 0.6, 0.45, '#6e6b62'); rect(cx - 7 + i, cy + 6.55, 0.6, 0.45, '#6e6b62'); rect(cx - 7, cy - 7 + i, 0.45, 0.6, '#6e6b62'); rect(cx + 6.55, cy - 7 + i, 0.45, 0.6, '#6e6b62') }
  // the gatehouse on the side facing the table (east), and the drawbridge over the moat
  rect(cx + 6.4, cy - 1.6, 4.9, 3.2, '#7a5634'); for (let i = 0; i < 5; i++) rect(cx + 6.6 + i, cy - 1.5, 0.12, 3, '#5a3e24')
  circ(cx + 7, cy - 2.4, 1.3, '#8d8a80', '#3c3934'); circ(cx + 7, cy + 2.4, 1.3, '#8d8a80', '#3c3934')
  // the keep: a hall with a slate roof and its great tower
  rect(cx - 4.4, cy - 3.6, 6.4, 5.2, '#2e3646'); rect(cx - 4.2, cy - 3.4, 6, 4.8, '#4a5a78'); rect(cx - 4.2, cy - 1.1, 6, 0.3, '#2e3646')
  for (let i = 0; i < 6; i++) rect(cx - 4.2 + i, cy - 3.4, 0.08, 4.8, '#3e4c66')
  circ(cx + 2.6, cy + 2.6, 2.2, '#8d8a80', '#3c3934'); circ(cx + 2.6, cy + 2.6, 1.7, '#a8402c', '#5a2016'); circ(cx + 2.2, cy + 2.2, 0.7, '#c86048')
  // corner towers with red cone roofs
  for (const [dx, dy] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) {
    circ(cx + dx, cy + dy, 2, '#8d8a80', '#3c3934'); circ(cx + dx, cy + dy, 1.55, '#a8402c', '#5a2016'); circ(cx + dx - 0.45, cy + dy - 0.45, 0.6, '#c86048')
  }
  // flags, waving
  for (const [dx, dy, c] of [[2.6, 2.6, '#2a5aa8'], [-7, -7, '#e8d050'], [7, 7, '#e8d050']]) {
    const w = Math.sin(t * 3 + dx) * 0.35
    rect(cx + dx, cy + dy - 0.1, 0.12, 0.12, '#2a1c10')
    poly([[cx + dx, cy + dy - 0.3], [cx + dx + 1.6, cy + dy - 0.3 + w], [cx + dx + 1.4, cy + dy + 0.35 + w], [cx + dx, cy + dy + 0.3]], c, '#2a1c10')
  }
}
function fieldsBL () {
  for (const f of fields) {
    const col = ['#c8a84a', '#7a5634', '#6b8f3a', '#9aa24c'][f.k]
    const rows = ['#b08f38', '#5e3f24', '#5a7c30', '#878e3e'][f.k]
    rect(f.x, f.y, f.w, f.h, col)
    for (let y = f.y + 0.5; y < f.y + f.h - 0.2; y += 0.8) rect(f.x + 0.2, y, f.w - 0.4, 0.18, rows)
    // hedges round each field
    line([[f.x - 0.4, f.y - 0.4], [f.x + f.w + 0.4, f.y - 0.4], [f.x + f.w + 0.4, f.y + f.h + 0.4]], 0.8, '#2f4a22')
    for (let x = f.x; x < f.x + f.w; x += 1.6) circ(x, f.y - 0.4, 0.45, '#3b5a2a')
  }
}
function hillsTR () {
  for (const h of hills) {
    ell(h.x, h.y, h.rx, h.ry, 0, '#62783f', '#3e4f28')
    ell(h.x - h.rx * 0.08, h.y - h.ry * 0.1, h.rx * 0.72, h.ry * 0.7, 0, '#6f8748')
    ell(h.x - h.rx * 0.16, h.y - h.ry * 0.2, h.rx * 0.45, h.ry * 0.42, 0, '#7f9852')
    ell(h.x - h.rx * 0.24, h.y - h.ry * 0.3, h.rx * 0.2, h.ry * 0.18, 0, '#93ab60')
  }
  for (const r of rocks) circ(r.x, r.y, r.r, '#9a958a', '#4a4740')
}
function well (x, y, t) {
  ell(x, y, 4.2, 3, 0, '#8a7350'); ell(x, y, 3.2, 2.2, 0, '#9a8460')
  circ(x, y, 1.5, '#8a8478', '#3c3934'); circ(x, y, 0.85, '#2d5a7a')
  rect(x - 0.2 + Math.sin(t) * 0.05, y - 0.2, 0.4, 0.4, '#7a9cba')   // the water catches the light
  rect(x - 2, y - 0.2, 4, 0.4, '#5a3e24')                             // the winding beam
  rect(x - 2, y - 0.5, 0.4, 1, '#3c2a18'); rect(x + 1.6, y - 0.5, 0.4, 1, '#3c2a18')
  circ(x + 2.4, y + 1.2, 0.5, '#7a5634', '#3c2a18'); circ(x + 2.4, y + 1.2, 0.3, '#2d5a7a')   // the bucket
  rect(x - 4.4, y + 1.6, 2.8, 0.9, '#7a5634'); rect(x - 4.2, y + 1.8, 2.4, 0.5, '#4e7a9a')     // a trough
}
function drawSheep (t, onLand) {
  for (const s of sheep) {
    const f = flocks[s.fi]
    if (onLand && !onLand(f.x, f.y)) continue
    // walk a little, graze a while
    const walk = moving && Math.sin(t * 0.25 + s.p) > 0.35
    if (walk) {
      s.h += Math.sin(t * 0.7 + s.p) * 0.01
      s.x += Math.cos(s.h) * 0.012; s.y += Math.sin(s.h) * 0.012
      const dx = s.x - f.x, dy = s.y - f.y
      if (Math.hypot(dx, dy) > f.r) s.h = Math.atan2(-dy, -dx) + Math.sin(s.p)
    }
    const hx = Math.cos(s.h), hy = Math.sin(s.h)
    const bob = walk ? 0 : Math.sin(t * 2 + s.p) * 0.06
    grow(s.x, s.y, 1.6, () => {
    ell(s.x, s.y, 0.6, 0.42, s.h, s.black ? '#3a3632' : '#eeeae0', '#4a4238')
    circ(s.x - hx * 0.2 - hy * 0.15, s.y - hy * 0.2 + hx * 0.15, 0.22, s.black ? '#4a4642' : '#ffffff')
    circ(s.x + hx * (0.62 + bob), s.y + hy * (0.62 + bob), 0.2, '#2a2420')
    })
  }
}

function sea (t, shore) {
  bc.fillStyle = '#255479'; bc.fillRect(0, 0, buf.width, buf.height)
  const s = seen()
  for (const w of waves) {
    if (w.x < s.x0 || w.x > s.x1 || w.y < s.y0 || w.y > s.y1) continue
    if (shore && !shore(w.x, w.y)) continue
    const a = 0.35 + 0.35 * Math.sin(t * 1.2 + w.p)
    bc.globalAlpha = a; rect(w.x + Math.sin(t * w.s + w.p) * 0.8, w.y, w.l, 0.16, '#6ea6cc'); bc.globalAlpha = 1
  }
}
function island (t) {
  roundRect(-6, -6, TABLE.w + 12, TABLE.h + 12, 6, '#2f6a94')
  roundRect(-3.6, -3.6, TABLE.w + 7.2, TABLE.h + 7.2, 4, '#3a7aa5')
  const surf = 2.4 + Math.sin(t * 0.8) * 0.35
  roundRect(-surf, -surf, TABLE.w + surf * 2, TABLE.h + surf * 2, 3, null, 'rgba(240,248,255,.85)', 2)
  roundRect(-2.2, -2.2, TABLE.w + 4.4, TABLE.h + 4.4, 2.6, '#c2ad74')
  roundRect(-1.6, -1.6, TABLE.w + 3.2, TABLE.h + 3.2, 2, '#d8c48c', '#b39c62', 1)
}
function fishes (t, ok) {
  for (const [i, s] of shoals.entries()) {
    if (ok && !ok(s.cx, s.cy, i)) continue
    const a0 = t * s.v
    grow(s.cx, s.cy, 1.5, () => {
    for (const f of s.fish) {
      const a = a0 + f.a * 0.25
      const x = s.cx + Math.cos(a + f.o) * s.r * f.d + Math.cos(a) * s.r
      const y = s.cy + Math.sin(a + f.o) * s.r * f.d * 0.6 + Math.sin(a) * s.r * 0.6
      const dir = a + (s.v > 0 ? Math.PI / 2 : -Math.PI / 2)
      ell(x, y, 0.32, 0.13, dir, s.col)
      circ(x - Math.cos(dir) * 0.32, y - Math.sin(dir) * 0.32, 0.12, s.col)
    }
    })
  }
}
function dolphinsDraw (t, ok) {
  for (const [i, d] of dolphins.entries()) {
    if (ok && !ok(d.cx, d.cy, i)) continue
    const a = (t * d.v + d.p) * Math.PI * 2
    const x = d.cx + Math.cos(a) * d.rx, y = d.cy + Math.sin(a) * d.ry
    const dir = Math.atan2(Math.cos(a) * d.ry, -Math.sin(a) * d.rx) * Math.sign(d.v)
    const ph = ((t * 0.35 + d.p * 3) % 1 + 1) % 1      // in the air for the first third of each leap
    const up = ph < 0.33
    const sc = up ? 1 + Math.sin(ph / 0.33 * Math.PI) * 0.35 : 1
    grow(x, y, 1.7, () => {
    if (up) ell(x + 0.6, y + 0.6, 1.3, 0.35, dir, 'rgba(10,30,50,.35)')
    bc.globalAlpha = up ? 1 : 0.35
    ell(x, y, 1.35 * sc, 0.34 * sc, dir, up ? '#7d8a96' : '#1a3c58', up ? '#2c3640' : null)
    poly([[x - Math.cos(dir) * 1.4 * sc - Math.sin(dir) * 0.5, y - Math.sin(dir) * 1.4 * sc + Math.cos(dir) * 0.5], [x - Math.cos(dir) * 1.1 * sc, y - Math.sin(dir) * 1.1 * sc], [x - Math.cos(dir) * 1.4 * sc + Math.sin(dir) * 0.5, y - Math.sin(dir) * 1.4 * sc - Math.cos(dir) * 0.5]], up ? '#6d7a86' : '#1a3c58')
    if (up) { circ(x, y, 0.16, '#5d6a76'); circ(x + Math.cos(dir) * 0.9, y + Math.sin(dir) * 0.9, 0.08, '#1a1a1a') }
    bc.globalAlpha = 1
    // splashes going in and out
    for (const at of [0.0, 0.33]) { const k = ph - at; if (k > 0 && k < 0.12) { bc.globalAlpha = 1 - k / 0.12; roundRect(x - k * 12, y - k * 6, k * 24, k * 12, k * 6, null, '#ffffff', 1); bc.globalAlpha = 1 } }
    })
  }
}
function whale (t, cx, cy) { const x = cx + Math.sin(t * 0.02) * 6; grow(x, cy, 1.3, () => whale1(t, x, cy)) }
function whale1 (t, x, y) {
  const up = Math.sin(t * 0.12) > -0.2
  bc.globalAlpha = up ? 1 : 0.4
  ell(x, y, 3.8, 1.3, Math.PI / 2, up ? '#3c4a5c' : '#163550', up ? '#1a222c' : null)
  poly([[x - 1.6, y + 4.2], [x, y + 3.4], [x + 1.6, y + 4.2], [x, y + 3.8]], up ? '#34404f' : '#163550')
  if (up) { for (let i = 0; i < 6; i++) circ(x - 0.6 + (i % 3) * 0.5, y - 1 + Math.floor(i / 3) * 1.2, 0.12, '#8a9098'); ell(x + 1.25, y - 0.6, 0.12, 1.5, Math.PI / 2, '#5a6a7c') }
  bc.globalAlpha = 1
  // the spout, every few seconds while surfaced
  const sp = (t % 6) / 6
  if (up && sp < 0.45) for (let i = 0; i < 9; i++) { const k = sp / 0.45; bc.globalAlpha = 1 - k; circ(x + Math.cos(i * 0.7) * k * 1.6, y - 2.4 - k * 1.2 + Math.sin(i * 0.7) * k * 1.1, 0.35 - k * 0.15, '#f4f8ff'); bc.globalAlpha = 1 }
}
function serpent (t, x0, x1, y0) { grow((x0 + x1) / 2, y0, 1.4, () => serpent1(t, x0, x1, y0)) }
function serpent1 (t, x0, x1, y0) {
  const span = x1 - x0
  const head = x0 + ((t * 0.9) % (span + 30)) - 10
  const path = x => y0 + Math.sin(x * 0.35) * 1.6
  // the coils: behind the head, rising out of the water and down again
  for (let k = 7; k >= 1; k--) {
    const x = head - k * 2.6, y = path(x)
    const e = Math.sin(k * 1.3 - t * 1.4)
    if (e > 0.1) {
      const h = 0.55 + e * 0.45
      bc.globalAlpha = 0.5; ell(x, y + 0.5, 1.6, 0.5, 0, '#123048'); bc.globalAlpha = 1
      ell(x, y, 1.5 * h, 0.75 * h, 0, '#3f8a4a', '#1e3f22'); ell(x - 0.2, y - 0.25, 0.9 * h, 0.3 * h, 0, '#6fb46a')
      for (let s = -1; s <= 1; s++) poly([[x + s * 0.5 - 0.2, y - 0.6 * h], [x + s * 0.5, y - 1.15 * h], [x + s * 0.5 + 0.2, y - 0.6 * h]], '#b03a2a')
      bc.globalAlpha = 0.8; line([[x - 1.8, y + 0.2], [x - 1.5, y]], 0.2, '#e8f4ff'); line([[x + 1.5, y], [x + 1.8, y + 0.2]], 0.2, '#e8f4ff'); bc.globalAlpha = 1
    } else { bc.globalAlpha = 0.35; ell(x, y, 1.4, 0.55, 0, '#123048'); bc.globalAlpha = 1 }
  }
  // the head, up out of the water, the jaw opening now and then
  const y = path(head)
  const jaw = Math.max(0, Math.sin(t * 0.8)) * 0.35
  ell(head + 0.8, y, 1.5, 0.75, 0, '#3f8a4a', '#1e3f22')
  poly([[head + 1.9, y - 0.3 - jaw], [head + 3.2, y - 0.1], [head + 1.9, y + 0.1]], '#3f8a4a', '#1e3f22')
  poly([[head + 1.9, y + 0.2], [head + 3.0, y + 0.3 + jaw], [head + 1.9, y + 0.5]], '#356f3c', '#1e3f22')
  poly([[head + 0.2, y - 0.6], [head - 0.6, y - 1.6], [head + 0.9, y - 0.7]], '#c8402a', '#5a1810')
  poly([[head + 0.2, y + 0.6], [head - 0.6, y + 1.6], [head + 0.9, y + 0.7]], '#c8402a', '#5a1810')
  circ(head + 1.5, y - 0.35, 0.16, '#f0d040'); circ(head + 1.55, y - 0.35, 0.07, '#1a1a1a')
}

// land above a shore line, the sea below it (not offered)
const shoreY = x => { const out = x < -5 ? -5 - x : x > TABLE.w + 5 ? x - TABLE.w - 5 : 0; const k = Math.min(1, out / 22); return TABLE.h + 2.5 - 26 * k * k * (3 - 2 * k) + Math.sin(x * 0.2) * 1.2 }
const isLand = (x, y) => y < shoreY(x) - 1
function landAndSea (t) {
  sea(t, (x, y) => y > shoreY(x) + 1)
  // the land, then its beach
  const s = seen()
  const top = []; for (let x = s.x0 - 10; x <= s.x1 + 10; x += 1) top.push([x, shoreY(x)])
  poly([[s.x0 - 10, s.y0 - 10], [s.x1 + 10, s.y0 - 10], ...top.slice().reverse()], '#5b7a3c')
  const sand = top.map(([x, y]) => [x, y + 1.4])
  poly([...top, ...sand.reverse()], '#d8c48c')
  line(top.map(([x, y]) => [x, y + 1.6 + Math.sin(t * 0.8 + x * 0.3) * 0.25]), 0.35, 'rgba(240,248,255,.85)')
  bc.save(); bc.beginPath(); poly([[s.x0 - 10, s.y0 - 10], [s.x1 + 10, s.y0 - 10], ...top.slice().reverse()], 'rgba(0,0,0,0)'); bc.clip()
  for (const p of grassPatches) if (p.x > s.x0 && p.x < s.x1 && p.y > s.y0 && p.y < s.y1 && isLand(p.x, p.y)) ell(p.x, p.y, p.rx, p.ry, 0, p.c)
  road([[3, -9], [36, -8.2], [74, -8.6]]); road([[-3.2, -1], [-3, 10], [-6, 18]])
  // fields beside the castle, on the left side
  for (const f of fields.slice(0, 6)) { const g = { ...f, y: f.y - 22, x: f.x - 8 }; const col = ['#c8a84a', '#7a5634', '#6b8f3a', '#9aa24c'][f.k]; rect(g.x, g.y, g.w, g.h, col); for (let y = g.y + 0.5; y < g.y + g.h - 0.2; y += 0.8) rect(g.x + 0.2, y, g.w - 0.4, 0.18, 'rgba(0,0,0,.15)'); line([[g.x - 0.4, g.y - 0.4], [g.x + g.w + 0.4, g.y - 0.4], [g.x + g.w + 0.4, g.y + g.h + 0.4]], 0.8, '#2f4a22') }
  hillsTR()
  castle(-9, -9, t)
  well(56, -6, t)
  for (const tr of trees) if (isLand(tr.x, tr.y) && !(tr.x < -2 && tr.y < 0)) { circ(tr.x, tr.y, tr.r, '#2c5a24', '#122a10'); circ(tr.x - tr.r * 0.3, tr.y - tr.r * 0.3, tr.r * 0.45, '#3e7a32') }
  drawSheep(t, (x, y) => isLand(x, y) || y < 0)
  bc.restore()
  fishes(t, (x, y, i) => i === 4 && y > shoreY(x) + 2)
  dolphinsDraw(t, (x, y, i) => i === 2)
  whale(t, -12, 44)
  serpent(t, -10, 82, 52.5)
  // cloud shadows over land and sea (not the table)
  bc.save(); bc.beginPath(); bc.rect(0, 0, buf.width, buf.height); bc.rect(X(0), Y(0), R(TABLE.w), R(TABLE.h)); bc.clip('evenodd')
  for (const c of clouds.slice(0, 14)) { const x = ((c.x + c.v * 1.5 * t) - AREA.x0) % (AREA.x1 - AREA.x0) + AREA.x0; for (const p of c.puffs) circ(x + p.dx, c.y + p.dy, p.r, 'rgba(10,20,30,.10)') }
  bc.restore()
}

// ---------------------------------------------------------------- the floating field: the battle map carried on a slab
// of earth with a calm pond and a frog at one corner, floating and casting its shadow on a valley far below (mountains,
// a town, a castle, fields, a lake); random weather round it, its light on everything, only a few clouds over the map
const SLAB = { x: -6, y: -6, get w () { return TABLE.w + 12 }, get h () { return TABLE.h + 12 } }     // the battle map carried on 6 inches all round
const POND = { x: -3.1, y: 39, rx: 2.6, ry: 2 }                     // at the table's bottom-left corner
const lilies = [{ x: -4.1, y: 38.4, r: 0.45 }, { x: -2.3, y: 39.9, r: 0.38 }, { x: -2, y: 38.4, r: 0.32 }, { x: -4.5, y: 40, r: 0.42, frog: true }]
const slabPatches = grassPatches.filter(p => p.x > SLAB.x && p.x < SLAB.x + SLAB.w && p.y > SLAB.y && p.y < SLAB.y + SLAB.h)
const slabBushes = Array.from({ length: 26 }, (_, i) => { const side = i % 4; const u = rand(0, 1); return side === 0 ? { x: SLAB.x + u * SLAB.w, y: rand(-5.4, -1.2) } : side === 1 ? { x: SLAB.x + u * SLAB.w, y: rand(49.5, 53.4) } : side === 2 ? { x: rand(-5.4, -1.2), y: SLAB.y + u * SLAB.h } : { x: rand(73.2, 77.4), y: SLAB.y + u * SLAB.h } })
  .filter(b => Math.hypot((b.x - POND.x) / 4, (b.y - POND.y) / 3.4) > 1)
const overClouds = clouds.slice(10, 15)
// the valley far below
const MOUNTAINS = [[90, -22, 9], [104, -30, 11], [118, -18, 10], [128, -36, 12], [100, -12, 7], [40, -26, 9], [58, -32, 10], [20, -30, 8], [-40, -22, 10], [-54, -8, 9], [138, 6, 11], [-62, 14, 10]]
const TOWN = (() => { const Rt = rng(31); const h = []; for (let i = 0; i < 26; i++) { const gx = i % 6, gy = Math.floor(i / 6); if (Rt() < 0.2) continue; h.push({ x: -36 + gx * 1.9 + Rt() * 0.4, y: -3 + gy * 1.6 + Rt() * 0.3, w: 1.2 + Rt() * 0.5, h: 0.8 + Rt() * 0.3, c: ['#a8402c', '#8a5a34', '#6a5a4a', '#b05a3a'][Math.floor(Rt() * 4)], smoke: Rt() < 0.35 }) } return h })()
const LAKE = { x: 98, y: 70, rx: 15, ry: 8 }
// a forest along the bottom of the valley
const FOREST = (() => { const Rf = rng(66); const out = []; for (let i = 0; i < 520; i++) { const x = -60 + Rf() * 140, y = 66 + Rf() * 44; if (Math.hypot((x - LAKE.x) / (LAKE.rx + 3), (y - LAKE.y) / (LAKE.ry + 3)) < 1) continue; if (Rf() < (y - 66) / 44 * 0.15) continue; out.push({ x, y, r: 0.9 + Rf() * 0.9, c: ['#2c5a24', '#244e1e', '#346a2a', '#3a5a20'][Math.floor(Rf() * 4)], pine: Rf() < 0.35 }) } return out.sort((a, b) => a.y - b.y) })()
const RIVER = [[116, -14], [112, 4], [118, 20], [110, 36], [104, 52], [100, 64]]
const VROAD = [[-12, 18], [-9, 30], [-8, 44], [6, 62], [40, 64], [70, 63], [86, 66]]
function along (pts, u) {   // a point a fraction u of the way along a polyline
  const L = []; let tot = 0
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(d); tot += d }
  let k = ((u % 1) + 1) % 1 * tot
  for (let i = 0; i < L.length; i++) { if (k <= L[i]) { const f = k / L[i]; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f] } k -= L[i] }
  return pts[pts.length - 1]
}
function mountain (x, y, r) {
  ell(x + r * 0.15, y + r * 0.2, r, r * 0.8, 0, 'rgba(30,40,30,.25)')
  const pk = [x - r * 0.1, y - r * 0.15]
  const rim = Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 2 * Math.PI; const k = 0.75 + 0.25 * Math.sin(i * 2.7 + x); return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * 0.8 * k] })
  rim.forEach((p, i) => { const q = rim[(i + 1) % rim.length]; const lit = Math.cos(i / 9 * 2 * Math.PI + 2.4) > 0; poly([pk, p, q], lit ? '#8a8a78' : '#5e5e52') })
  const cap = rim.map(([px, py]) => [pk[0] + (px - pk[0]) * 0.32, pk[1] + (py - pk[1]) * 0.32])
  poly(cap, '#f0f4f8'); poly([pk, cap[0], cap[1], cap[2]], '#d4dce4')
}
function valley (t) {
  bc.fillStyle = '#6d8656'; bc.fillRect(0, 0, buf.width, buf.height)
  const sn = seen()
  for (const p of grassPatches) if (p.x > sn.x0 && p.x < sn.x1 && p.y > sn.y0 && p.y < sn.y1) ell(p.x, p.y, p.rx * 0.5, p.ry * 0.5, 0, p.c === '#557236' ? '#647d4e' : '#7a925e')
  // the river down from the mountains, the lake it fills, a boat on it
  line(RIVER, 1.3, '#4a7a9a'); line(RIVER, 0.7, '#5d90b0')
  for (let i = 0; i < 6; i++) { const [x, y] = along(RIVER, i / 6 + t * 0.01); rect(x, y, 0.4, 0.15, '#cfe4f0') }
  ell(LAKE.x, LAKE.y, LAKE.rx + 0.6, LAKE.ry + 0.6, 0, '#7a7050'); ell(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, '#3f7090'); ell(LAKE.x - 2, LAKE.y - 1.5, LAKE.rx * 0.6, LAKE.ry * 0.5, 0, '#4a7c9c')
  for (let i = 0; i < 10; i++) { const a = i * 0.63 + t * 0.05; const tw = 0.5 + 0.5 * Math.sin(t * 2 + i * 1.7); bc.globalAlpha = tw; rect(LAKE.x + Math.cos(a) * LAKE.rx * 0.6, LAKE.y + Math.sin(a) * LAKE.ry * 0.5, 0.5, 0.12, '#e8f4ff'); bc.globalAlpha = 1 }
  { const a = t * 0.04; const bx = LAKE.x + Math.cos(a) * LAKE.rx * 0.55, by = LAKE.y + Math.sin(a) * LAKE.ry * 0.5; ell(bx, by, 0.7, 0.28, a + Math.PI / 2, '#6a4a2a', '#2a1a0e'); poly([[bx, by - 0.9], [bx + 0.5, by - 0.1], [bx, by]], '#f0ead8'); bc.globalAlpha = 0.5; line([[bx - Math.cos(a + Math.PI / 2) * 0.8, by - Math.sin(a + Math.PI / 2) * 0.8], [bx - Math.cos(a + Math.PI / 2) * 2, by - Math.sin(a + Math.PI / 2) * 2]], 0.12, '#cfe4f0'); bc.globalAlpha = 1 }
  // the fields with a windmill, the road with carts on it, the castle and its town
  grow(-16, 30, 0.42, () => fieldsBL())
  road(VROAD.map(([x, y]) => [x, y]).slice(0)); 
  for (let i = 0; i < 3; i++) { const [x, y] = along(VROAD, i / 3 + t * 0.006); rect(x - 0.35, y - 0.2, 0.7, 0.4, '#6a4a2a'); rect(x - 0.3, y - 0.15, 0.6, 0.3, '#c8b070'); rect(x + 0.4, y - 0.12, 0.3, 0.24, '#5a4030') }
  { const wx = -22, wy = 47; circ(wx, wy, 0.7, '#d8d0b8', '#4a4234'); circ(wx, wy, 0.3, '#8a5a34'); for (let k = 0; k < 4; k++) { const a = t * 0.8 + k * Math.PI / 2; line([[wx, wy], [wx + Math.cos(a) * 1.8, wy + Math.sin(a) * 1.8]], 0.3, '#e8e0c8'); line([[wx, wy], [wx + Math.cos(a) * 1.8, wy + Math.sin(a) * 1.8]], 0.1, '#5a4030') } }
  grow(-16, 14, 0.42, () => castle(-16, 14, t))
  road([[-13, 12], [-22, 6], [-30, 4]])
  for (const hs of TOWN) { rect(hs.x - 0.05, hs.y - 0.05, hs.w + 0.1, hs.h + 0.1, '#2a1a10'); rect(hs.x, hs.y, hs.w, hs.h, hs.c); rect(hs.x, hs.y + hs.h / 2 - 0.05, hs.w, 0.1, 'rgba(0,0,0,.35)') }
  { const cx = -29, cy = 7.6; rect(cx - 1, cy - 0.6, 2.4, 1.2, '#8a8478'); rect(cx - 1, cy - 0.05, 2.4, 0.1, '#5a5448'); circ(cx + 1.6, cy, 0.6, '#9a958a', '#3c3934'); circ(cx + 1.6, cy, 0.25, '#4a5a78') }   // the church and its spire
  rect(-31.5, 1.2, 2.6, 2, '#9a8b6a')   // the market square
  for (const hs of TOWN) if (hs.smoke) for (let k = 0; k < 4; k++) { const f = ((t * 0.25 + k / 4 + hs.x) % 1 + 1) % 1; bc.globalAlpha = 0.45 * (1 - f); circ(hs.x + hs.w * 0.7 + f * 1.6, hs.y - f * 1.4, 0.18 + f * 0.4, '#d8d8d8'); bc.globalAlpha = 1 }
  for (const tr of trees) grow(tr.x, tr.y, 0.45, () => circ(tr.x, tr.y, tr.r, '#3a6030', '#284420'))
  // the forest: dense crowns, a few pines, swaying a little in the wind
  for (const f of FOREST) {
    if (f.x < sn.x0 - 2 || f.x > sn.x1 + 2 || f.y < sn.y0 - 2 || f.y > sn.y1 + 2) continue
    const sw = Math.sin(t * 0.8 + f.x * 0.3) * 0.08
    if (f.pine) { poly([[f.x + sw, f.y - f.r * 1.2], [f.x + f.r * 0.8, f.y + f.r * 0.6], [f.x - f.r * 0.8, f.y + f.r * 0.6]], '#1e4a24', '#0e2410'); poly([[f.x + sw, f.y - f.r * 1.2], [f.x + f.r * 0.1, f.y + f.r * 0.4], [f.x - f.r * 0.6, f.y + f.r * 0.5]], '#2a5e2e') }
    else { circ(f.x + sw, f.y, f.r, f.c, '#122a10'); circ(f.x - f.r * 0.3 + sw, f.y - f.r * 0.3, f.r * 0.45, '#4a8034') }
  }
  for (const [x, y, r] of MOUNTAINS) mountain(x, y, r)
  // sheep in the far fields, a flock of birds wheeling over the valley
  for (let i = 0; i < 14; i++) { const x = -30 + (i * 7.3) % 18 + Math.sin(t * 0.1 + i) * 0.3, y = 36 + (i * 5.1) % 20; rect(x, y, 0.3, 0.2, '#f0ece0') }
  for (let i = 0; i < 9; i++) { const a = t * 0.12 + i * 0.25; const x = 92 + Math.cos(a) * 12 + (i % 3), y = 30 + Math.sin(a) * 7 + Math.floor(i / 3); const f = Math.sin(t * 7 + i) * 0.25; line([[x - 0.5, y - f], [x, y], [x + 0.5, y - f]], 0.12, '#2a3a2a') }
  bc.fillStyle = 'rgba(205,218,232,.34)'; bc.fillRect(0, 0, buf.width, buf.height)    // the air between
}
function floatingField (t) {
  valley(t)
  // the ponds where the waterfalls land: they fill while it rains and slowly dry after
  const y1f = SLAB.y + SLAB.h
  for (const fx of FALLS) { const r = 0.4 + wet * 2.4; if (wet > 0.02) { ell(fx + 0.15, y1f + 7.4, r + 0.3, r * 0.55 + 0.2, 0, '#7a6a48'); ell(fx + 0.15, y1f + 7.4, r, r * 0.55, 0, '#4a7a94'); const rp = (t * 1.5 + fx) % 1; if (rainAmount(t) > 0.03) { bc.globalAlpha = 1 - rp; bc.strokeStyle = '#e0f0f8'; bc.lineWidth = 1; bc.beginPath(); bc.ellipse(X(fx + 0.15), Y(y1f + 7.2), R(0.3 + rp * r * 0.6), R(0.15 + rp * r * 0.3), 0, 0, 7); bc.stroke(); bc.globalAlpha = 1 } } }
  // the slab's shadow on the valley, soft-edged
  for (let k = 0; k < 4; k++) roundRect(SLAB.x + 6 - k * 0.6, SLAB.y + 9 - k * 0.6, SLAB.w + k * 1.2, SLAB.h + k * 1.2, 4 + k, 'rgba(20,30,25,.12)')
  // the slab: its earth sides (the front and the right face), hanging rocks and roots under them
  const D = 3.2, x0 = SLAB.x, y0 = SLAB.y, x1 = SLAB.x + SLAB.w, y1 = SLAB.y + SLAB.h
  const under = [[x0, y1]]
  for (let x = x0; x <= x1 + D * 0.4; x += 2.5) under.push([x + D * 0.4, y1 + D + 0.9 * Math.abs(Math.sin(x * 0.9)) + (Math.round(x) % 7 === 0 ? 1.8 : 0)])
  under.push([x1 + D * 0.4, y1 + D]); under.push([x1 + D * 0.4, y0 + D]); under.push([x1, y0])
  poly([[x0, y1], ...under.slice(1), [x1, y0], [x1, y1]], '#5e4128', '#2a1a0e')
  poly([[x1, y0], [x1 + D * 0.4, y0 + D], [x1 + D * 0.4, y1 + D], [x1, y1]], '#4a3220', '#2a1a0e')
  for (let x = x0 + 1; x < x1; x += 3.5) rect(x + 0.5, y1 + 0.8 + (Math.round(x) % 3) * 0.5, 2, 0.3, '#7a5634')
  for (let x = x0 + 2; x < x1; x += 6) line([[x, y1 + 0.3], [x + 0.3, y1 + 2 + (Math.round(x) % 4) * 0.4]], 0.15, '#3a2a18')
  for (let y = y0 + 3; y < y1; y += 5) rect(x1 + 0.4, y, 0.6, 1.4, '#3c2818')
  // waterfalls off the front edge while it rains (the pond overflowing, the field running off)
  const rain = rainAmount(t)
  if (rain > 0.03) for (const fx of FALLS) for (let k = 0; k < 6; k++) { const f = ((t * 0.9 + k / 6 + fx) % 1); bc.globalAlpha = rain * (0.85 - f * 0.55); rect(fx + Math.sin(k + fx) * 0.12, y1 + 0.5 + f * 6.5, 0.3 + rain * 0.25, 0.9, '#cfe4f0'); bc.globalAlpha = 1 }
  // the top: the battle map's own field going on
  roundRect(x0, y0, SLAB.w, SLAB.h, 1.2, '#3b4a35', '#22301e', 2)
  bc.save(); bc.beginPath(); bc.roundRect(X(x0), Y(y0), R(SLAB.w), R(SLAB.h), R(1.2)); bc.clip()
  for (const p of slabPatches) ell(p.x, p.y, p.rx * 0.8, p.ry * 0.8, 0, p.c === '#557236' ? '#37452f' : '#41503a')
  for (let gx = -6; gx < TABLE.w + 8; gx += 6) { bc.globalAlpha = gx < 0 || gx > TABLE.w ? 0.08 : 0.12; line([[gx, y0], [gx, y1]], 0.08, '#000'); bc.globalAlpha = 1 }
  for (let gy = -6; gy < TABLE.h + 8; gy += 6) { bc.globalAlpha = gy < 0 || gy > TABLE.h ? 0.08 : 0.12; line([[x0, gy], [x1, gy]], 0.08, '#000'); bc.globalAlpha = 1 }
  line([[x0 + 0.3, y1 - 0.3], [x0 + 0.3, y0 + 0.3], [x1 - 0.3, y0 + 0.3]], 0.3, '#56693f')
  for (const b of slabBushes) { circ(b.x, b.y, 0.7, '#2c4a24', '#14240e'); circ(b.x - 0.2, b.y - 0.2, 0.3, '#3e6a32') }
  pond(POND, lilies, t)
  bc.restore()
}
// a calm pond: still water, reeds, lily pads (one flowering), a frog on the corner pad
function pond (P, pads, t) {
  ell(P.x, P.y, P.rx + 0.4, P.ry + 0.4, 0, '#4a3e28')
  ell(P.x, P.y, P.rx, P.ry, 0, '#2f5a6c')
  ell(P.x + 0.3, P.y + 0.25, P.rx * 0.7, P.ry * 0.6, 0, '#356476')
  for (let a = 0; a < 6.3; a += 0.5) { const rx = P.x + Math.cos(a) * (P.rx + 0.2), ry = P.y + Math.sin(a) * (P.ry + 0.2); line([[rx, ry], [rx + 0.1, ry - 0.6 - (a * 3 % 1) * 0.4]], 0.12, '#2c4a22') }
  const rp = (t % 5) / 5
  bc.globalAlpha = (1 - rp) * 0.5; bc.strokeStyle = '#9cc4d4'; bc.lineWidth = 1; bc.beginPath(); bc.ellipse(X(P.x + 0.6), Y(P.y - 0.5), R(0.2 + rp * 1.2), R(0.12 + rp * 0.8), 0, 0, 7); bc.stroke(); bc.globalAlpha = 1
  pads.forEach((l, i) => lily(l, i === 1, t))
}
function lily (l, flower, t) {
  circ(l.x, l.y, l.r, '#4f8a3a', '#2c5022')
  poly([[l.x, l.y], [l.x + l.r * 1.1, l.y - l.r * 0.35], [l.x + l.r * 1.1, l.y + l.r * 0.35]], '#2f5a6c')
  if (flower) { circ(l.x - 0.1, l.y - 0.05, 0.2, '#f0a0c0'); circ(l.x - 0.1, l.y - 0.05, 0.08, '#f8e070') }
  if (l.frog) {
    const puff = Math.max(0, Math.sin(t * 1.3)) > 0.92 ? 0.16 : 0
    ell(l.x, l.y + 0.05, 0.42, 0.34, 0, '#5a9a3a', '#24401a')
    circ(l.x - 0.28, l.y - 0.3, 0.14, '#7ab84a', '#24401a'); circ(l.x + 0.28, l.y - 0.3, 0.14, '#7ab84a', '#24401a')
    circ(l.x - 0.28, l.y - 0.32, 0.06, '#101010'); circ(l.x + 0.28, l.y - 0.32, 0.06, '#101010')
    if (puff) circ(l.x, l.y - 0.12, 0.14 + puff, '#e8e0a0')
    ell(l.x - 0.42, l.y + 0.28, 0.16, 0.1, 0.6, '#4a8a30'); ell(l.x + 0.42, l.y + 0.28, 0.16, 0.1, -0.6, '#4a8a30')
  }
}
// the clouds that drift over everything, the table too: soft enough to see the units through, and round again
function cloudsOver (t, dark) {
  const span = 170, x0 = -50
  overClouds.forEach((c, i) => {
    const x = x0 + ((c.x * 0.3 + i * 34 + t * 0.9) % span + span) % span
    const y = [-4, 16, 34, 52, 8][i]
    bc.globalAlpha = 0.14; for (const p of c.puffs) circ(x + p.dx * 0.8 + 4, y + p.dy * 0.8 + 6, p.r * 0.8, '#102018')
    bc.globalAlpha = 0.3; for (const p of c.puffs) circ(x + p.dx * 0.8, y + p.dy * 0.8, p.r * 0.8, dark ? '#9aa2ac' : '#f4f7fb')
    bc.globalAlpha = 0.25; for (const p of c.puffs) circ(x + p.dx * 0.8 - p.r * 0.25, y + p.dy * 0.8 - p.r * 0.3, p.r * 0.36, dark ? '#b8c0c8' : '#ffffff')
    bc.globalAlpha = 1
  })
}

// ---------------------------------------------------------------- the floating field's weather: random, a new spell
// every half minute. Rain, snow and fog fall on everything round the table but never on it (only a few clouds cross the
// map); the light — darker in a storm, a lightning flash, grey in fog — falls on everything, the table too. Purely a look.
const FALLS = [-2.6, 18, 44, 63]
let wet = 0                 // how full the ponds under the waterfalls are, 0 to 1
function rainAmount (t) { const w = weatherNow(t); const r = k => k === 'rain' ? 1 : k === 'storm' ? 1.4 : 0; return Math.min(1.4, r(w.kind) * w.fade + r(w.prev) * (1 - w.fade)) }
const SPELL = 32
const KINDS = ['clear', 'rain', 'storm', 'fog', 'snow', 'clear', 'rain', 'clear']
let weatherSkip = 0
const kindAt = i => KINDS[Math.floor(rng(500 + i)() * KINDS.length)]
let chosenWeather = 'auto' // (the Options screen's Weather: one kind for good, or left to change by itself)
function weatherNow (t) {
  if (chosenWeather !== 'auto' && chosenWeather !== 'changing') return { kind: chosenWeather, prev: chosenWeather, fade: 1 }
  const tt = t + weatherSkip * SPELL, i = Math.floor(tt / SPELL), f = tt / SPELL - i
  const fade = Math.min(1, f * SPELL / 4)                // four seconds to change over
  return { kind: kindAt(i), prev: kindAt(i - 1), fade }
}
const drops = Array.from({ length: 700 }, () => ({ x: R0(), y: R0(), s: 0.6 + R0() * 0.8, z: R0() }))
const fogPuffs = Array.from({ length: 40 }, () => ({ x: rand(-60, 140), y: rand(-50, 100), r: rand(5, 11) }))
function weatherFall (t, kind, a) {
  if (a <= 0 || kind === 'clear') return
  bc.save(); bc.beginPath(); bc.rect(0, 0, buf.width, buf.height); bc.rect(X(0), Y(0), R(TABLE.w), R(TABLE.h)); bc.clip('evenodd')
  const Wb = buf.width, Hb = buf.height
  if (kind === 'rain' || kind === 'storm') {
    const n = kind === 'storm' ? 700 : 420
    bc.strokeStyle = 'rgba(200,215,235,.55)'; bc.lineWidth = 1; bc.globalAlpha = a; bc.beginPath()
    for (let i = 0; i < n; i++) { const d = drops[i]; const x = ((d.x + t * 0.05 * d.s) % 1) * Wb, y = ((d.y + t * 0.9 * d.s) % 1) * Hb; bc.moveTo(x, y); bc.lineTo(x - 1.5, y + 4 + d.z * 3) }
    bc.stroke()
    // splashes on the ground
    for (let i = 0; i < n / 6; i++) { const d = drops[i]; const ph = (t * 2 * d.s + d.z) % 1; if (ph < 0.2) { bc.globalAlpha = a * (1 - ph * 5); bc.fillStyle = '#d8e4f0'; bc.fillRect(d.y * Wb, d.x * Hb, 2, 1) } }
  } else if (kind === 'snow') {
    bc.fillStyle = '#ffffff'
    for (let i = 0; i < 360; i++) { const d = drops[i]; bc.globalAlpha = a * (0.4 + 0.5 * d.z); const x = ((d.x + Math.sin(t * 0.6 + i) * 0.006 + t * 0.008) % 1) * Wb, y = ((d.y + t * 0.07 * d.s) % 1) * Hb; bc.fillRect(x, y, 1 + (d.z > 0.6), 1 + (d.z > 0.6)) }
  } else if (kind === 'fog') {
    for (const p of fogPuffs) { bc.globalAlpha = a * 0.22; circ(((p.x + t * 0.4 + 60) % 200) - 60, p.y, p.r, '#e4e8ec') }
  }
  bc.restore(); bc.globalAlpha = 1
}
// the light over the whole scene, the table too
const LIGHT = { clear: [255, 240, 210, 0.04], rain: [40, 55, 80, 0.2], storm: [18, 22, 40, 0.38], fog: [200, 205, 212, 0.16], snow: [215, 228, 245, 0.12] }

// ---------------------------------------------------------------- a football stadium (not offered): the table is the pitch
const crowdR = []
{ const Rc = rng(78)
  const home = ['#3a6ad8', '#3a6ad8', '#f0f0f0', '#2a4aa8', '#c8d8f8'], away = ['#d8402a', '#d8402a', '#f0f0f0', '#a82a1a', '#f8c8b8'], mixd = ['#3a6ad8', '#d8402a', '#f0f0f0', '#e8c040', '#2a2a2a']
  for (let d = 9; d < 22; d += 0.95) {
    const x0 = -d, y0 = -d, x1 = TABLE.w + d, y1 = TABLE.h + d, P = 2 * (x1 - x0 + y1 - y0)
    for (let u = 0; u < P; u += 0.62) {
      if (Rc() < 0.1) continue
      let x, y, side
      if (u < x1 - x0) { x = x0 + u; y = y0; side = 1 } else if (u < (x1 - x0) + (y1 - y0)) { x = x1; y = y0 + u - (x1 - x0); side = 2 } else if (u < 2 * (x1 - x0) + (y1 - y0)) { x = x1 - (u - (x1 - x0) - (y1 - y0)); y = y1; side = 0 } else { x = x0; y = y1 - (u - 2 * (x1 - x0) - (y1 - y0)); side = 2 }
      const pal = side === 0 ? home : side === 1 ? away : mixd
      crowdR.push({ x: x + (Rc() - 0.5) * 0.2, y: y + (Rc() - 0.5) * 0.2, u: u / P, c: pal[Math.floor(Rc() * pal.length)] })
    }
  } }
function stadium (t) {
  bc.fillStyle = '#4a4a4e'; bc.fillRect(0, 0, buf.width, buf.height)     // the car park and streets outside
  const sn = seen()
  for (let i = 0; i < 60; i++) { const x = -60 + (i * 13.7) % 200, y = -50 + (i * 29.3) % 160; if (!inTable(x, y, 30)) rect(x, y, 1.6, 0.8, ['#c84a3a', '#3a5ac8', '#e8e0d0', '#2a2a2a', '#c8a83a'][i % 5]) }
  const S = 24     // the stands reach this far beyond the table
  rect(-S - 1.2, -S - 1.2, TABLE.w + 2 * S + 2.4, TABLE.h + 2 * S + 2.4, 'rgba(0,0,0,.35)')
  rect(-S, -S, TABLE.w + 2 * S, TABLE.h + 2 * S, '#2e2e34')                // the roof's outer edge
  rect(-22, -22, TABLE.w + 44, TABLE.h + 44, '#6a6a72')                    // the concourse at the back of the stands
  for (let d = 21.5; d > 8.5; d -= 0.95) rect(-d, -d, TABLE.w + 2 * d, TABLE.h + 2 * d, Math.round(d / 0.95) % 2 ? '#8a8a92' : '#7a7a82')
  // the crowd; a wave goes round the ground, and those it reaches stand with their arms up
  const wave = (t * 0.06) % 1
  for (const p of crowdR) {
    let k = Math.abs(p.u - wave); k = Math.min(k, 1 - k)
    const up = k < 0.025
    circ(p.x, p.y, 0.22, p.c)
    circ(p.x, p.y - 0.02, 0.12, up ? '#f4d8b0' : '#c89a70')
    if (up) rect(p.x + 0.12, p.y - 0.5, 0.08, 0.35, '#c89a70')
  }
  // the stairways through the stands, and the tunnel the teams come out of
  for (let x = -6; x < TABLE.w + 8; x += 12) { rect(x, -21.5, 0.5, 13, '#5a5a62'); rect(x, TABLE.h + 8.5, 0.5, 13, '#5a5a62') }
  for (let y = 0; y < TABLE.h; y += 12) { rect(-21.5, y, 13, 0.5, '#5a5a62'); rect(TABLE.w + 8.5, y, 13, 0.5, '#5a5a62') }
  rect(TABLE.w / 2 - 2, TABLE.h + 8.5, 4, 3, '#1a1a1e')
  // the advertising boards round the pitch, their colours rolling round
  for (let i = 0; i < 40; i++) {
    const c = ['#e8c040', '#c83a2a', '#3a5ac8', '#f0f0f0', '#2a8a4a'][(i + Math.floor(t * 0.5)) % 5]
    const u = i / 40, L = 2 * (TABLE.w + 16 + TABLE.h + 16), s = u * L
    if (s < TABLE.w + 16) rect(-8 + s, -8, (TABLE.w + 16) / 10 - 0.2, 0.6, c)
    else if (s < TABLE.w + 16 + TABLE.h + 16) rect(TABLE.w + 7.4, -8 + s - (TABLE.w + 16), 0.6, (TABLE.h + 16) / 10 - 0.2, c)
    else if (s < 2 * (TABLE.w + 16) + TABLE.h + 16) rect(TABLE.w + 8 - (s - (TABLE.w + 16) - (TABLE.h + 16)) - (TABLE.w + 16) / 10 + 0.2, TABLE.h + 7.4, (TABLE.w + 16) / 10 - 0.2, 0.6, c)
    else rect(-8, TABLE.h + 8 - (s - 2 * (TABLE.w + 16) - (TABLE.h + 16)) - (TABLE.h + 16) / 10 + 0.2, 0.6, (TABLE.h + 16) / 10 - 0.2, c)
  }
  // the grass round the pitch, mown in stripes
  rect(-7.4, -7.4, TABLE.w + 14.8, TABLE.h + 14.8, '#4a7a3a')
  for (let x = -7.4; x < TABLE.w + 7.4; x += 4) rect(x, -7.4, 2, TABLE.h + 14.8, '#548a42')
  // the touchlines and goal lines just outside the table, the boxes and goals at the two ends, the corner flags
  const wl = (x, y, w, h) => rect(x, y, w, h, '#f0f0f0')
  wl(-0.8, -0.8, TABLE.w + 1.6, 0.25); wl(-0.8, TABLE.h + 0.55, TABLE.w + 1.6, 0.25); wl(-0.8, -0.8, 0.25, TABLE.h + 1.6); wl(TABLE.w + 0.55, -0.8, 0.25, TABLE.h + 1.6)
  for (const [gx, dir] of [[-0.8, -1], [TABLE.w + 0.8, 1]]) {
    const cy = TABLE.h / 2
    wl(gx + dir * 4 - (dir > 0 ? 0.25 : 0), cy - 7, 0.25, 14)                     // the box's front edge
    wl(Math.min(gx, gx + dir * 4), cy - 7, 4, 0.25); wl(Math.min(gx, gx + dir * 4), cy + 6.75, 4, 0.25)
    rect(Math.min(gx, gx + dir * 2.4), cy - 3.6, 2.4, 7.2, 'rgba(240,240,240,.25)')   // the net
    for (let k = 0; k < 7; k++) rect(Math.min(gx, gx + dir * 2.4), cy - 3.6 + k * 1.2, 2.4, 0.06, '#e0e0e0')
    rect(gx - 0.15, cy - 3.7, 0.3, 0.3, '#ffffff'); rect(gx - 0.15, cy + 3.4, 0.3, 0.3, '#ffffff')    // the posts
    wl(Math.min(gx, gx + dir * 2.4), cy - 3.7, 2.4, 0.15); wl(Math.min(gx, gx + dir * 2.4), cy + 3.55, 2.4, 0.15)
  }
  for (const [cx, cy] of [[-0.7, -0.7], [TABLE.w + 0.7, -0.7], [-0.7, TABLE.h + 0.7], [TABLE.w + 0.7, TABLE.h + 0.7]]) {
    const w = Math.sin(t * 3 + cx) * 0.2
    rect(cx - 0.05, cy - 1, 0.1, 1, '#e0e0e0'); poly([[cx, cy - 1], [cx + 0.7, cy - 0.85 + w], [cx, cy - 0.6]], '#e8c040')
  }
  // the dugouts, the floodlight pylons at the corners, the scoreboard
  for (const dx of [-14, 10]) { rect(TABLE.w / 2 + dx, TABLE.h + 3, 4, 1.6, '#2a2a34'); rect(TABLE.w / 2 + dx + 0.2, TABLE.h + 3.2, 3.6, 1.2, 'rgba(160,190,220,.6)') }
  for (const [cx, cy] of [[-S - 2, -S - 2], [TABLE.w + S + 2, -S - 2], [-S - 2, TABLE.h + S + 2], [TABLE.w + S + 2, TABLE.h + S + 2]]) {
    rect(cx - 0.4, cy - 0.4, 0.8, 0.8, '#3a3a40')
    rect(cx - 2.4, cy - 1, 4.8, 2, '#2a2a30')
    for (let k = 0; k < 4; k++) rect(cx - 2.1 + k * 1.15, cy - 0.7, 0.9, 1.4, '#fff8d0')
    bc.globalAlpha = 0.12 + 0.03 * Math.sin(t * 9 + cx); circ(cx, cy, 5, '#fff8d0'); bc.globalAlpha = 1
  }
  rect(-S + 1, -S + 1, 12, 4, '#141418'); rect(-S + 1.5, -S + 1.5, 4.5, 3, '#3a6ad8'); rect(-S + 7, -S + 1.5, 4.5, 3, '#d8402a')
}

// ---------------------------------------------------------------- in a pond: the table is a tiny island; the lilies,
// fish and frogs are giant beside it, and insects fly round instead of birds
const PADS = [[-12, 12, 7], [-13, 31, 8, 'frog'], [14, -8, 6], [46, -9, 7, 'flower'], [86, 4, 9], [84, 42, 8, 'frog'], [30, 58, 7, 'flower'], [62, 58, 6], [-9, 58, 6], [102, 24, 10], [-32, -6, 9], [-34, 44, 10, 'flower'], [8, 72, 9], [70, -26, 10], [120, 56, 11]]
  .map(([x, y, r, k], i) => ({ x, y, r, k, rot: i * 1.3 }))
const ripplesP = Array.from({ length: 240 }, () => ({ x: rand(AREA.x0, AREA.x1), y: rand(AREA.y0, AREA.y1), l: rand(0.8, 2), p: R0() * 6 }))
const koi = [0, 1, 2].map(i => ({ r: [22, 30, 40][i], ry: [16, 22, 30][i], v: [0.025, -0.018, 0.014][i], p: i * 2.1, c: [['#e86a2a', '#f4f0e8'], ['#f4f0e8', '#d84a2a'], ['#e8a030', '#2a2a2a']][i] }))
const flies = [0, 1, 2].map(i => ({ seed: 300 + i, c: ['#2a6ad8', '#2a9a6a', '#c84a3a'][i] }))
const striders = Array.from({ length: 5 }, (_, i) => ({ x: [-6, 40, 78, -16, 20][i], y: [20, 52, 30, -4, -4][i], p: i * 1.7 }))
function wander (seed, t, x0, y0, x1, y1) {   // dart to a new spot, hover, dart again
  const k = Math.floor(t / 2.6), f = t / 2.6 - k
  // (a spot never over the table: the insects fly round the battle, not over it)
  const at = n => { const r = rng(seed * 1000 + n); for (let i = 0; i < 12; i++) { const p = [x0 + (x1 - x0) * r(), y0 + (y1 - y0) * r()]; if (!inTable(p[0], p[1], 3)) return p } return [x0, y0] }
  const a = at(k), b = at(k + 1), e = f < 0.35 ? (f / 0.35) * (f / 0.35) * (3 - 2 * f / 0.35) : 1
  return [a[0] + (b[0] - a[0]) * e + Math.sin(t * 9 + seed) * 0.15, a[1] + (b[1] - a[1]) * e + Math.cos(t * 11 + seed) * 0.15, Math.atan2(b[1] - a[1], b[0] - a[0])]
}
function giantPad (p, t) {
  const notch = p.rot
  ell(p.x + 0.8, p.y + 0.8, p.r, p.r * 0.92, 0, 'rgba(10,30,30,.35)')
  bc.beginPath(); bc.moveTo(X(p.x), Y(p.y)); bc.arc(X(p.x), Y(p.y), R(p.r) + 1, notch + 0.25, notch + 2 * Math.PI - 0.25); bc.closePath(); bc.fillStyle = '#2a5020'; bc.fill()
  bc.beginPath(); bc.moveTo(X(p.x), Y(p.y)); bc.arc(X(p.x), Y(p.y), R(p.r), notch + 0.25, notch + 2 * Math.PI - 0.25); bc.closePath(); bc.fillStyle = '#4f8a3a'; bc.fill()
  bc.beginPath(); bc.moveTo(X(p.x), Y(p.y)); bc.arc(X(p.x), Y(p.y), R(p.r * 0.85), notch + 3, notch + 4.6); bc.closePath(); bc.fillStyle = '#5e9a46'; bc.fill()
  for (let k = 1; k < 12; k++) { const a = notch + 0.25 + k / 12 * (2 * Math.PI - 0.5); line([[p.x, p.y], [p.x + Math.cos(a) * p.r * 0.9, p.y + Math.sin(a) * p.r * 0.9]], 0.12, '#68a850') }
  // a drop of water on it catching the light
  circ(p.x + p.r * 0.35, p.y - p.r * 0.3, 0.35, '#a8d8e8'); circ(p.x + p.r * 0.33, p.y - p.r * 0.33, 0.12, '#ffffff')
  if (p.k === 'flower') {
    const fx = p.x - p.r * 0.2, fy = p.y + p.r * 0.1
    for (let k = 0; k < 10; k++) { const a = k / 10 * 2 * Math.PI + Math.sin(t * 0.3) * 0.05; ell(fx + Math.cos(a) * 1.7, fy + Math.sin(a) * 1.7, 1.6, 0.7, a, k % 2 ? '#f4b8d0' : '#f8d8e4', '#b05a7a') }
    for (let k = 0; k < 6; k++) { const a = k / 6 * 2 * Math.PI + 0.3; ell(fx + Math.cos(a) * 0.9, fy + Math.sin(a) * 0.9, 0.9, 0.45, a, '#fce4ee') }
    circ(fx, fy, 0.7, '#f0c840', '#a8801a')
  }
  if (p.k === 'frog') giantFrog(p.x - p.r * 0.1, p.y, t, p.x)
}
function giantFrog (x, y, t, seed) {
  const blink = ((t + seed) % 4) < 0.15
  const puff = ((t * 0.7 + seed) % 3) < 0.6 ? Math.sin(((t * 0.7 + seed) % 3) / 0.6 * Math.PI) : 0
  ell(x - 2.6, y + 1.6, 1.8, 1.1, 0.5, '#4a8a2e', '#1a3a10'); ell(x + 2.6, y + 1.6, 1.8, 1.1, -0.5, '#4a8a2e', '#1a3a10')   // back legs
  for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) circ(x + s * 3.8 + k * 0.4, y + 2.3 + Math.abs(k) * 0.2, 0.3, '#5a9a3a')    // toes
  ell(x, y + 0.6, 3.2, 2.7, 0, '#5a9a3a', '#1a3a10')
  ell(x, y + 0.2, 2.2, 1.6, 0, '#6aae46')
  for (const [dx, dy] of [[-1, 0.6], [1, 1.2], [0.2, -0.3]]) circ(x + dx, y + dy, 0.3, '#3e7a28')          // spots
  ell(x - 1.3, y - 1.6, 0.6, 0.9, 0.4, '#5a9a3a', '#1a3a10'); ell(x + 1.3, y - 1.6, 0.6, 0.9, -0.4, '#5a9a3a', '#1a3a10')   // front legs
  if (puff > 0) circ(x, y - 1.2, 0.7 + puff * 0.8, '#e8e0a0', '#8a8040')
  for (const s of [-1, 1]) {   // the big eyes
    circ(x + s * 1.2, y - 2, 0.95, '#6aae46', '#1a3a10')
    if (blink) rect(x + s * 1.2 - 0.6, y - 2.05, 1.2, 0.15, '#1a3a10')
    else { circ(x + s * 1.2, y - 2.05, 0.65, '#e8c040'); ell(x + s * 1.2, y - 2.05, 0.5, 0.18, 0, '#101010'); circ(x + s * 1.2 - 0.2, y - 2.3, 0.12, '#ffffff') }
  }
}
function koiFish (k, t) {
  const pts = []
  for (let i = 0; i < 9; i++) { const a = t * k.v + k.p - i * 0.022 * Math.sign(k.v); pts.push([TABLE.w / 2 + Math.cos(a) * (TABLE.w / 2 + k.r) + Math.sin(t * 1.5 - i * 0.6) * 0.3 * i / 9, TABLE.h / 2 + Math.sin(a) * (TABLE.h / 2 + k.ry)]) }
  bc.globalAlpha = 0.85
  ell(pts[0][0] + 1, pts[0][1] + 1.2, 3, 1.4, 0, 'rgba(10,30,30,.3)')
  const [hx, hy] = pts[0], [nx, ny] = pts[1], dir = Math.atan2(hy - ny, hx - nx)
  // the tail fan, the fins, the body (a chain of rounds), patches
  const [tx, ty] = pts[8], [ux, uy] = pts[7], td = Math.atan2(ty - uy, tx - ux)
  poly([[tx, ty], [tx + Math.cos(td + 0.5) * 2.4, ty + Math.sin(td + 0.5) * 2.4], [tx + Math.cos(td) * 1.4, ty + Math.sin(td) * 1.4], [tx + Math.cos(td - 0.5) * 2.4, ty + Math.sin(td - 0.5) * 2.4]], 'rgba(240,200,170,.8)')
  for (const s of [-1, 1]) ell(pts[2][0] + Math.cos(dir + s * 1.6) * 1.4, pts[2][1] + Math.sin(dir + s * 1.6) * 1.4, 1.1, 0.4, dir + s * 0.8, 'rgba(240,200,170,.8)')
  pts.forEach(([x, y], i) => { if (i < 8) circ(x, y, 1.5 - i * 0.14, (i === 1 || i === 4 || i === 5) ? k.c[1] : k.c[0]) })
  circ(hx + Math.cos(dir + 0.6) * 0.8, hy + Math.sin(dir + 0.6) * 0.8, 0.18, '#101010'); circ(hx + Math.cos(dir - 0.6) * 0.8, hy + Math.sin(dir - 0.6) * 0.8, 0.18, '#101010')
  bc.globalAlpha = 1
}
function dragonfly (f, t) {
  const [x, y, d] = wander(f.seed, t + f.seed, -22, -9, 100, 60)
  bc.globalAlpha = 0.25; line([[x + 2 - Math.cos(d) * 1.6, y + 3 - Math.sin(d) * 1.6], [x + 2 + Math.cos(d) * 1.6, y + 3 + Math.sin(d) * 1.6]], 0.3, '#0a1a1a'); bc.globalAlpha = 1
  const flap = Math.sin(t * 40) * 0.2
  for (const s of [-1, 1]) for (const o of [0.3, -0.3]) ell(x + Math.cos(d) * o + Math.cos(d + s * Math.PI / 2) * 1.5, y + Math.sin(d) * o + Math.sin(d + s * Math.PI / 2) * 1.5, 1.5, 0.35, d + s * (Math.PI / 2 + flap) + o, 'rgba(220,240,255,.55)')
  line([[x - Math.cos(d) * 2.2, y - Math.sin(d) * 2.2], [x + Math.cos(d) * 0.6, y + Math.sin(d) * 0.6]], 0.3, f.c)
  circ(x + Math.cos(d) * 0.8, y + Math.sin(d) * 0.8, 0.35, f.c); circ(x + Math.cos(d) * 1, y + Math.sin(d) * 1, 0.2, '#101010')
}
function strider (s, t) {
  const k = Math.floor(t / 1.8 + s.p), f = t / 1.8 + s.p - k
  const r = rng(700 + k + s.x), dx = (r() - 0.5) * 3, dy = (r() - 0.5) * 3
  const e = f < 0.2 ? f / 0.2 : 1
  const base = (() => { let bx = s.x, by = s.y; for (let j = 0; j < k % 6; j++) { const q = rng(700 + j + s.x); bx += (q() - 0.5) * 0.6; by += (q() - 0.5) * 0.6 } return [bx, by] })()
  const x = base[0] + dx * e, y = base[1] + dy * e
  for (const [lx, ly] of [[-1, -0.9], [1, -0.9], [-1.4, 0.2], [1.4, 0.2], [-1.2, 1.3], [1.2, 1.3]]) { line([[x, y], [x + lx, y + ly]], 0.06, '#2a2218'); bc.globalAlpha = 0.5; bc.strokeStyle = '#a8d0dc'; bc.lineWidth = 1; bc.beginPath(); bc.arc(X(x + lx), Y(y + ly), R(0.18), 0, 7); bc.stroke(); bc.globalAlpha = 1 }
  ell(x, y, 0.5, 0.15, Math.PI / 2, '#3a2e20')
}
function inPond (t) {
  bc.fillStyle = '#2c5a62'; bc.fillRect(0, 0, buf.width, buf.height)
  const sn = seen()
  for (const p of grassPatches) if (p.x > sn.x0 && p.x < sn.x1 && p.y > sn.y0 && p.y < sn.y1) ell(p.x, p.y, p.rx * 1.6, p.ry * 1.2, 0, p.c === '#557236' ? '#2a5660' : '#30606a')
  for (const w of ripplesP) { if (w.x < sn.x0 || w.x > sn.x1 || w.y < sn.y0 || w.y > sn.y1) continue; bc.globalAlpha = 0.18 + 0.15 * Math.sin(t * 0.6 + w.p); rect(w.x + Math.sin(t * 0.2 + w.p) * 0.5, w.y, w.l, 0.14, '#7aaab4'); bc.globalAlpha = 1 }
  for (const k of koi) koiFish(k, t)
  // the tiny island the battle is fought on: a mossy bank
  roundRect(-1.6, -1.6, TABLE.w + 3.2, TABLE.h + 3.2, 1.6, '#4e6a32', '#22341a', 2)
  for (let i = 0; i < 40; i++) circ(-1 + (i * 7.7) % (TABLE.w + 2), i % 2 ? -1 : TABLE.h + 1, 0.3, '#8a8478')
  for (const p of PADS) giantPad(p, t)
  for (const s of striders) strider(s, t)
  for (const f of flies) dragonfly(f, t)
  // a cloud of midges over the flowers
  for (const p of PADS.filter(p => p.k === 'flower')) for (let i = 0; i < 8; i++) rect(p.x - p.r * 0.2 + Math.sin(t * 3 + i * 2) * 2, p.y + Math.cos(t * 2.3 + i) * 1.6 - 2, 0.15, 0.15, '#1a1a10')
}


// ---------------------------------------------------------------- the choices, and one frame of one of them
export const SURROUNDS = [
  { id: 'off', label: 'Plain dark', note: 'The plain dark the game always had' },
  { id: 'clouds', label: 'Above the clouds', note: 'The table floats in a blue sky; clouds drift beneath it and past its edges; birds' },
  { id: 'dusk', label: 'Clouds at dusk', note: 'The same at sunset, the evening light falling on the table' },
  { id: 'cycle', label: 'Day to night', note: 'The same going round day, dusk, night and dawn in two minutes' },
  { id: 'sea', label: 'The sea', note: 'An island with sand and surf; fish, a dolphin, a whale and a sea serpent' },
  { id: 'field', label: 'Floating field', note: 'The map on a slab of earth over a valley; weather comes and goes round it, never on it' },
  { id: 'pond', label: 'In a pond', note: 'The table a tiny island among giant lily pads, frogs, koi and dragonflies' }
]

// the sky options' colours at time t
const skyOf = (id, t) => id === 'dusk' ? PAL.dusk : id === 'cycle' ? cyclePal(t) : PAL.day

// Draws the part under the table. Returns what goes after it: `over` drawn over the table (the clouds that cross its
// edges), `lights` [r, g, b, alpha] laid over everything, the table too.
function scene (id, t) {
  bc.imageSmoothingEnabled = false
  if (id === 'clouds' || id === 'dusk' || id === 'cycle') {
    const P = skyOf(id, t)
    sky(t, P)
    return { over: () => frontClouds(t, P), lights: [P.light] }
  }
  if (id === 'sea') {
    sea(t); island(t); fishes(t, (x, y, i) => i < 2); dolphinsDraw(t, (x, y, i) => i === 2); whale(t, -11, 30); serpent(t, -10, 82, -5)
    return {}
  }
  if (id === 'field') {
    floatingField(t)
    const w = weatherNow(t)
    weatherFall(t, w.prev, 1 - w.fade); weatherFall(t, w.kind, w.fade)
    return { over: () => cloudsOver(t, w.kind === 'storm' || w.kind === 'rain'), lights: weatherLights(t) }
  }
  if (id === 'pond') { inPond(t); return {} }
  return {}
}

// the floating field's light, as a list: the weather's tint, and now and then a lightning flash
function weatherLights (t) {
  const w = weatherNow(t)
  const tint = (k, a) => { const [r, g, b, al] = LIGHT[k]; return [r, g, b, al * a] }
  const out = [tint(w.prev, 1 - w.fade), tint(w.kind, w.fade)]
  if (w.kind === 'storm' && w.fade > 0.5) { const s = Math.floor(t * 2); if (rng(900 + s)() < 0.12) { const f = 1 - (t * 2 - s) * 2; if (f > 0) out.push([235, 240, 255, 0.5 * f]) } }
  return out
}

// A chosen weather over a surround that has none of its own (the floating field draws its own, above).
function addWeather (id, t, out) {
  if (chosenWeather === 'auto' || id === 'field') return out
  const w = weatherNow(t)
  weatherFall(t, w.prev, 1 - w.fade); weatherFall(t, w.kind, w.fade)
  return { ...out, lights: [...(out.lights || []), ...weatherLights(t)] }
}

// A LITTLE PICTURE of one surround for the Options screen: the scene as the board draws it, with a small table in it.
export function surroundThumb (id, canvas) {
  const was = chosenWeather
  buf = canvas; bc = canvas.getContext('2d'); bc.clearRect(0, 0, buf.width, buf.height)
  W = buf.width * K; Hh = buf.height * K
  ppi = W / (TABLE.w * 1.7)
  pan = { x: (W - TABLE.w * ppi) / 2, y: (Hh - TABLE.h * ppi) / 2 }
  chosenWeather = 'clear'
  try {
    if (id === 'off') { bc.fillStyle = '#14120f'; bc.fillRect(0, 0, buf.width, buf.height) }
    const out = scene(id, id === 'cycle' ? 75 : 12) // (day to night: shown at night)
    rect(0, 0, TABLE.w, TABLE.h, '#4f7a3a')
    out.over?.()
    for (const [r, g, b, a] of out.lights || []) { bc.fillStyle = `rgba(${r},${g},${b},${a})`; bc.fillRect(0, 0, buf.width, buf.height) }
  } finally { chosenWeather = was }
}

// `app` the board's PixiJS application; `world` its container of the table, drawn in inches (its position and scale
// are the camera); `id` which surround (SURROUNDS). Returns { destroy }. 'off' (or anything unknown) draws nothing.
export function createSurrounds (app, world, id, weatherId = 'auto') {
  chosenWeather = weatherId
  const scenic = id !== 'off' && SURROUNDS.some(s => s.id === id)
  // (the plain dark with no weather falling draws nothing at all)
  if (!scenic && (weatherId === 'auto' || weatherId === 'clear')) return { destroy () {} }
  const layer = () => ({ canvas: document.createElement('canvas'), sprite: new Sprite(), texture: null })
  const back = layer()
  const front = layer()
  for (const l of [back, front]) { l.sprite.eventMode = 'none'; l.sprite.scale.set(K) }
  app.stage.addChildAt(back.sprite, 0)
  app.stage.addChildAt(front.sprite, app.stage.getChildIndex(world) + 1)
  let t = 0
  let since = 1

  // each layer's canvas the screen's size in scenery pixels, and a texture of it
  function fit (l) {
    const w = Math.max(1, Math.ceil(W / K)), h = Math.max(1, Math.ceil(Hh / K))
    if (l.canvas.width === w && l.canvas.height === h && l.texture) return
    l.canvas.width = w
    l.canvas.height = h
    l.texture?.destroy(true)
    l.texture = Texture.from(l.canvas, true)
    l.texture.source.scaleMode = 'nearest'
    l.sprite.texture = l.texture
  }
  function onto (l) { buf = l.canvas; bc = l.canvas.getContext('2d'); bc.clearRect(0, 0, buf.width, buf.height) }

  function draw (dt) {
    t += dt
    if (id === 'field') wet = Math.max(0, Math.min(1, wet + dt * (rainAmount(t) > 0.03 ? 0.05 * rainAmount(t) : -0.015)))
    W = app.screen.width
    Hh = app.screen.height
    ppi = world.scale.x
    pan = { x: world.position.x, y: world.position.y }
    fit(back)
    onto(back)
    const out = addWeather(id, t, scene(id, t))
    back.texture.source.update()
    // after the table: the clouds that cross its edges, and the light on everything
    const lights = (out.lights || []).filter(l => l[3] > 0.005)
    if (!out.over && !lights.length) { front.sprite.visible = false; return }
    fit(front)
    onto(front)
    out.over?.()
    for (const [r, g, b, a] of lights) { bc.fillStyle = `rgba(${r},${g},${b},${a})`; bc.fillRect(0, 0, buf.width, buf.height) }
    front.texture.source.update()
    front.sprite.visible = true
  }

  // at most 30 frames a second: the laptop has little to spare
  const tick = ticker => {
    since += ticker.deltaMS / 1000
    if (since < 1 / 30) return
    draw(Math.min(0.1, since))
    since = 0
  }
  app.ticker.add(tick)
  return {
    destroy () {
      app.ticker.remove(tick)
      for (const l of [back, front]) { l.sprite.destroy(); l.texture?.destroy(true) }
    }
  }
}
