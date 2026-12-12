// UNIT ICONS WHEN ZOOMED OUT. The table is too small to tell pictures apart when zoomed out, so each unit shows a
// badge: what it is in the army list (HQ, HERO, CORE, SPECIAL, RARE, MERC), a symbol for what kind of troops it is, and
// an arrow beside it when it can shoot. view/board.js draws it; the Options screen's Icons when zoomed out turns it off.
import { Container, Graphics, Text } from 'pixi.js'
import { findEntry } from '../rules/roster.js'

// under this many screen pixels to an inch, the badges replace the models
export const ICON_BELOW_PPI = 20

const SLOT = { core: 'CORE', special: 'SPECIAL', rare: 'RARE', mercenaries: 'MERC' }

// What a unit's badge says: { slot, kind: 'infantry' | 'cavalry' | 'monster' | 'chariot' | 'machine', ranged }. Pure.
export function unitBadge (u) {
  let entry = null
  try { entry = findEntry(u.army, u.entryId) } catch { entry = null }
  const types = (u.troopType || []).join(' ')
  const character = (u.troopType || []).some(t => /Character/.test(t))
  const slot = character ? (u.isGeneral ? 'HQ' : 'HERO') : SLOT[entry?.category] || ''
  const kind = /war machine/i.test(`${types} ${u.category}`) ? 'machine'
    : /chariot/i.test(`${types} ${u.category}`) ? 'chariot'
      : /^monster$|behemoth|monstrous creature/i.test(types) || u.category === 'monster' ? 'monster'
        : /cavalry|war beast/i.test(types) || u.category === 'cavalry' || u.mount ? 'cavalry'
          : /monstrous/i.test(types) ? 'monster' : 'infantry'
  const ranged = kind !== 'machine' && (u.kit?.ranged?.length || 0) > 0
  return { slot, kind, ranged }
}

const INK = 0xffffff
const line = (g, pts, w = 2) => { g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke({ width: w, color: INK, cap: 'round', join: 'round' }) }
// each symbol drawn in a box 16 wide and 16 high, centred on 0,0
const SYMBOLS = {
  // a sword
  infantry: g => { line(g, [-5, 6, 6, -7], 2.5); line(g, [-6, 1, 0, 7], 2) },
  // a horse's head
  cavalry: g => { g.poly([-6, 7, -5, -1, 0, -7, 1, -4, 7, 1, 5, 4, 0, 1, 2, 7]).fill(INK) },
  // three claw marks
  monster: g => { for (const x of [-5, 0, 5]) line(g, [x + 2, -7, x - 2, 7], 2.4) },
  // two wheels and a pole
  chariot: g => { g.circle(-4, 3, 3.6).stroke({ width: 2, color: INK }); g.circle(5, 3, 3.6).stroke({ width: 2, color: INK }); line(g, [-7, -5, 7, -5], 2); line(g, [0, -5, 0, 2], 2) },
  // a cannon: barrel and wheel
  machine: g => { line(g, [-3, 1, 7, -5], 4); g.circle(-3, 3, 4).stroke({ width: 2, color: INK }) },
  // an arrow
  ranged: g => { line(g, [-6, 6, 6, -6], 2); line(g, [0, -6, 6, -6, 6, 0], 2); line(g, [-7, 2, -3, 3, -2, 7], 1.6) }
}

// The badge as a Pixi container in SCREEN pixels, centred on 0,0 (the caller scales it by 1/ppi).
export function drawBadge (u, sideColour) {
  const { slot, kind, ranged } = unitBadge(u)
  const box = new Container()
  const w = slot.length > 4 ? 52 : 40
  const h = 34
  box.addChild(new Graphics().roundRect(-w / 2, -h / 2, w, h, 5).fill({ color: 0x15110b, alpha: 0.92 }).stroke({ width: 2.5, color: sideColour }))
  const symbols = ranged ? [kind, 'ranged'] : [kind]
  symbols.forEach((name, i) => {
    const g = new Graphics()
    SYMBOLS[name](g)
    g.position.set((i - (symbols.length - 1) / 2) * 18, -6)
    box.addChild(g)
  })
  if (slot) {
    const t = new Text({ text: slot, style: { fill: slot === 'HQ' ? 0xffd34a : 0xffffff, fontSize: 9, fontWeight: 'bold', fontFamily: 'Arial' } })
    t.anchor.set(0.5)
    t.position.set(0, 10)
    box.addChild(t)
  }
  return box
}
