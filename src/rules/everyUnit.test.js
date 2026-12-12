// EVERY UNIT OF ALL EIGHTEEN ARMIES takes the field, shoots (if it can) and fights a round of combat. Nothing may
// crash, and no number in the log may come out as NaN or "undefined": those are rules reading something that is not
// there, and the game carries on with a wrong result without saying so.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLAYABLE, armyEntries, unitByNames } from './roster.js'
import { fieldUnit, rulesOf } from './units.js'
import { equip } from './damage.js'
import { setCurrentGame } from './lyonne.js'
import { combatsToFight, fightCombat, attackGroups } from './combat.js'
import { shoot, canShoot, shootingTargets } from './shooting.js'
import { chargeRoll } from './charge.js'
import { troopType, TROOP_TYPES } from './troops.js'

const rngOf = seed => { let s = seed * 7919 + 13; return () => ((s = (s * 9301 + 49297) % 233280) / 233280) }
const sizeOf = e => Math.max(1, Number(String(e.unitSize || '1').match(/\d+/)?.[0]) || 1)
const field = (army, id, count, side) => { const u = fieldUnit(army, unitByNames(army, id, count, {}), side); u.placed = true; u.side = side; equip(u); return u }
const foeOf = () => field(PLAYABLE[0], armyEntries(PLAYABLE[0]).find(e => e.category === 'core' && sizeOf(e) >= 10).id, 20, 1)
function game (units, sub) {
  const g = { units, sides: [{ name: 'A' }, { name: 'B' }], active: 0, first: 0, round: 1, sub, phase: sub === 'fight' ? 'combat' : 'shooting', rng: rngOf(5), log: [], listeners: new Set(), effects: [], terrain: [] }
  setCurrentGame(g)
  return g
}
const wrong = g => g.log.map(l => l.text || '').filter(t => /\bNaN\b|\bundefined\b|\[object /.test(t))
const first = async (q, choices) => choices[0][1]

for (const army of PLAYABLE) {
  test(`${army}: every unit fights, shoots and rolls a charge`, async () => {
    const problems = []
    for (const e of armyEntries(army)) {
      let u
      try { u = field(army, e.id, sizeOf(e), 0) } catch (err) { problems.push(`${e.id} cannot be fielded: ${err.message}`); continue }
      try {
        const foe = foeOf()
        u.pos = { x: 30, y: 20 }; u.facing = Math.PI / 2
        foe.pos = { x: 30, y: 20 + u.base.d / 2 + foe.base.d / 2 + 0.2 }; foe.facing = -Math.PI / 2
        u.engagedWith = { [foe.id]: 'front' }; foe.engagedWith = { [u.id]: 'front' }
        u.status.engaged = foe.status.engaged = true
        let g = game([u, foe], 'fight')
        const attacks = attackGroups(g, u, foe)
        for (const a of attacks) if (Number.isNaN(a.attacks) || Number.isNaN(a.n ?? 1) || Number.isNaN(a.s ?? 0)) problems.push(`${e.id}: an attack group has no number (${a.label})`)
        const c = combatsToFight(g)[0]
        if (c) await fightCombat(g, c, first)
        problems.push(...wrong(g).map(t => `${e.id} fighting: ${t.slice(0, 140)}`))

        const shooter = field(army, e.id, sizeOf(e), 0); const target = foeOf()
        shooter.pos = { x: 30, y: 10 }; shooter.facing = Math.PI / 2
        target.pos = { x: 30, y: 20 }; target.facing = -Math.PI / 2
        g = game([shooter, target], 'shoot')
        if (canShoot(g, shooter).ok && shootingTargets(g, shooter).length) await shoot(g, shooter, target, first)
        problems.push(...wrong(g).map(t => `${e.id} shooting: ${t.slice(0, 140)}`))

        const roll = chargeRoll(g, shooter)
        if (!Number.isFinite(roll.result)) problems.push(`${e.id}: its charge roll is ${roll.result}`)
      } catch (err) { problems.push(`${e.id} crashes: ${err.message}`) }
    }
    assert.deepEqual(problems, [], problems.join('\n'))
  })
}

test('every troop type in the army data is one the rules know', () => {
  const unknown = new Map()
  for (const army of PLAYABLE) {
    for (const e of armyEntries(army)) {
      const types = (e.troopType || []).filter(t => !/Character/.test(t))
      if (!types.length) continue
      const known = troopType({ troopType: e.troopType, special: new Set(), models: [], profile: [] })
      const named = types.some(t => known.name === t || known.name === `${t}s` || `${known.name}s` === t)
      if (!named) unknown.set(types.join('/'), `${army}/${e.id} counts as ${known.name}`)
    }
  }
  assert.deepEqual([...unknown], [], [...unknown].map(x => x.join(': ')).join('\n'))
  assert.ok(Object.keys(TROOP_TYPES).length > 10)
})

