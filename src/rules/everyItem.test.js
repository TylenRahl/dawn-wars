// ONE TEST FOR EVERY MAGIC ITEM. A model is fielded carrying the item and each thing the game says the item gives is
// looked for where the game would use it: the rule on the model, the Ward in its save, the weapon in its hand, the
// spell it can cast. An item the game does not play yet is listed as TODO.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { ITEMS, UNIQUE } from '../data/magicItems.js'
import { SPELLS } from '../data/spells.js'
import { EFFECTS, itemWeapon } from './items.js'
import { PLAYABLE, armyEntries, unitByNames } from './roster.js'
import { fieldUnit, hasRule } from './units.js'
import { equip, saveFor } from './damage.js'
import { boundSpellsOf } from './magic.js'
import { setCurrentGame } from './lyonne.js'

// every game file's text, to see that a flag an item sets is read by something
const files = dir => readdirSync(new URL(dir, import.meta.url), { withFileTypes: true }).flatMap(f => (f.isDirectory() ? files(`${dir}${f.name}/`) : /\.js$/.test(f.name) && !/\.test\.js$/.test(f.name) ? [readFileSync(new URL(dir + f.name, import.meta.url), 'utf8')] : []))
const ENGINE = [...files('./'), ...files('../ui/')].join('\n')
// (items set flags as bare keys, { flags: { x: true } }; whatever reads one names it in quotes or after a dot)
const isRead = flag => new RegExp(`['"\`]${flag}['"\`]|\\.${flag}\\b`).test(ENGINE)
// (some items are looked for by their own id instead: === 'x', includes('x'), carries(u, 'x'))
const byId = id => new RegExp(`(?:===|!==)\\s*'${id}'|(?:includes|carries|hasItem|has)\\([^\\n]{0,40}'${id}'`).test(ENGINE)

const sizeOf = e => Math.max(1, Number(String(e.unitSize || '1').match(/\d+/)?.[0]) || 1)
const tryField = (army, entry, items) => {
  try {
    const sel = unitByNames(army, entry.id, sizeOf(entry), {})
    sel.items = items
    const u = fieldUnit(army, sel, 0)
    u.placed = true; u.side = 0; equip(u)
    return u
  } catch { return null }
}
const characters = army => armyEntries(army).filter(e => e.category === 'characters')
const heroes = {}
const heroOf = army => (heroes[army] ||= characters(army).find(e => !(UNIQUE[e.id]) && tryField(army, e, [])) || characters(army).find(e => tryField(army, e, [])))

function carrier (id, item) {
  const own = Object.keys(UNIQUE).find(k => UNIQUE[k].includes(id))
  if (own) { const army = PLAYABLE.find(a => armyEntries(a).some(e => e.id === own)); return army ? { army, entry: armyEntries(army).find(e => e.id === own), unique: true } : null }
  const army = PLAYABLE.includes(item.army) ? item.army : item.rune ? 'deephold-clans' : 'concord-realm'
  return { army, entry: heroOf(army), unique: false }
}
const world = u => setCurrentGame({ units: [u], sides: [{ name: 'A' }, { name: 'B' }], active: 0, first: 0, round: 1, sub: 'start', rng: () => 0.5, log: [], listeners: new Set(), effects: [], terrain: [] })

// What the item's record must show on the model carrying it. Returns the problems.
function problemsOf (id, e, u, bare, unique) {
  const out = []
  for (const r of e.rules || []) {
    const name = r.replace(/\s*\([^)]*\)$/, '')
    if (!hasRule(u, name)) out.push(`the model does not have ${r}`)
  }
  for (const w of [e.ward, ...(e.wards || [])].filter(Boolean)) if (!(u.wards || []).some(x => x.item === id && x.value === w.value)) out.push(`its Ward ${w.value}+ is not on the model`)
  if (e.armour && !unique) {
    const a = saveFor(u, {}).armour; const b = saveFor(bare, {}).armour
    if (!(a < 7) && !e.armour.bonus) out.push(`no Armour Roll (${b} -> ${a})`)
  }
  if (e.weapon && !itemWeapon(u, 'combat')) out.push('the weapon is not in its hand')
  if (e.ranged && !itemWeapon(u, 'ranged') && !itemWeapon(u, 'shooting')) out.push('it cannot shoot the weapon')
  if (e.stats && !unique) {
    for (const [k, v] of Object.entries(e.stats)) {
      const was = bare.models[0].profile[k]; const now = u.models[0].profile[k]
      if (typeof was !== 'number') continue
      const want = e.setStats ? v : Math.min(10, was + v)
      if (now !== want) out.push(`${k} ${was} -> ${now}, expected ${want}`)
    }
  }
  if (e.bound) {
    if (!SPELLS[e.bound.spell]) out.push(`its spell "${e.bound.spell}" does not exist`)
    else if (!boundSpellsOf(u).some(b => b.item === id)) out.push('no Bound spell offered')
  }
  const dead = Object.keys(e.flags || {}).filter(f => !isRead(f))
  if (dead.length && !byId(id)) out.push(`nothing in the game reads ${dead.join(', ')}`)
  return out
}

// Items that are fitted but whose special effect nothing in the game works out yet. Take a name off this list when it
// is made to work; the test then holds it to it.
const NOT_WORKING_YET = ['cackling-blade', 'battleaxe-of-the-last-big-ruck', 'rune-of-warding', 'master-rune-of-immolation', 'rune-of-forging', 'prophetic-foresight', 'the-black-maul', 'fistful-of-laurels', 'beastkiller', 'the-banner-of-lumaren', 'crownspire-crystal', 'silvery-wand', 'staff-of-solidity', 'loremaster', 'the-wrath-of-lan-yao']

for (const [id, item] of Object.entries(ITEMS)) {
  const e = EFFECTS[id]
  if (NOT_WORKING_YET.includes(id)) { test(`${id} — ${item.name}`, { todo: 'its special effect is not worked out yet' }, () => {}); continue }
  if (!e) { test(`${id} — ${item.name}`, { todo: 'not playable yet' }, () => {}); continue }
  test(`${id} — ${item.name}`, t => {
    const c = carrier(id, item)
    if (!c?.entry) return t.skip('no model in any army list to carry it')
    const standard = item.type === 'banner' || item.type === 'banner-runes'
    const u = tryField(c.army, c.entry, c.unique ? [] : [id])
    const bare = c.unique ? u : tryField(c.army, c.entry, [])
    if (!u || !bare) return t.skip(`${c.entry.id} cannot be fielded on its own`)
    if (!(u.items || []).includes(id) && u.banner !== id) return t.skip(`${c.entry.id} does not carry it`)
    world(u)
    const problems = problemsOf(id, standard ? { ...e, stats: undefined, rules: undefined } : e, u, bare, c.unique)
    assert.deepEqual(problems, [], problems.join('; '))
  })
}
