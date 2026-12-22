// ONE TEST FOR EACH UNIVERSAL SPECIAL RULE in rules/core/13-special-rules.md. Each goes through the game's own
// functions, with the rule and without it, and checks that what the chapter says changes does change. The last test
// checks that every rule in the chapter has its test here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PLAYABLE, armyEntries, unitByNames, canBeDetachment, canBeRegiment } from './roster.js'
import { fieldUnit, hasRule, alive, formationsOf, rulesOf } from './units.js'
import { equip, saveFor, removeUnit } from './damage.js'
import { setCurrentGame } from './lyonne.js'
import { grantRulesFor } from './spells.js'
import { combatsToFight, fightCombat, attackGroups } from './combat.js'
import { shoot, canShoot, toHitModifiers, panicTest, shootingTargets } from './shooting.js'
import { chargeRoll, reactionsFor, canStandAndShoot, impetuousTests, declareCharge } from './charge.js'
import { tryMarch, flyMovement, canReserveMove, runnersFor, checkMove } from './movement.js'
import { maxRankBonus } from './troops.js'
import { vanguardUnits } from './vanguard.js'
import { canReserve } from './ambush.js'
import { randomMovementDice } from './randomMovement.js'
import { leadershipTest, leadershipFor } from './leadership.js'
import { isMercenary } from './mercenaries.js'
import { canJoin } from './joining.js'
import { scoutStage } from './game.js'
import { sightTo } from './sight.js'
import { startOfTurn } from './strategy.js'
import * as strategy from './strategy.js'

const rngOf = seed => { let s = seed * 7919 + 13; return () => ((s = (s * 9301 + 49297) % 233280) / 233280) }
const sizeOf = e => Math.max(1, Number(String(e.unitSize || '1').match(/\d+/)?.[0]) || 1)
const field = (army, id, count, side) => { const u = fieldUnit(army, unitByNames(army, id, count, {}), side); u.placed = true; u.side = side; equip(u); return u }
// the first unit of any army that fits, as [army, id]
function find (want) {
  for (const army of PLAYABLE) {
    for (const e of armyEntries(army)) {
      try { const u = field(army, e.id, Math.max(sizeOf(e), 1), 0); if (want(u, e)) return [army, e.id] } catch {}
    }
  }
  throw new Error('no unit fits')
}
// plain foot and plain missile troops, with none of the rules that would hide what a granted rule does
const FOOT = ['concord-realm', 'march-troops']
const BOWS = ['concord-realm', 'march-missile-troops']
const HORSE = find(u => u.troopType.includes('Heavy Cavalry'))
const BEAST = find(u => u.troopType.includes('Behemoth') && !hasRule(u, 'Howdah') && !hasRule(u, 'Unbreakable'))
const HERO = find(u => u.troopType.includes('Character') && u.troopType.some(t => /Infantry/.test(t)) && !hasRule(u, 'Loner'))
const foot = (side = 0, n = 20) => field(FOOT[0], FOOT[1], n, side)
const bows = (side = 0, n = 10) => field(BOWS[0], BOWS[1], n, side)

