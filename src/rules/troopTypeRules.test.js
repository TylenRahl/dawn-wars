// The rules a unit has from its troop type alone (rules/core/02-characteristics-and-troop-types.md).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLAYABLE, armyEntries, unitByNames } from './roster.js'
import { fieldUnit } from './units.js'
import { equip } from './damage.js'
import { setCurrentGame } from './lyonne.js'
import { canJoin } from './joining.js'
import { panicFromFriend } from './shooting.js'
import { sightTo } from './sight.js'
import { troopType, undisciplined } from './troops.js'

const sizeOf = e => Math.max(1, Number(String(e.unitSize || '1').match(/\d+/)?.[0]) || 1)
const field = (army, id, count, side = 0) => { const u = fieldUnit(army, unitByNames(army, id, count, {}), side); u.placed = true; u.side = side; equip(u); return u }
function ofType (type, side = 0) {
  for (const army of PLAYABLE) for (const e of armyEntries(army)) {
    if (!(e.troopType || []).includes(type) || e.category === 'characters') continue
    try { return field(army, e.id, sizeOf(e), side) } catch {}
  }
  throw new Error(`no ${type}`)
}
const world = units => { const g = { units, sides: [{ name: 'A' }, { name: 'B' }], active: 0, first: 0, round: 1, sub: 'remaining', phase: 'movement', rng: () => 0.5, log: [], listeners: new Set(), effects: [], terrain: [] }; setCurrentGame(g); return g }
const foot = (side = 0) => field('concord-realm', 'march-troops', 20, side)

test('War Beasts are War Beasts, not infantry: rank bonus at most +1', () => {
  const u = ofType('War Beast')
  assert.equal(troopType(u).name, 'War Beasts')
  assert.equal(troopType(u).maxRanks, 1)
})
test('Undisciplined: swarms and war beasts', () => {
  assert.ok(undisciplined(ofType('War Beast')))
  assert.ok(undisciplined(ofType('Swarm')))
  assert.ok(!undisciplined(foot()))
})
test('Clumsy: an ordinary character cannot join monstrous infantry', () => {
  const host = ofType('Monstrous Infantry')
  let hero = null
  for (const army of PLAYABLE) {
    const e = armyEntries(army).find(x => x.category === 'characters' && (x.troopType || []).includes('Regular Infantry'))
    if (e && army === host.army) { hero = field(army, e.id, 1); break }
  }
  hero ||= field('concord-realm', armyEntries('concord-realm').find(x => x.category === 'characters' && (x.troopType || []).includes('Regular Infantry')).id, 1)
  hero.pos = { x: 20, y: 20 }; host.pos = { x: 22, y: 20 }
  assert.equal(canJoin(world([hero, host]), hero, host).ok, false)
})
test('Beneath Notice: a swarm wiped out causes no Panic test', () => {
  const tests = source => {
    const friend = foot(); const foe = foot(1)
    source.pos = { x: 20, y: 20 }; friend.pos = { x: 24, y: 20 }; foe.pos = { x: 22, y: 40 }
    const g = world([source, friend, foe])
    panicFromFriend(g, friend, source, 'sees it destroyed')
    return !!friend.status.panicTested
  }
  assert.equal(tests(foot()), true)
  assert.equal(tests(ofType('Swarm')), false)
})
test('Insignificant: a swarm blocks no line of sight', () => {
  const seen = between => {
    const a = foot(); const b = foot(1)
    a.pos = { x: 30, y: 10 }; a.facing = Math.PI / 2; between.pos = { x: 30, y: 16 }; between.facing = Math.PI / 2; b.pos = { x: 30, y: 22 }; b.facing = -Math.PI / 2
    return sightTo(world([a, between, b]), a, b).visibleFraction
  }
  assert.ok(seen(ofType('Swarm')) > seen(foot()))
})
test('a chariot\'s added fighting crew do not add shots', () => {
  for (const [army, id] of PLAYABLE.flatMap(a => armyEntries(a).filter(e => /lantern|shrine/i.test(e.id)).map(e => [a, e.id]))) {
    let u
    try { u = field(army, id, 1) } catch { continue }
    if (!(u.kit.ranged || []).length) continue
    assert.ok((u.crew || []).every(c => c.meleeOnly) || (u.crew || []).some(c => /crew/i.test(c.name)), `${id}: ${JSON.stringify((u.crew || []).map(c => c.name))}`)
  }
})
