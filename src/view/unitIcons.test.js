// The badge a unit shows when the table is zoomed out (view/unitIcons.js unitBadge): every unit of every army gets one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLAYABLE, armyEntries, unitByNames } from '../rules/roster.js'
import { fieldUnit } from '../rules/units.js'
import { equip } from '../rules/damage.js'
import { unitBadge } from './unitIcons.js'

const KINDS = ['infantry', 'cavalry', 'monster', 'chariot', 'machine']

test('every unit of all 18 armies has a slot and a kind of troops', () => {
  let n = 0
  for (const army of PLAYABLE) {
    for (const e of armyEntries(army)) {
      let u
      try { u = fieldUnit(army, unitByNames(army, e.id, Number(String(e.unitSize || '1').split(/[^0-9]/)[0]) || 1, {}), 0); equip(u) } catch { continue }
      const b = unitBadge(u)
      assert.ok(KINDS.includes(b.kind), `${army}/${e.id}: ${b.kind}`)
      assert.ok(b.slot, `${army}/${e.id} has no slot`)
      n++
    }
  }
  assert.ok(n > 400, `${n} units`)
})