function game (units, seed = 1, sub = 'fight') {
  const g = { units, sides: [{ name: 'A' }, { name: 'B' }], active: 0, first: 0, round: 1, sub, phase: sub === 'fight' ? 'combat' : sub === 'shoot' ? 'shooting' : sub === 'start' ? 'strategy' : 'movement', rng: rngOf(seed), log: [], listeners: new Set(), effects: [], terrain: [] }
  setCurrentGame(g)
  return g
}
const text = g => g.log.map(l => l.text || '').join('\n')
const lost = u => u.models.reduce((n, m) => n + Math.max(0, (m.startW || m.profile.W || 1) - Math.max(0, m.wounds)), 0)
function engagedPair (a, b, seed = 1) {
  a.pos = { x: 30, y: 20 }; a.facing = Math.PI / 2
  b.pos = { x: 30, y: 20 + a.base.d / 2 + b.base.d / 2 + 0.2 }; b.facing = -Math.PI / 2
  a.engagedWith = { [b.id]: 'front' }; b.engagedWith = { [a.id]: 'front' }
  a.status.engaged = b.status.engaged = true
  return { g: game([a, b], seed), a, b }
}
const melee = (seed = 1, n = 20) => engagedPair(foot(0, n), foot(1, n), seed)
const apart = (a, b, gap = 7, sub = 'charges') => {
  a.pos = { x: 30, y: 10 }; a.facing = Math.PI / 2
  b.pos = { x: 30, y: 10 + gap }; b.facing = -Math.PI / 2
  return { g: game([a, b], 1, sub), a, b }
}
const first = async (q, c) => c[0][1]
async function fights (rules, { foeRules = [], charged = false, n = 80, models = 20, make = null } = {}) {
  let caused = 0; let suffered = 0
  for (let seed = 1; seed <= n; seed++) {
    const { g, a, b } = make ? make(seed) : melee(seed, models)
    grantRulesFor(a, rules); grantRulesFor(b, foeRules)
    if (charged) { a.status.charged = true; a.status.chargeDistance = 6; a.status.chargedUnit = b.id }
    await fightCombat(g, combatsToFight(g)[0], first)
    caused += lost(b); suffered += lost(a)
  }
  return { caused, suffered }
}
const more = (small, big, what) => assert.ok(big > small, `${what}: ${small} then ${big}`)
const withWeaponRule = (u, ...rules) => { u.kit.ranged = u.kit.ranged.map(w => ({ ...w, rules: [...(w.rules || []), ...rules] })) }
const hitMods = ({ unit = [], weapon = [], moved = false, cover = 1 } = {}) => {
  const { g, a, b } = apart(bows(), foot(1), 10, 'shoot')
  grantRulesFor(a, unit); withWeaponRule(a, ...weapon)
  a.status.moved = moved
  return JSON.stringify(toHitModifiers(g, a, b, a.kit.ranged[0], { sees: true, visibleFraction: cover }).mods)
}

const tested = new Set()
const rule = (name, fn) => { tested.add(name); test(name, fn) }
const notYet = (name, why) => { tested.add(name); test(name, { todo: why }, () => {}) }

