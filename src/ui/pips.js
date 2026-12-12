// THE ACTION PIPS ON THE BATTLE TABLE. Exports createPips(), used by ui/battle.js.
//
// The shared pips (src/shared/actionPips.js) drawn over this table. Each pip is a button the side panel already has —
// same label, same handler — moved to the thing it acts on. This file decides nothing and checks nothing: phases.js
// built the buttons and the modes, and a pip only presses one.
//
//   Deployment, a character in hand: a gold Join pip over each unit it may be put with (battle.js deployMode).
//   Vanguard moves: a Vanguard move and a Stay pip over each unit that may still make one (phases.js vanguardStage).
//   Every other unit of yours with something left to do: a small quiet pip naming what.
//   Selected unit, your turn: Charge, Move, March, Reform, Fly, Join, Shoot over the unit; greyed when the side panel's is.
//   Choosing a charge target: a Charge pip over every unit it may charge, with the side and the chance to arrive.
//   Shooting phase, a unit selected that shoots one way: a Shoot pip over each target at once, saying what it needs.
//   A Wizard with spells to cast now: a Cast pip; pressing it spreads its spells on a wheel round it.
//   Moving and reforming: the steps over the ghost. Combat phase: a Fight pip over each combat still to fight.
// The side panel keeps every button: the pips are an addition, never the only way. Space hides and shows them.
import { createActionPips } from '../shared/actionPips.js'
import { corners, centre, width, depth } from '../rules/units.js'
import { extraOn } from '../shared/options.js'
import { combatsToFight } from '../rules/combat.js'
import { quickShootPips, actionsFor } from './phases.js'

// The side panel buttons that become pips over the unit: their label's start, and the pip's word.
const UNIT_PIPS = [
  [/^Charge…/, 'Charge'],
  [/^Move…/, 'Move'],
  [/^March…/, 'March'],
  [/^Reform…/, 'Reform'],
  [/^Fly…/, 'Fly'],
  [/^Fly, marching…/, 'Fly (march)'],
  [/^Join a unit…/, 'Join'],
  [/^Shoot…/, 'Shoot'],
  [/^Shoot: (.+)…/, m => `Shoot: ${m[1]}`]
]

// where a pip stands: over the unit's middle, on its top edge as the table is seen
const over = u => ({ x: centre(u).x, y: Math.min(...corners(u).map(p => p.y)) })

