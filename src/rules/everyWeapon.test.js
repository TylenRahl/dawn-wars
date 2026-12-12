// EVERY WEAPON CHOICE ON EVERY UNIT AND CHARACTER of all eighteen armies arms whoever takes it: a weapon bought from the
// equipment list or ticked among the options is in the unit's kit (rules/damage.js equip) and among the weapons it may
// fight with (rules/weaponChoice.js).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLAYABLE, armyEntries, newUnit } from './roster.js'
import { fieldUnit } from './units.js'
import { equip, profileFor, kitTwin } from './damage.js'
import { combatWeaponChoices } from './weaponChoice.js'
import { setCurrentGame } from './lyonne.js'

const strip = s => String(s).toLowerCase().replace(/\s*\([^()]*\)/g, '').replace(/\s+\+?\d.*$/, '').replace(/^(a|an|one|two|any)\s+/, '').trim()
const singular = s => s.replace(/ies$/, 'y').replace(/(sses)$/, 'ss').replace(/s$/, '')

// (the bodies of monsters, their mounts and crews: their attacks come from the creature's profile — Giant Attacks, Monster
// attacks, a crew's weapon — not from a weapon kit, so no kit entry is expected for them)
const BODY = /claw|club|sting|roar|bite|limb|tail|vomit|gob$|death's head|eagle-eye|^whip$/

test('every weapon a unit or character may buy or tick arms it', () => {
  setCurrentGame({ units: [], sides: [{}, {}], active: 0, round: 1, log: [], listeners: new Set(), effects: [], terrain: [], rng: () => 0.5 })
  const bad = []; let n = 0
  for (const army of PLAYABLE) for (const e of armyEntries(army)) {
    const picks = [];
    (e.equipment || []).forEach((c, j) => picks.push(['equipment', c.name, s => { s.equipment = j }]));
    // (an option that is a number of models' own weapon — Motley Crew — is a kit: kitTwin gives the unit as those models see it)
    ;(e.options || []).forEach((c, j) => picks.push([c.stackable ? 'kit' : 'option', c.name, s => { if (c.stackable) { s.count = Math.max(s.count || 1, 4); s.counts = { ...(s.counts || {}), [j]: 2 } } else s.options = [...new Set([...(s.options || []), j])] }]))
    for (const [kind, name, set] of picks) {
      const key = singular(strip(name))
      const known = profileFor(strip(name)) || profileFor(key) || profileFor(`${key} combat`)
      if (!known || /^(hand weapon|shield|light armour|heavy armour)$/.test(key) || BODY.test(key)) continue
      let u
      try { const s = newUnit(e); set(s); u = fieldUnit(army, s, 0); equip(u) } catch (err) { bad.push(`${army} ${e.name}: ${kind} "${name}" ERR ${err.message}`); continue }
      n++
      const seen = kind === 'kit' ? kitTwin(u, name) : u
      const have = [...(seen.kit.melee || []), ...(seen.kit.ranged || [])].map(w => String(w.key || w.name).toLowerCase())
      const choices = (() => { try { return combatWeaponChoices(u, kind === 'kit' ? { kit: name } : {}).map(c => c.id) } catch { return [] } })()
      const pool = [...have, ...choices]
      if (pool.some(h => h.startsWith('magic:'))) continue // (a named magic weapon: always the one used)
      if (!pool.some(h => singular(h) === key || h.includes(key) || key.includes(singular(h)))) bad.push(`${army} ${e.name}: ${kind} "${name}" -> kit [${have.join(', ')}] fights with [${choices.join(', ')}]`)
    }
  }
  assert.ok(n > 300, `${n} weapon choices checked`)
  assert.deepEqual(bad, [])
})
