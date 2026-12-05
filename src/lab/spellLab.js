// THE SPELL LAB (spell-lab.html, under npm run dev at /spell-lab.html): every lore's spell look from view/spellFx.js,
// cast on a bare table, so what is drawn here is what the battle draws. A page for looking only: the game never loads it.
import { Application, Container, Graphics, Text } from 'pixi.js'
import { createSpellFx, LORE_LOOKS } from '../view/spellFx.js'
import { SPELLS } from '../data/spells.js'

const KINDS = ['Magic Missile', 'Assailment', 'Hex', 'Enchantment', 'Magical Vortex', 'Conveyance']
// each look's name: its lore's name from data/spells.js, or the spells it is used for
const NAMES = { 'runes-of-the-anvil': 'Runes of the Anvil (Dwarfs)', light: 'Light of Death / Protection', 'storm-dragon': "The Storm Dragon's Fury" }
for (const s of Object.values(SPELLS)) if (s.lore && s.loreName) NAMES[s.lore] = s.loreName
const LORES = Object.keys(LORE_LOOKS)
// a spell of this look: a lore-less look is reached by a real spell name (view/spellFx.js loreLessLook)
const spellOf = (lore, category) => ({ category, name: { 'runes-of-the-anvil': 'Rune of Wrath & Ruin', light: 'Light of Death', 'storm-dragon': "The Storm Dragon's Fury" }[lore] || lore, lore: NAMES[lore] && !['runes-of-the-anvil', 'light', 'storm-dragon'].includes(lore) ? lore : '' })

const stage = document.getElementById('stage')
const app = new Application()
await app.init({ resizeTo: stage, background: 0x2e3a28, antialias: true })
stage.appendChild(app.canvas)
const world = new Container()
const marks = new Container()
const layer = new Container()
world.addChild(marks, layer)
app.stage.addChild(world)

let ppi = 10
const fx = createSpellFx(layer, { ppi: () => ppi })
// the effects' clock: a quarter speed when slowed
let fake = 0; let lastWall = null
app.ticker.add(() => {
  const now = performance.now()
  const step = lastWall == null ? 16 : now - lastWall
  lastWall = now
  fake += document.getElementById('slow').checked ? step / 4 : step
  fx.tick(fake)
})

// the table: `w` by `h` inches fitted into the stage
function fit (w, h) {
  ppi = Math.min(app.screen.width / w, app.screen.height / h)
  world.scale.set(ppi)
  world.position.set((app.screen.width - w * ppi) / 2, (app.screen.height - h * ppi) / 2)
  marks.removeChildren().forEach(c => c.destroy())
  const g = new Graphics()
  for (let x = 0; x <= w; x += 6) g.moveTo(x, 0).lineTo(x, h)
  for (let y = 0; y <= h; y += 6) g.moveTo(0, y).lineTo(w, y)
  g.stroke({ width: 1 / ppi, color: 0x3c4a34 })
  marks.addChild(g)
}
// a caster (blue base), a target (red block) and a name
function pair (from, to, name, colour) {
  const g = new Graphics()
  g.circle(from.x, from.y, 0.5).fill(0x2a4a8a).stroke({ width: 1.5 / ppi, color: 0x8ab0ff })
  g.rect(to.x - 2, to.y - 1, 4, 2).fill(0x5a2a2a).stroke({ width: 1.5 / ppi, color: 0xff8a8a })
  marks.addChild(g)
  const t = new Text({ text: name, style: { fill: colour, fontSize: 13, fontFamily: 'system-ui', stroke: { color: 0x000000, width: 3 } } })
  t.scale.set(1 / ppi); t.anchor.set(0.5, 0); t.position.set(from.x, from.y + 0.9)
  marks.addChild(t)
}
const hex = c => '#' + c.toString(16).padStart(6, '0')

let show = null; let timer = null; let kind = 'Magic Missile'
function everyLore () {
  const cols = 8; const rows = Math.ceil(LORES.length / cols)
  fit(cols * 12, rows * 14)
  const casts = LORES.map((l, i) => {
    const c = i % cols; const r = Math.floor(i / cols)
    const from = { x: 6 + c * 12, y: 3 + r * 14 }; const to = { x: 6 + c * 12, y: 10 + r * 14 }
    pair(to, from, NAMES[l] || l, hex(LORE_LOOKS[l].colour))
    return { from, to, l }
  })
  // (the name sits under the caster, and the caster at the bottom: the spell flies up the table)
  return () => casts.forEach(({ from, to, l }) => fx.cast({ caster: to, target: from, spell: spellOf(l, kind), perfect: document.getElementById('perfect').checked }))
}
function oneLore (l) {
  fit(KINDS.length * 14, 22)
  const casts = KINDS.map((k, i) => {
    const from = { x: 7 + i * 14, y: 17 }; const to = { x: 7 + i * 14, y: 6 }
    pair(from, to, k, hex(LORE_LOOKS[l].colour))
    return { from, to, k }
  })
  return () => casts.forEach(({ from, to, k }) => fx.cast({ caster: from, target: to, spell: spellOf(l, k), perfect: document.getElementById('perfect').checked }))
}
function run (make) {
  clearTimeout(timer)
  layer.removeChildren() // (the old effects' Graphics are destroyed by their own clock)
  show = make
  const fire = show()
  const again = () => { fire(); timer = setTimeout(() => { if (document.getElementById('loop').checked) again() }, document.getElementById('slow').checked ? 10000 : 2800) }
  again()
}

const kinds = document.getElementById('kinds')
for (const k of KINDS) {
  const b = document.createElement('button'); b.textContent = k
  b.onclick = () => { kind = k; [...kinds.children].forEach(x => x.classList.toggle('on', x === b)); run(everyLore) }
  if (k === kind) b.classList.add('on')
  kinds.appendChild(b)
}
const list = document.getElementById('list')
for (const l of LORES) {
  const b = document.createElement('button')
  b.innerHTML = `<span class="sw" style="background:${hex(LORE_LOOKS[l].colour)}"></span>${NAMES[l] || l}<span class="motif">${LORE_LOOKS[l].motif}</span>`
  b.onclick = () => run(() => oneLore(l))
  list.appendChild(b)
}
document.getElementById('all').onclick = () => run(everyLore)
window.addEventListener('resize', () => show && run(show))
globalThis.__spellLab = { fx, run, everyLore, oneLore }
run(everyLore)