export function createPips (ui, { host, canvas, toScreen, onShown = () => {} }) {
  const pips = createActionPips({
    host,
    canvas,
    onShown,
    toScreen: (x, y) => toScreen({ x, y }),
    screens: ['menu', 'lists', 'setup', 'help']
  })

  let destroyed = false
  function render () {
    if (destroyed || ui.dead) return
    const game = ui.game
    // nothing to press while the rules are busy (a charge being answered, a combat being fought)
    if (game.phase === 'over' || ui.busy || ui.fighting) { pips.set([]); return }
    // deployment: the Join pips of a character being placed (ui/battle.js), or the Vanguard moves after it (phases.js)
    if (game.phase === 'deploy') { pips.set((ui.mode ? (ui.mode.pips?.() || []) : (ui.vanguardPips || [])).map(p => ({ ...p, at: p.at ?? over(p.unit) }))); return }
    // a mode choosing a target offers its own pips (phases.js chargeMode, shootMode)
    if (ui.mode) {
      pips.set((ui.mode.pips?.() || []).map(p => ({ ...p, at: p.at ?? over(p.unit) })))
      return
    }
    const list = []
    // (the crosshair is also the pointer while the Shoot pips show at once, with no target-choosing mode: below)
    let aiming = false
    // A Cast pip over each Wizard of the side to act that has a spell to cast now (spells are cast in more than one
    // phase here); pressing it spreads its spells as pips on a wheel round it, and pressing one starts that cast
    if (extraOn('magicPips')) {
      for (const x of game.units) {
        if (!x.placed || x.status.removed || x.side !== game.active || x.status.joinedTo) continue
        const casts = actionsFor(ui, x).filter(([label]) => /(^|: )Cast /.test(label))
        if (!casts.length) continue
        const open = ui.spellWheel === x.id
        list.push({ key: `magic-${x.id}`, label: open ? 'Close' : `Cast · ${casts.filter(c => !c[2]).length}`, className: 'magic-pip', why: `${x.name}: ${casts.length} spell${casts.length === 1 ? '' : 's'} to cast. Press to ${open ? 'close the wheel' : 'choose one'}.`, at: over(x), onPress: () => { ui.spellWheel = open ? null : x.id; ui.renderPips?.() } })
        if (!open) continue
        const c0 = centre(x); const R = Math.max(4, (width(x) + depth(x)) / 4 + 2.5)
        casts.forEach(([label, fn, disabled], i) => {
          const a = -Math.PI / 2 + (2 * Math.PI * i) / casts.length
          list.push({ key: `spell-${x.id}-${i}`, label: label.replace(/^(.+: )?Cast /, '$1').replace(/ \(Bound.*?; /, ' (').trim(), className: 'spell-pip', state: disabled ? 'off' : undefined, why: label, at: { x: c0.x + Math.cos(a) * R, y: c0.y + Math.sin(a) * R }, onPress: disabled ? () => {} : () => { ui.spellWheel = null; fn() } })
        })
      }
    }
    if (game.sub === 'fight') {
      for (const c of combatsToFight(game)) {
        const action = (ui.actions || []).find(([label]) => label === `Fight: ${c.label}`)
        const u = c.units.find(x => x.side === game.active) || c.units[0]
        if (action && u) list.push({ key: `fight-${u.id}`, label: 'Fight', why: c.label, at: over(u), onPress: action[1] })
      }
    }
    const u = ui.selected
    if (u && u.placed && !u.status.removed && u.side === game.active) {
      // shooting: a Shoot pip over each target at once, saying what it needs to hit (phases.js quickShootPips)
      const quick = quickShootPips(ui, u).map(p => ({ ...p, at: p.at ?? over(p.unit) }))
      list.push(...quick)
      aiming = quick.length > 0
      for (const [label, fn, disabled] of ui.actions || []) {
        for (const [re, word] of UNIT_PIPS) {
          const m = label.match(re)
          if (!m) continue
          if (quick.length && /^Shoot/.test(label)) break
          const text = typeof word === 'function' ? word(m) : word
          list.push({
            key: `unit-${u.id}-${text}`,
            label: text,
            why: disabled ? `${label.replace('…', '')}: not possible for this unit now.` : label,
            at: over(u),
            state: disabled ? 'off' : undefined,
            onPress: disabled ? () => {} : fn
          })
          break
        }
      }
    }
    // EVERY OTHER UNIT THAT STILL HAS SOMETHING TO DO: a small quiet pip over it naming what it can do, e.g.
    // "Move · March · Charge"; pressing it selects the unit. Worked out from the same buttons the side panel would show.
    if (game.sub !== 'fight') {
      for (const x of game.units) {
        if (x === u || !x.placed || x.status.removed || x.side !== game.active || x.status.joinedTo) continue
        const words = []
        for (const [label, , disabled] of actionsFor(ui, x)) {
          if (disabled) continue
          const hit = UNIT_PIPS.find(([re]) => re.test(label))
          if (!hit) continue
          const w = typeof hit[1] === 'function' ? 'Shoot' : hit[1]
          if (!words.includes(w)) words.push(w)
        }
        if (words.length) list.push({ key: `ready-${x.id}`, label: words.join(' · '), className: 'ready-pip', why: `${x.name} can still: ${words.join(', ')}. Press to select it.`, at: over(x), onPress: () => ui.select(x) })
      }
    }
    document.getElementById('battle')?.classList.toggle('cur-cross', aiming)
    pips.set(list)
  }

  return { render, place: () => { if (!destroyed) pips.place() }, toggle: () => pips.toggleShown(), get shown () { return pips.shown } }
}
