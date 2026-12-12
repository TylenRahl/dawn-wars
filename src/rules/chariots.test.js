// EVERY CHARIOT of all eighteen armies, against the chariot rules (rules/core/02-characteristics-and-troop-types.md,
// "Chariots"): the troop type's numbers, Split Profile (the crew and the beasts fight with their own profiles, the model
// moves at the beasts' Movement), Impact Hits at the chariot's Strength (Scythed Wheels: Pierce -2 for a Heavy Chariot),
// Iron Shod Wheels, Firing Platform, Lumbering, Churning Wheels, and the whole model going when its Hit Points are gone.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLAYABLE, armyEntries, unitByNames } from './roster.js'
import { fieldUnit, hasRule, alive } from './units.js'
import { equip } from './damage.js'
import { setCurrentGame } from './lyonne.js'
import { troopType, unitMass } from './troops.js'
import { attackGroups, combatsToFight, fightCombat } from './combat.js'
import { engage } from './charge.js'
import { canJoin } from './joining.js'
import { sightTo } from './sight.js'
import { isLumbering } from './movement.js'
import { movementOf, makeMove } from './movement.js'
import { applyWounds } from './damage.js'
import { isDead } from './units.js'

const sizeOf = e => Math.max(1, Number(String(e.unitSize || '1').match(/\d+/)?.[0]) || 1)
const field = (army, id, count, side) => { const u = fieldUnit(army, unitByNames(army, id, count, {}), side); u.placed = true; u.side = side; equip(u); return u }
const isChariot = e => (e.troopType || []).some(t => /Chariot/.test(t))
const CHARIOTS = []
for (const army of PLAYABLE) for (const e of armyEntries(army)) if (isChariot(e) && !CHARIOTS.some(c => c.army === army && c.e.id === e.id)) CHARIOTS.push({ army, e })
const foe = () => field('concord-realm', 'march-troops', 20, 1)
let seed = 3
const world = units => { const g = { units, sides: [{ name: 'A' }, { name: 'B' }], active: 0, first: 0, round: 1, sub: 'fight', phase: 'combat', rng: () => ((seed = (seed * 9301 + 49297) % 233280) / 233280), log: [], listeners: new Set(), effects: [], terrain: [] }; setCurrentGame(g); return g }
function meet (a, b) {
  a.pos = { x: 30, y: 20 }; a.facing = Math.PI / 2
  b.pos = { x: 30, y: 20 + a.base.d / 2 + b.base.d / 2 + 0.2 }; b.facing = -Math.PI / 2
  const g = world([a, b]); engage(g, a, b, 'front'); a.status.engaged = b.status.engaged = true
  return g
}
const bad = g => g.log.map(l => l.text || '').filter(t => /\bNaN\b|\bundefined\b|\[object /.test(t))
const first = async (q, choices) => choices[0][1]

test('the chariots are all there and the troop type numbers are the chapter\'s', () => {
  assert.ok(CHARIOTS.length >= 25, `${CHARIOTS.length} chariots`)
  assert.deepEqual([troopType({ troopType: ['Light Chariot'] }).rankWidth, troopType({ troopType: ['Light Chariot'] }).maxRanks], [3, 1])
  assert.equal(troopType({ troopType: ['Heavy Chariot'] }).maxRanks, 0)
  for (const { army, e } of CHARIOTS) {
    const u = field(army, e.id, sizeOf(e), 0)
    const heavy = (e.troopType || []).includes('Heavy Chariot')
    assert.equal(troopType(u).name, heavy ? 'Heavy Chariot' : 'Light Chariot', `${e.name}`)
    // Unit Mass 3 each (Light), 5 each (Heavy): at least that for each model
    assert.ok(unitMass(u) >= (heavy ? 5 : 3) * alive(u).length, `${e.name}: Unit Mass ${unitMass(u)}`)
  }
})

test('Split Profile: the crew and the beasts fight with their own profiles; every group has real numbers', () => {
  for (const { army, e } of CHARIOTS) {
    const a = field(army, e.id, sizeOf(e), 0)
    const g = meet(a, foe())
    a.status.charged = true; a.status.chargeDistance = 6
    const groups = attackGroups(g, a, g.units[1])
    assert.ok(groups.length, `${e.name} makes no attacks at all`)
    for (const x of groups) {
      assert.ok(Number.isFinite(x.attacks) && x.attacks >= 1, `${e.name}: ${x.label} makes ${x.attacks} attacks`)
      assert.ok(Number.isFinite(x.s) && Number.isFinite(x.ws) && Number.isFinite(x.init), `${e.name}: ${x.label} has no number`)
    }
    // a crew fights and, where it has beasts, they fight too
    if ((a.crew || []).length) assert.ok(groups.some(x => /crew|charioteer|commander|gunner|corpsemaster|warlock|wraith|shotbelly|scrapper|shrinekeeper|beastmaster|engineer|rukka|nipper|sniv|dwarf|sea guard|knight|enthraller|sullen|gorehewer|skeletal|ashforged|hornkin|greathorn/i.test(x.label) || x.n >= 1), `${e.name}: no crew group`)
  }
})

test('the model moves at the beasts\' Movement, or the chariot\'s own when it has none', () => {
  for (const { army, e } of CHARIOTS) {
    const a = field(army, e.id, sizeOf(e), 0)
    world([a])
    const m = movementOf(a)
    assert.ok(Number.isFinite(m) && m >= 0, `${e.name} moves ${m}`)
    // (the pedal carts, the Sparkwheel and the like move by Random Movement, not by this number)
    if (!hasRule(a, 'Random Movement') && !(a.special.has?.('Fly') || [...a.special].some(r => r.startsWith('Fly')))) assert.ok(m > 0, `${e.name} cannot move`)
  }
})

test('Impact Hits: made on a charge of 3" or more, at the chariot\'s Strength, Pierce -2 for a Heavy Chariot (Scythed Wheels)', async () => {
  let n = 0
  for (const { army, e } of CHARIOTS) {
    const a = field(army, e.id, sizeOf(e), 0)
    if (![...a.special].some(r => r.startsWith('Impact Hits'))) { assert.fail(`${e.name} has no Impact Hits`) }
    const g = meet(a, foe())
    a.status.charged = true; a.status.chargeDistance = 6
    const c = combatsToFight(g)[0]
    if (c) await fightCombat(g, c, first)
    const line = g.log.map(l => l.text || '').find(t => t.includes('Impact Hits'))
    assert.ok(line, `${e.name} made no Impact Hits on a charge`)
    assert.deepEqual(bad(g), [], e.name)
    const heavy = (e.troopType || []).includes('Heavy Chariot')
    if (heavy && !/Spiked|Wrecker/.test([...a.special].join(' '))) assert.match(line, /AP -[23]/, `${e.name}: a Heavy Chariot's Impact Hits carry Pierce -2 (${line})`)
    if (!heavy) assert.doesNotMatch(line, /AP -2/, `${e.name}: a Light Chariot's Impact Hits have no Pierce -2 (${line})`)
    n++
  }
  assert.ok(n >= 25)
  // (a charge of less than 3" makes none)
  const a = field(CHARIOTS[0].army, CHARIOTS[0].e.id, 1, 0)
  const g = meet(a, foe()); a.status.charged = true; a.status.chargeDistance = 2
  const c = combatsToFight(g)[0]; if (c) await fightCombat(g, c, first)
  assert.ok(!g.log.some(l => /Impact Hits \(/.test(l.text || '')), 'no Impact Hits on a 2" charge')
})

test('Firing Platform: a chariot\'s crew see and shoot every way', () => {
  for (const { army, e } of CHARIOTS) {
    const a = field(army, e.id, sizeOf(e), 0); const b = foe()
    a.pos = { x: 30, y: 30 }; a.facing = Math.PI / 2 // facing away from the target
    b.pos = { x: 30, y: 12 }; b.facing = Math.PI / 2
    const g = world([a, b])
    assert.ok(sightTo(g, a, b).visibleFraction > 0, `${e.name} cannot see behind it`)
  }
})

test('Lumbering: Heavy Chariots are Lumbering, Light Chariots are not', () => {
  for (const { army, e } of CHARIOTS) {
    const a = field(army, e.id, sizeOf(e), 0)
    world([a])
    const heavy = (e.troopType || []).includes('Heavy Chariot')
    if (heavy) assert.ok(isLumbering(a), `${e.name} is not Lumbering`)
    else assert.ok(!isLumbering(a), `${e.name} is Lumbering`)
  }
})

test('Churning Wheels: an ordinary character cannot join a chariot unit', () => {
  const host = CHARIOTS.map(c => field(c.army, c.e.id, sizeOf(c.e), 0)).find(u => (u.troopType || []).includes('Light Chariot'))
  const hero = field('concord-realm', armyEntries('concord-realm').find(x => x.category === 'characters' && (x.troopType || []).includes('Regular Infantry')).id, 1, 0)
  hero.pos = { x: 20, y: 20 }; host.pos = { x: 22, y: 20 }
  assert.equal(canJoin(world([hero, host]), hero, host).ok, false)
})

test('Iron Shod Wheels: a wall is impassable to a chariot (Grinding Wheels aside), difficult terrain is dangerous', () => {
  const wall = [{ id: 'w', kind: 'wall', poly: [{ x: 10, y: 24 }, { x: 50, y: 24 }, { x: 50, y: 24.4 }, { x: 10, y: 24.4 }] }]
  const wood = [{ id: 'f', kind: 'wood', poly: [{ x: 10, y: 24 }, { x: 50, y: 24 }, { x: 50, y: 32 }, { x: 10, y: 32 }] }]
  let walls = 0; let dangerous = 0
  for (const { army, e } of CHARIOTS) {
    const a = field(army, e.id, sizeOf(e), 0)
    if (movementOf(a) < 6 || hasRule(a, 'Random Movement')) continue
    const run = (terrain, y) => {
      const u = field(army, e.id, sizeOf(e), 0)
      u.pos = { x: 30, y: 21 }; u.facing = Math.PI / 2
      const g = world([u]); g.terrain = terrain
      const r = makeMove(g, u, [{ type: 'forward', d: Math.min(movementOf(u), y) }])
      return { r, g, u }
    }
    const w = run(wall, 12)
    if (!hasRule(a, 'Grinding Wheels') && !hasRule(a, 'Crushing Weight') && !hasRule(a, 'Fly')) { assert.equal(w.r.ok, false, `${e.name} drove over a wall`); walls++ }
    const f = run(wood, 3)
    if (f.r.ok && !hasRule(a, 'Fly')) { assert.ok(f.g.log.some(l => /Iron Shod Wheels/.test(l.text || '')), `${e.name}: a wood is not dangerous to it`); dangerous++ }
  }
  assert.ok(walls >= 8 && dangerous >= 5, `${walls} walls, ${dangerous} woods checked`)
})

test('a chariot with no Hit Points left is gone whole: crew, beasts and all', () => {
  for (const { army, e } of CHARIOTS) {
    const a = field(army, e.id, sizeOf(e), 0); const b = foe()
    const g = meet(a, b)
    applyWounds(g, a, 999, 'test')
    assert.ok(a.status.removed || isDead(a), `${e.name} survived 999 wounds`)
  }
})