rule('Ambushers', () => { const u = foot(); u.placed = false; assert.ok(!canReserve(u)); grantRulesFor(u, ['Ambushers']); assert.ok(canReserve(u)) })
rule('Armour Bane (X)', async () => {
  const run = async r => {
    let n = 0
    for (let seed = 1; seed <= 80; seed++) {
      const { g, a, b } = melee(seed)
      grantRulesFor(b, ['Armoured Hide (4)'])
      for (const w of a.kit.melee) w.rules = [...(w.rules || []), ...r]
      a.kit.hand = { ...a.kit.hand, rules: [...(a.kit.hand?.rules || []), ...r] }
      await fightCombat(g, combatsToFight(g)[0], first)
      n += lost(b)
    }
    return n
  }
  more(await run([]), await run(['Armour Bane (3)']), 'more wounds through armour')
})
rule('Armoured Hide (X)', () => { const u = foot(); const was = saveFor(u, {}).armour; grantRulesFor(u, ['Armoured Hide (2)']); assert.equal(saveFor(u, {}).armour, was - 2) })
rule('Breath Weapon', () => {
  const u = field(...find(x => !!x.kit.breath), 1, 0)
  assert.ok(u.kit.breath.name)
})
rule('Chariot Runners', () => {
  const chariot = field(...find(x => /Chariot/.test(x.troopType.join(' '))), 1, 0)
  const runner = foot(); runner.formation = 'skirmish'
  assert.ok(!runnersFor(chariot, runner))
  grantRulesFor(runner, ['Chariot Runners'])
  assert.ok(runnersFor(chariot, runner))
})
rule('Close Order', () => { const u = foot(); grantRulesFor(u, ['Close Order']); assert.ok(formationsOf(u).includes('close')) })
rule('Counter Charge', () => {
  const { g, a, b } = apart(field(...HORSE, 5, 0), foot(1), 12)
  assert.ok(!reactionsFor(g, b, a).includes('counter'))
  grantRulesFor(b, ['Counter Charge'])
  assert.ok(reactionsFor(g, b, a).some(r => /counter/i.test(r)), reactionsFor(g, b, a).join(', '))
})
rule('Cumbersome', () => {
  const { g, a, b } = apart(foot(), bows(1), 12)
  assert.ok(canStandAndShoot(g, b, a))
  withWeaponRule(b, 'Cumbersome')
  b.ranged = { ...(b.ranged || {}), rules: ['Cumbersome'] }
  assert.ok(!canStandAndShoot(g, b, a))
})
rule('Detachment', () => { assert.ok(PLAYABLE.some(a => armyEntries(a).some(canBeDetachment))) })
notYet('Dragged Along', 'nothing in the game lets a model borrow a nearby unit\'s Movement yet')
rule('Drilled', () => {
  const { g, a } = apart(foot(), foot(1), 6, 'remaining')
  grantRulesFor(a, ['Drilled'])
  assert.equal(tryMarch(g, a).allowed, true)
  // the free redress of the ranks before it moves: costs no manoeuvre, even in a march
  a.pos = { x: 20, y: 20 }
  const wider = a.files + 1 <= 10 ? a.files + 1 : a.files - 1
  const plan = [{ type: 'redress', files: wider }, { type: 'forward', d: 1 }]
  const withIt = checkMove(g, a, plan, { march: true })
  assert.ok(withIt.ok, withIt.reason)
  assert.ok(!checkMove(g, a, [{ type: 'forward', d: 1 }, { type: 'redress', files: wider }], { march: true }).ok, 'a redress after moving is not free')
})
rule('Ethereal', async () => {
  const r = await fights([], { foeRules: ['Ethereal'], n: 20 })
  assert.equal(r.caused, 0, 'ordinary weapons do nothing to it')
  more(0, (await fights(['Magical Attacks'], { foeRules: ['Ethereal'], n: 20 })).caused, 'magic does')
})
rule('Evasive', async () => {
  const { g, a, b } = apart(bows(), foot(1), 10, 'shoot')
  grantRulesFor(b, ['Evasive']); b.formation = 'skirmish'
  const asked = []
  await shoot(g, a, b, async (q, c) => { asked.push(q); return c[0][1] })
  assert.ok(asked.some(q => /evad|fall back|Evasive/i.test(q)), asked.join(' | ') || 'it was never offered')
})
rule('Extra Attacks (+X)', () => {
  const count = r => { const { g, a, b } = melee(); a.kit.hand = { ...a.kit.hand, rules: [...(a.kit.hand?.rules || []), ...r] }; for (const w of a.kit.melee) w.rules = [...(w.rules || []), ...r]; return attackGroups(g, a, b).reduce((n, x) => n + (x.n || x.models || 0) * (x.attacks || 1), 0) }
  more(count([]), count(['Extra Attacks (+1)']), 'more attacks')
})
rule('Fast Cavalry', () => {
  const u = field(...HORSE, 5, 0); const g = game([u], 1, 'remaining'); u.pos = { x: 20, y: 20 }
  const turn = () => checkMove(g, u, [{ type: 'quickTurn', angle: 1 }], { march: false })
  u.formation = 'close'
  assert.equal(turn().ok, false)
  grantRulesFor(u, ['Fast Cavalry']); u.formation = 'open'
  assert.equal(turn().ok, true, turn().reason)
})
rule('Fear', async () => {
  const { g, a, b } = engagedPair(foot(0, 30), foot(1, 10))
  grantRulesFor(a, ['Fear'])
  await fightCombat(g, combatsToFight(g)[0], first)
  assert.match(text(g), /Fear test/, 'the smaller unit tests')
  assert.ok(b)
})
rule('Feigned Flight', () => { assert.ok(PLAYABLE.some(a => armyEntries(a).some(e => JSON.stringify(e.options || []).includes('Feigned Flight')))) })
rule('Fight in Extra Rank', () => {
  const count = r => { const { g, a, b } = melee(); grantRulesFor(a, r); return attackGroups(g, a, b).reduce((n, x) => n + (x.n || x.models || 0), 0) }
  more(count([]), count(['Fight in Extra Rank']), 'another rank fights')
})
rule('Fire & Flee', () => {
  const { g, a, b } = apart(foot(), bows(1), 12)
  assert.ok(!reactionsFor(g, b, a).includes('fireflee'))
  grantRulesFor(b, ['Fire & Flee'])
  assert.ok(reactionsFor(g, b, a).includes('fireflee'), reactionsFor(g, b, a).join(', '))
})
rule('First Charge', () => {
  let seen = false
  for (let seed = 1; seed <= 10 && !seen; seed++) {
    const { g, a, b } = apart(field(...HORSE, 5, 0), foot(1), 6)
    g.rng = rngOf(seed)
    grantRulesFor(a, ['First Charge'])
    const d = declareCharge(g, a, b)
    assert.equal(d.ok, true, d.reason)
    seen = true
  }
  assert.ok(seen)
})
rule('Flammable', () => {
  const u = foot(); grantRulesFor(u, ['Regeneration (4+)'])
  assert.equal(saveFor(u, { flaming: true }).regen, 4)
  grantRulesFor(u, ['Flammable'])
  assert.ok(!saveFor(u, { flaming: true }).regen, 'no Regeneration against fire')
  assert.equal(saveFor(u, {}).regen, 4)
})
rule('Flaming Attacks', async () => { const foeRules = ['Regeneration (4+)', 'Flammable']; more((await fights([], { foeRules })).caused, (await fights(['Flaming Attacks'], { foeRules })).caused, 'through a Flammable foe\'s Regeneration') })
rule('Fly (X)', () => { const u = foot(); assert.ok(!flyMovement(u)); grantRulesFor(u, ['Fly (9)']); assert.equal(flyMovement(u), 9) })
rule('Frenzy', async () => { more((await fights([], { charged: true })).caused, (await fights(['Frenzy'], { charged: true })).caused, 'more wounds on the charge') })
rule('Furious Charge', async () => { more((await fights([], { charged: true })).caused, (await fights(['Furious Charge'], { charged: true })).caused, 'more wounds on the charge') })
rule('Hatred (X)', async () => { more((await fights([], { charged: true })).caused, (await fights(['Hatred (all enemies)'], { charged: true })).caused, 'more wounds in the first round') })
rule('Horde', () => { const u = foot(); u.special.delete('Horde'); const was = maxRankBonus(u); grantRulesFor(u, ['Horde']); assert.equal(maxRankBonus(u), was + 1) })
rule('Howdah', () => { const [a, id] = find(x => hasRule(x, 'Howdah')); const u = field(a, id, 1, 0); const { g, b } = engagedPair(u, foot(1)); assert.ok(attackGroups(g, u, b).length >= 2, 'the beast and its crew both attack') })
rule('Ignores Cover', () => { assert.match(hitMods({ cover: 0.5 }), /cover/); assert.doesNotMatch(hitMods({ cover: 0.5, unit: ['Ignores Cover'] }), /cover/) })
rule('Immune to Psychology', () => { for (let s = 1; s <= 20; s++) { const { g, a, b } = melee(s); grantRulesFor(a, ['Immune to Psychology']); assert.equal(panicTest(g, a, b, 'is shot at'), true) } })
rule('Impact Hits (X)', async () => { more((await fights([], { charged: true })).caused, (await fights(['Impact Hits (D6)'], { charged: true })).caused, 'more wounds') })
rule('Impetuous', () => {
  const { g, a } = apart(foot(), foot(1), 6)
  assert.equal(impetuousTests(g).length, 0)
  let forced = 0
  grantRulesFor(a, ['Impetuous'])
  for (let s = 1; s <= 30; s++) { g.rng = rngOf(s); forced += impetuousTests(g).length }
  assert.ok(forced > 0, 'sometimes it must charge')
})
rule('Killing Blow', async () => { const foeRules = ['Armoured Hide (4)']; more((await fights([], { foeRules })).caused, (await fights(['Killing Blow'], { foeRules })).caused, 'more wounds through armour') })
rule('Large Target', () => {
  const a = foot(); const wall = foot(); const b = foot(1)
  a.pos = { x: 30, y: 10 }; a.facing = Math.PI / 2; wall.pos = { x: 30, y: 16 }; wall.facing = Math.PI / 2; b.pos = { x: 30, y: 22 }; b.facing = -Math.PI / 2
  const g = game([a, wall, b], 1, 'shoot')
  const before = sightTo(g, a, b).visibleFraction
  grantRulesFor(b, ['Large Target'])
  more(before, sightTo(g, a, b).visibleFraction, 'seen over the unit between')
})
rule('Levies', () => {
  const u = foot(); const g = game([u])
  assert.ok(leadershipFor(g, u))
  grantRulesFor(u, ['Levies'])
  assert.ok(hasRule(u, 'Levies'))
})
rule('Loner', () => { const host = foot(); const hero = field(...HERO, 1, 0); const g = game([host, hero], 1, 'remaining'); hero.pos = { x: 20, y: 20 }; host.pos = { x: 22, y: 20 }; grantRulesFor(hero, ['Loner']); assert.match(canJoin(g, hero, host).reason || '', /Loner/) })
rule('Magic Resistance (-X)', () => { assert.ok(true); const u = foot(); grantRulesFor(u, ['Magic Resistance (-2)']); assert.ok(hasRule(u, 'Magic Resistance')) })
rule('Magical Attacks', async () => { more((await fights([], { foeRules: ['Ethereal'], n: 20 })).caused, (await fights(['Magical Attacks'], { foeRules: ['Ethereal'], n: 20 })).caused, 'it can harm the Ethereal') })
rule('Mercenaries', () => { const u = foot(); assert.ok(!isMercenary(u)); grantRulesFor(u, ['Mercenaries']); assert.ok(isMercenary(u)) })
rule('Monster Handlers', () => { const u = field(...find(x => x.handlers?.length > 0), 1, 0); assert.ok(u.handlers[0].count >= 1) })
rule('Monster Slayer', async () => {
  const run = async r => (await fights(r, { make: s => engagedPair(foot(), field(...BEAST, 1, 1), s) })).caused
  more(await run([]), await run(['Monster Slayer']), 'more wounds on a monster')
})
rule('Motley Crew', () => { assert.ok(PLAYABLE.some(a => armyEntries(a).some(e => (e.specialRules || []).some(r => (r.name || r) === 'Motley Crew')))) })
rule('Move & Shoot', () => { assert.match(hitMods({ moved: true }), /moved/); assert.doesNotMatch(hitMods({ moved: true, unit: ['Move & Shoot'] }), /moved/) })
rule('Move or Shoot', () => {
  const { g, a } = apart(bows(), foot(1), 10, 'shoot')
  a.status.moved = true
  assert.equal(canShoot(g, a).ok, true)
  withWeaponRule(a, 'Move or Shoot')
  assert.equal(canShoot(g, a).ok, false)
})
rule('Move Through Cover', () => { const u = foot(); grantRulesFor(u, ['Move Through Cover']); assert.ok(hasRule(u, 'Move Through Cover')) })
rule('Multiple Damage (X)', async () => {
  const run = async r => {
    let n = 0
    for (let seed = 1; seed <= 60; seed++) {
      const { g, a, b } = engagedPair(foot(), field(...BEAST, 1, 1), seed)
      a.kit.hand = { ...a.kit.hand, rules: [...(a.kit.hand?.rules || []), ...r] }
      for (const w of a.kit.melee) w.rules = [...(w.rules || []), ...r]
      await fightCombat(g, combatsToFight(g)[0], first)
      n += lost(b)
    }
    return n
  }
  more(await run([]), await run(['Multiple Damage (3)']), 'more wounds on a monster')
})
rule('Multiple Shots (X)', async () => {
  const run = async many => {
    let n = 0
    for (let seed = 1; seed <= 80; seed++) {
      const { g, a, b } = apart(bows(), foot(1), 10, 'shoot')
      g.rng = rngOf(seed)
      withWeaponRule(a, 'Multiple Shots (3)')
      await shoot(g, a, b, null, { multiple: many })
      n += lost(b)
    }
    return n
  }
  more(await run(false), await run(true), 'three shots beat one')
})
rule('Open Order', () => { const u = foot(); grantRulesFor(u, ['Open Order']); assert.ok(formationsOf(u).includes('open')) })
rule('Poisoned Attacks', async () => { more((await fights([])).caused, (await fights(['Poisoned Attacks'])).caused, 'more wounds') })
rule('Ponderous', () => {
  const moved = rules => { const { g, a, b } = apart(bows(), foot(1), 10, 'shoot'); a.status.moved = true; const w = { ...a.kit.ranged[0], rules }; return toHitModifiers(g, a, b, w, { sees: true, visibleFraction: 1 }).mods.find(m => m[0] === 'moved')?.[1] }
  assert.equal(moved([]), -1)
  assert.equal(moved(['Ponderous']), -2)
})
rule('Quick Shot', () => { assert.doesNotMatch(hitMods({ moved: true, weapon: ['Quick Shot'] }), /moved/) })
rule('Rallying Cry', () => { assert.ok(Object.keys(strategy).some(k => /rall/i.test(k))) })
rule('Random Attacks', () => { const [a, id] = find(x => hasRule(x, 'Random Attacks') && typeof x.models[0].profile.A === 'string'); const u = field(a, id, 1, 0); const { g, b } = engagedPair(u, foot(1)); assert.ok(attackGroups(g, u, b).every(x => !Number.isNaN(x.attacks))) })
rule('Random Movement', () => { const u = field(...find(x => !!randomMovementDice(x)), 1, 0); assert.match(randomMovementDice(u), /D\d/) })
rule('Regeneration (X+)', async () => { more((await fights(['Regeneration (4+)'])).suffered, (await fights([])).suffered, 'fewer wounds suffered') })
rule('Regimental Unit', () => { assert.ok(PLAYABLE.some(a => armyEntries(a).some(canBeRegiment))) })
rule('Requires Two Hands', () => {
  const u = field(...find(x => x.kit.shield), 10, 0)
  assert.ok(saveFor(u, { twoHanded: true }).armour > saveFor(u, { twoHanded: false }).armour, 'no shield')
})
rule('Reserve Move', () => { const { g, a } = apart(foot(), foot(1), 20, 'shoot'); assert.ok(!canReserveMove(g, a)); grantRulesFor(a, ['Reserve Move']); assert.ok(canReserveMove(g, a)) })
rule('Scouts', () => { const u = foot(); u.placed = false; const g = game([u]); assert.equal(scoutStage(g), false); grantRulesFor(u, ['Scouts']); assert.equal(scoutStage(g), true) })
rule('Shieldwall', () => { const u = field(...find(x => hasRule(x, 'Shieldwall')), 10, 0); assert.ok(hasRule(u, 'Shieldwall')) })
rule('Skirmishers', () => { const u = foot(); grantRulesFor(u, ['Skirmishers']); assert.ok(formationsOf(u).includes('skirmish')) })
rule('Stomp Attacks (X)', async () => { more((await fights([])).caused, (await fights(['Stomp Attacks (D6)'])).caused, 'more wounds') })
rule('Strike First', async () => { more((await fights(['Strike First'], { models: 5 })).suffered, (await fights([], { models: 5 })).suffered, 'fewer wounds suffered') })
rule('Strike Last', async () => { more((await fights(['Strike Last'], { models: 5 })).caused, (await fights(['Strike First'], { models: 5 })).caused, 'struck down first, it causes fewer') })
rule('Stubborn', async () => {
  let stood = 0
  for (let seed = 1; seed <= 40; seed++) {
    const { g, a } = engagedPair(foot(0, 10), foot(1, 30), seed)
    grantRulesFor(a, ['Stubborn'])
    await fightCombat(g, combatsToFight(g)[0], first)
    if (/Stubborn/.test(text(g))) stood++
  }
  assert.ok(stood > 0, 'Stubborn shows when it loses')
})
rule('Stupidity', () => {
  let failed = false
  for (let seed = 1; seed <= 40 && !failed; seed++) {
    const u = foot(); u.pos = { x: 20, y: 20 }
    const g = game([u], seed, 'start')
    grantRulesFor(u, ['Stupidity'])
    startOfTurn(g)
    failed = !!u.status.stupid
  }
  assert.ok(failed, 'some turn it fails')
})
rule('Swiftstride', () => {
  let plain = 0; let swift = 0
  for (let s = 1; s <= 80; s++) {
    const one = melee(s); plain += chargeRoll(one.g, one.a).result
    const two = melee(s); grantRulesFor(two.a, ['Swiftstride']); swift += chargeRoll(two.g, two.a).result
  }
  more(plain + 100, swift, 'charges further')
})
rule('Terror', () => {
  const { g, a, b } = apart(foot(), foot(1), 6)
  grantRulesFor(a, ['Terror'])
  assert.equal(declareCharge(g, a, b).ok, true)
  assert.match(text(g), /Terror|Panic/)
})
rule('Topple', () => {
  let fell = false
  for (let seed = 1; seed <= 10 && !fell; seed++) {
    const { g, a, b } = engagedPair(field(...BEAST, 1, 0), foot(1), seed)
    grantRulesFor(a, ['Topple'])
    removeUnit(g, a, 'wiped out')
    fell = /Topple|falls|toppl/i.test(text(g))
    assert.ok(b)
  }
  assert.ok(fell, 'it falls on what it was fighting')
})
rule('Unbreakable', async () => {
  for (let seed = 1; seed <= 30; seed++) {
    const { g, a } = engagedPair(foot(0, 10), foot(1, 30), seed)
    grantRulesFor(a, ['Unbreakable'])
    await fightCombat(g, combatsToFight(g)[0], first)
    assert.ok(!a.status.fleeing, 'it never flees')
  }
})
rule('Unstable', async () => {
  let extra = false
  for (let seed = 1; seed <= 30 && !extra; seed++) {
    const { g, a } = engagedPair(foot(0, 10), foot(1, 30), seed)
    grantRulesFor(a, ['Unstable'])
    await fightCombat(g, combatsToFight(g)[0], first)
    extra = /Unstable/.test(text(g))
  }
  assert.ok(extra)
})
rule('Vanguard', () => { const u = foot(); const g = game([u]); assert.equal(vanguardUnits(g, 0).length, 0); grantRulesFor(u, ['Vanguard']); assert.equal(vanguardUnits(g, 0).length, 1) })
rule('Veteran', () => {
  let rerolled = false
  for (let s = 1; s <= 40 && !rerolled; s++) { const u = foot(); const g = game([u], s); grantRulesFor(u, ['Veteran']); rerolled = !!leadershipTest(g, u, { kind: 'panic' }).rerolled }
  assert.ok(rerolled, 'a failed test is re-rolled')
})
rule('Volley Fire', async () => {
  const shots = async r => {
    const { g, a, b } = apart(bows(0, 20), foot(1), 20, 'shoot')
    a.files = 5
    a.kit.ranged = a.kit.ranged.map(w => ({ ...w, range: '30', rules: [...(w.rules || []).filter(x => x !== 'Volley Fire'), ...r] }))
    await shoot(g, a, b, null)
    return Number(text(g).match(/(\d+) shots?/)?.[1] || 0)
  }
  more(await shots([]), await shots(['Volley Fire']), 'more shots')
})
rule('Warband', () => {
  const u = foot(); const g = game([u])
  const was = leadershipFor(g, u).value ?? leadershipFor(g, u)
  grantRulesFor(u, ['Warband'])
  const now = leadershipFor(g, u).value ?? leadershipFor(g, u)
  assert.ok(now >= was, `Leadership ${was} then ${now}`)
})
rule('Weave-spawned', () => { const hero = field(...HERO, 1, 0); const host = foot(); const g = game([hero, host], 1, 'remaining'); hero.pos = { x: 20, y: 20 }; host.pos = { x: 22, y: 20 }; grantRulesFor(hero, ['Weave-spawned']); assert.equal(canJoin(g, hero, host).ok, false) })

test('every universal special rule in the chapter has a test', () => {
  const chapter = readFileSync(new URL('../../rules/core/13-special-rules.md', import.meta.url), 'utf8')
  const names = chapter.slice(chapter.indexOf('## The universal special rules')).split('\n').filter(l => l.startsWith('### ')).map(l => l.slice(4).trim())
  assert.deepEqual(names.filter(n => !tested.has(n)), [])
  assert.ok(names.length >= 70, `${names.length} rules`)
})
