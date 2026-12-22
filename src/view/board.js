// The table, drawn with PixiJS. The engine works in inches; this file is the only place an
// inch becomes a pixel (`ppi`, pixels per inch, which the zoom changes).
//
// Exports createBoard(host, game, handlers), used by ui/battle.js and the map editor. It draws and
// it reports clicks. It decides nothing: the battle screen (ui/battle.js, ui/phases.js) turns a
// click into a call on the engine.

import { Application, Assets, Container, Graphics, Sprite, Text, Texture } from 'pixi.js'
import { TABLE, deployZone, onTable } from '../rules/game.js'
import { corners, modelSlots, isDead, depth } from '../rules/units.js'
import { drawBadge, ICON_BELOW_PPI } from './unitIcons.js'
import { spriteKey, crewKey } from './spriteMap.js'
import { contactLines, drawDust } from './dust.js'
import { slotsWithJoined } from './joinedSlots.js'
import { createShotFx, missileOf } from './shotFx.js'
import { battleSound, shotSound } from './battleSound.js'
import { createSpellFx } from './spellFx.js'
import { SPELLS } from '../data/spells.js'
import { forDisplay } from '../rules/displayNames.js'
import { createSurrounds } from './surrounds.js'
import { surround, weather, tableView, unitNames, extraOn } from '../shared/options.js'
import { renderResolution } from '../shared/theme.js'
import { keyMap, keyOf } from '../shared/keys.js'

const SIDE_COLOUR = [0x4a8ee8, 0xe05a48]
const FELT = 0x3b4a35

export async function createBoard (host, game, handlers) {
  const app = new Application()
  // (resolution: the Options screen's picture quality; autoDensity keeps the canvas the same size on the page whatever
  // it is, so clicks still land where they are pointed)
  await app.init({ background: '#0e0c0a', resizeTo: host, antialias: true, resolution: renderResolution(), autoDensity: true })
  host.append(app.canvas)
  app.canvas.addEventListener('contextmenu', e => e.preventDefault())

  // the pictures. Only the list is fetched before the table is drawn; each picture is fetched the first time a
  // model needs it (texture() below), and the table redrawn when it arrives. Fetching all 1,544 first kept the
  // battle screen empty for minutes online (GitHub Pages), where each picture is its own download.
  let manifest = null
  const textures = {}
  const loading = new Set()
  try { manifest = await (await fetch('/dw/images/manifest.json')).json() } catch { manifest = null }
  let redrawSoon = false
  function texture (key) {
    if (textures[key]) return textures[key]
    if (manifest?.[key] && !loading.has(key)) {
      loading.add(key)
      Assets.load(`/dw/images/${manifest[key].file}`).then(t => {
        if (destroyed) return
        // mip levels, so a picture drawn smaller than its pixels can be blended down (pictureFilter below)
        t.source.autoGenerateMipmaps = true
        t.source.updateMipmaps()
        t.source.scaleMode = pictureFilter // (the filter the current zoom wants, setPictureFilter below)
        textures[key] = t
        // (one redraw for every picture that arrives in the same frame)
        if (!redrawSoon) { redrawSoon = true; requestAnimationFrame(() => { redrawSoon = false; if (!destroyed) redraw() }) }
      }).catch(() => {})
    }
    return null
  }
  let destroyed = false

  const world = new Container()
  app.stage.addChild(world)
  const table = new Graphics()
  const ground = new Graphics()
  const zones = new Graphics()
  const unitLayer = new Container()
  const overlay = new Graphics()
  const labels = new Container()
  // the dust of every close combat (view/dust.js), over the models and under the lines and circles
  const dust = new Graphics()
  // arrows, bolts and breath (view/shotFx.js), over the dust
  const shotLayer = new Container()
  // the unit name plates (drawUnitNames below), over the models and the dust, under the shots and the overlays
  const nameLayer = new Container()
  nameLayer.eventMode = 'none'
  world.addChild(table, ground, zones, unitLayer, dust, nameLayer, shotLayer, overlay, labels)
  // the scenery round the table (the Options screen's "Around the table", view/surrounds.js): under the table and,
  // for clouds crossing its edges and the light, just over it; it follows this world's camera every frame
  const surrounds = createSurrounds(app, world, surround(), weather())

  let ppi = 1
  let pan = { x: 0, y: 0 }
  let userZoomed = false
  // The page's plates sit over the canvas's edges; it says how far in pixels with --fit-left,
  // --fit-right, --fit-top and --fit-bottom (ow.css, #table-wrap), and the table is fitted into
  // the open middle. On a window too narrow for that the insets are dropped.
  const inset = name => parseFloat(getComputedStyle(host).getPropertyValue(name)) || 0
  // where the whole table sits in the open middle of the screen (fit() applies it; the film's camera glides back to it)
  function fitTarget () {
    const pad = 20
    const w = app.renderer.width / app.renderer.resolution; const h = app.renderer.height / app.renderer.resolution
    let l = inset('--fit-left'), r = inset('--fit-right'), t = inset('--fit-top'), b = inset('--fit-bottom')
    if (w - l - r < 300) { l = 0; r = 0 }
    if (h - t - b < 200) { t = 0; b = 0 }
    // FILL THE SCREEN (the Options screen's Table size): the side panels float over the table's left and right edges
    // instead of squeezing it into the strip between them (top and bottom keep room for the banner and the dice strip)
    if (tableView() === 'fill') { l = 0; r = 0; t = Math.max(t, 58); b = Math.max(b, 112) }
    const z = Math.min((w - l - r - pad * 2) / TABLE.w, (h - t - b - pad * 2) / TABLE.h)
    return { ppi: z, pan: { x: l + (w - l - r - TABLE.w * z) / 2, y: t + (h - t - b - TABLE.h * z) / 2 } }
  }
  function fit () { const f = fitTarget(); ppi = f.ppi; pan = f.pan }
  fit()

  // THE CAMERA GLIDE (used by the match film to zoom in on the action):
  // the zoom and the pan slide to `to` over `ms` on animation frames (the film's renderer steps those). Only the
  // world's scale and place change each frame; the table is redrawn once at the end.
  function glideCamera (to, ms) {
    return new Promise(resolve => {
      const from = { ppi, pan: { ...pan } }
      const t0 = performance.now()
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / Math.max(1, ms)); const e = k * k * (3 - 2 * k)
        ppi = from.ppi + (to.ppi - from.ppi) * e
        pan = { x: from.pan.x + (to.pan.x - from.pan.x) * e, y: from.pan.y + (to.pan.y - from.pan.y) * e }
        world.position.set(pan.x, pan.y); world.scale.set(ppi)
        if (k < 1) requestAnimationFrame(step); else { redraw(); resolve() }
      }
      requestAnimationFrame(step)
    })
  }

  const toScreen = p => ({ x: pan.x + p.x * ppi, y: pan.y + p.y * ppi })
  const toTable = (sx, sy) => ({ x: (sx - pan.x) / ppi, y: (sy - pan.y) / ppi })

  let selected = null
  let highlights = new Map() // unit id -> colour
  let ghosts = []            // [{ unit-like with pos/facing/files/base/models, ok }]
  let lines = []             // [{ from, to, colour, label }]
  let circles = []           // [{ at, r, colour }]
  // the moving unit's guides (ui/phases.js moveMode): { gauge: { at, left, of }, arcs: [{ centre, r, from, to, colour }] }
  let guides = null

  // SHRUNK PICTURES ARE BLENDED, ENLARGED ONES STAY CRISP. The pictures carry 2 px per
  // mm, about 51 per inch; at the whole-table view the board shows ~13 px per inch, so each picture
  // is drawn at a quarter of its size. Picking the nearest pixel then drops three in four and the
  // models look scratchy; blending through the mip levels keeps them whole. Zoomed in past 51 px per
  // inch the pixel art is enlarged, and nearest keeps its hard pixels.
  const PICTURE_PX_PER_IN = 2 * 25.4
  let pictureFilter = 'nearest'
  function setPictureFilter () {
    const want = ppi < PICTURE_PX_PER_IN ? 'linear' : 'nearest'
    if (want === pictureFilter) return
    pictureFilter = want
    for (const t of Object.values(textures)) t.source.scaleMode = want
  }

  function drawTable () {
    setPictureFilter()
    world.position.set(pan.x, pan.y)
    world.scale.set(ppi)
    table.clear()
    table.rect(0, 0, TABLE.w, TABLE.h).fill(FELT)
    for (let x = 6; x < TABLE.w; x += 6) table.moveTo(x, 0).lineTo(x, TABLE.h)
    for (let y = 6; y < TABLE.h; y += 6) table.moveTo(0, y).lineTo(TABLE.w, y)
    table.stroke({ width: 1 / ppi, color: 0x000000, alpha: 0.18 })
    table.rect(0, 0, TABLE.w, TABLE.h).stroke({ width: 2 / ppi, color: 0x1c140c })
    drawTerrain()
    zones.clear()
    if (game.phase === 'deploy') {
      for (const s of [0, 1]) {
        const z = deployZone(game, s)
        zones.poly(z.flatMap(p => [p.x, p.y])).fill({ color: SIDE_COLOUR[s], alpha: 0.10 })
        zones.poly(z.flatMap(p => [p.x, p.y])).stroke({ width: 1.5 / ppi, color: SIDE_COLOUR[s], alpha: 0.6 })
      }
    }
  }

  // terrain (src/rules/terrain.js): woods, hills, low walls, rocks, a marsh, a stream, a building — drawn flat, from above
  function drawTerrain () {
    ground.clear()
    for (const f of game.terrain || []) {
      const pts = f.poly.flatMap(p => [p.x, p.y])
      if (f.kind === 'hill') {
        ground.poly(pts).fill({ color: 0x6b7a45 }).stroke({ width: 2 / ppi, color: 0x4a5530 })
        // a contour line inside
        const c = f.at
        ground.poly(f.poly.flatMap(p => [c.x + (p.x - c.x) * 0.6, c.y + (p.y - c.y) * 0.6])).stroke({ width: 1.5 / ppi, color: 0x86955a })
      } else if (f.kind === 'wood') {
        ground.poly(pts).fill({ color: 0x2c3b22 }).stroke({ width: 2 / ppi, color: 0x1b2614 })
        // trees: a few dark crowns inside the boundary, placed from the outline (no randomness)
        f.poly.forEach((p, i) => {
          const q = { x: f.at.x + (p.x - f.at.x) * (0.35 + 0.25 * (i % 2)), y: f.at.y + (p.y - f.at.y) * (0.35 + 0.25 * (i % 2)) }
          ground.circle(q.x, q.y, 0.7).fill({ color: 0x1f4a1c }).stroke({ width: 1 / ppi, color: 0x10200e })
        })
        ground.circle(f.at.x, f.at.y, 0.9).fill({ color: 0x245a20 }).stroke({ width: 1 / ppi, color: 0x10200e })
      } else if (f.kind === 'wall') {
        ground.poly(pts).fill({ color: 0x8a8378 }).stroke({ width: 1.5 / ppi, color: 0x3c3934 })
      } else if (f.kind === 'marsh') {
        ground.poly(pts).fill({ color: 0x3f4a32 }).stroke({ width: 2 / ppi, color: 0x2a3322 })
        // pools of standing water and reed tufts, placed from the outline
        f.poly.forEach((p, i) => { const q = { x: f.at.x + (p.x - f.at.x) * 0.45, y: f.at.y + (p.y - f.at.y) * 0.45 }; if (i % 2) ground.ellipse(q.x, q.y, 0.7, 0.4).fill({ color: 0x4d5f5a }); else ground.circle(q.x, q.y, 0.2).fill({ color: 0x6f7a3a }) })
      } else if (f.kind === 'stream') {
        ground.poly(pts).fill({ color: 0x3f6f8a }).stroke({ width: 1.5 / ppi, color: 0x6b5a3a })
      } else if (f.kind === 'building') {
        ground.poly(pts).fill({ color: 0x6b4a32 }).stroke({ width: 2 / ppi, color: 0x2a1a10 })
        // the roof ridge
        ground.moveTo((pts[0] + pts[6]) / 2, (pts[1] + pts[7]) / 2).lineTo((pts[2] + pts[4]) / 2, (pts[3] + pts[5]) / 2).stroke({ width: 2 / ppi, color: 0x8a6a48 })
      } else if (f.kind === 'hornstone') {
        ground.poly(pts).fill({ color: 0x4a3f3a }).stroke({ width: 2 / ppi, color: 0x8a1a1a })
        ground.circle(f.at.x, f.at.y, 0.8).fill({ color: 0x8a1a1a })
      } else if (f.kind === 'rocks') {
        ground.poly(pts).fill({ color: 0x5a5650 }).stroke({ width: 2 / ppi, color: 0x2a2826 })
        ground.poly(f.poly.flatMap(p => [f.at.x + (p.x - f.at.x) * 0.5, f.at.y + (p.y - f.at.y) * 0.5])).fill({ color: 0x6e6a63 })
      }
    }
  }

  const unitViews = new Map()
  // PICTURES A LITTLE LARGER WHEN FAR (Table size: fill the screen): below 25 pixels an inch each model's picture is
  // drawn up to a quarter larger, so a figure reads as a figure and not a dot; the base and every rule are unchanged
  const farScale = () => tableView() !== 'fill' || ppi >= 25 ? 1 : 1 + 0.25 * Math.min(1, (25 - ppi) / 12)
  const showIcons = () => ppi < ICON_BELOW_PPI && extraOn('zoomIcons')
  function modelSprite (unit, model, w, d) {
    const key = spriteKey(unit, model, manifest, `${game.round}:${game.active}`)
    if (key && texture(key)) {
      const s = new Sprite(texture(key))
      s.anchor.set(0.5)
      // a TOKEN picture is bigger than its base and spills onto its neighbours (the manifest's
      // 'overhang'); the footprint stays the base
      const ov = (manifest[key]?.overhang || 1) * farScale()
      // A picture drawn for another base shape than the one the unit stands on (a dragon drawn on 60x100mm fielded
      // on 50x50mm) keeps its own proportions instead of being squashed onto the base: it covers the same area as the
      // base, centred on it. On the base it was drawn for this is exactly the base size.
      const mm = manifest[key]?.baseMm
      if (mm && mm[0] > 0 && mm[1] > 0) {
        const k = Math.sqrt((w * d) / (mm[0] * mm[1]))
        s.width = mm[0] * k * ov; s.height = mm[1] * k * ov
      } else { s.width = w * ov; s.height = d * ov }
      return s
    }
    const g = new Graphics()
    g.rect(-w / 2, -d / 2, w, d).fill(unit.side === 0 ? 0x2a4f80 : 0x7a2a22).stroke({ width: 0.04, color: 0x101010 })
    const role = { champion: 'C', standard: 'S', musician: 'M' }[model.role]
    if (role) g.circle(0, 0, Math.min(w, d) * 0.25).fill(0xd8a93c)
    return g
  }

  function drawUnit (unit, alpha = 1, isSelected = unit === selected) {
    const c = new Container()
    c.alpha = alpha
    // a character with the unit stands in its front rank and the model it displaced at the back
    // (view/joinedSlots.js); a ghost or a unit on its own is laid out as before
    // ZOOMED OUT, a badge instead of the models (view/unitIcons.js); a unit being placed (a ghost) keeps its models
    const asIcon = alpha === 1 && showIcons()
    const slots = asIcon ? [] : unit.joined?.length ? slotsWithJoined(unit) : modelSlots(unit)
    const isMachine = /war machine/.test(unit.category)
    if (asIcon) c.addChild(new Graphics().poly(corners(unit).flatMap(p => [p.x, p.y])).fill({ color: SIDE_COLOUR[unit.side], alpha: 0.45 }))
    for (const s of slots) {
      const owner = s.unit || unit
      const sp = modelSprite(owner, s.model, owner.base.w, owner.base.d)
      sp.position.set(s.at.x, s.at.y)
      sp.rotation = unit.facing + Math.PI / 2
      c.addChild(sp)
    }
    if (isMachine && unit.crewBase && !asIcon) {
      // the crew stand behind the machine; drawn only, not part of its footprint
      const key = crewKey(unit, manifest)
      const n = Math.min(3, unit.crewCount ?? 3)
      for (let i = 0; i < n; i++) {
        const sp = key && texture(key) ? Object.assign(new Sprite(texture(key)), {}) : new Graphics().rect(-0.5, -0.5, 1, 1).fill(0x555555)
        if (sp.anchor) sp.anchor.set(0.5)
        sp.width = unit.crewBase.w; sp.height = unit.crewBase.d
        const back = unit.base.d + unit.crewBase.d / 2 + 0.05
        const across = (i - (n - 1) / 2) * (unit.crewBase.w + 0.05)
        const fx = Math.cos(unit.facing); const fy = Math.sin(unit.facing)
        sp.position.set(unit.pos.x - fx * back - fy * across, unit.pos.y - fy * back + fx * across)
        sp.rotation = unit.facing + Math.PI / 2
        c.addChild(sp)
      }
    }
    // the footprint outline in the side's colour; gold when selected
    const outline = new Graphics()
    const cs = corners(unit)
    const hl = highlights.get(unit.id)
    const colour = isSelected ? 0xffd34a : hl ?? SIDE_COLOUR[unit.side]
    outline.poly(cs.flatMap(p => [p.x, p.y])).stroke({ width: (isSelected ? 3 : 2) / ppi, color: colour })
    // the front edge, thicker, so facing reads at a glance
    outline.moveTo(cs[0].x, cs[0].y).lineTo(cs[1].x, cs[1].y).stroke({ width: 4 / ppi, color: colour })
    if (unit.status.fleeing) outline.poly(cs.flatMap(p => [p.x, p.y])).fill({ color: 0xffffff, alpha: 0.18 })
    // the side's line lies UNDER the models' pictures; the gold of a selected unit and a highlight (a charge target, a
    // unit to pick) stay on top, so what is being chosen is never hidden
    if (isSelected || hl != null) c.addChild(outline)
    else c.addChildAt(outline, 0)
    if (asIcon) {
      const badge = drawBadge(unit, SIDE_COLOUR[unit.side])
      const back = depth(unit) / 2
      badge.position.set(unit.pos.x - Math.cos(unit.facing) * back, unit.pos.y - Math.sin(unit.facing) * back)
      badge.scale.set(1 / ppi)
      c.addChild(badge)
    }
    return c
  }

  // THE GLIDE. The rules
  // move a unit at once; the table slides it there from where it was last drawn, straight, turning
  // the short way round, about a fifth of a second per inch (half a second to two; a tenth of a
  // second per inch looked too quick). Drawing
  // only: the game state is already final while a unit is still sliding. Nothing glides in
  // deployment, where a unit is picked up and put down.
  const shown = new Map()  // unit id -> { pos, facing } where it was last asked to stand
  const glides = new Map() // unit id -> { from, to, t0, dur }
  let gliding = false
  const angleBetween = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
  const ease = t => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
  function glideAt (u, now) {
    const to = { pos: { x: u.pos.x, y: u.pos.y }, facing: u.facing }
    const last = shown.get(u.id)
    shown.set(u.id, to)
    let g = glides.get(u.id)
    const changed = last && (Math.hypot(to.pos.x - last.pos.x, to.pos.y - last.pos.y) > 0.01 || Math.abs(angleBetween(last.facing, to.facing)) > 0.001)
    if (changed) {
      if (game.phase === 'deploy') { glides.delete(u.id); return null }
      // from where it is drawn now: a unit moved again mid-slide carries on from there
      const from = g ? frameOf(g, now) : last
      const dist = Math.hypot(to.pos.x - from.pos.x, to.pos.y - from.pos.y) + Math.abs(angleBetween(from.facing, to.facing)) * 2
      g = { from, to, t0: now, dur: Math.max(500, Math.min(2000, dist * 200)) }
      glides.set(u.id, g)
    }
    if (!g) return null
    if (now - g.t0 >= g.dur) { glides.delete(u.id); return null }
    return frameOf(g, now)
  }
  function frameOf (g, now) {
    const k = ease(Math.min(1, (now - g.t0) / g.dur))
    return {
      pos: { x: g.from.pos.x + (g.to.pos.x - g.from.pos.x) * k, y: g.from.pos.y + (g.to.pos.y - g.from.pos.y) * k },
      facing: g.from.facing + angleBetween(g.from.facing, g.to.facing) * k
    }
  }

  // UNIT NAME PLATES (the Options screen's Unit names on the table): over each unit a small plate in its side's colour
  // with its name, how many models, and the character with it. The same size on the screen at any zoom. 'far': shown while the pictures are small (under 22 pixels an inch), fading out by 34; 'always'; 'never'.
  // Each plate's text is made once and kept (making text is slow), only moved and scaled as the view changes.
  const namePlates = new Map() // unit id -> { key, box: Container }
  function plateText (u) {
    const n = (u.models || []).filter(m => !m.removed && !m.dead).length || u.models?.length || 1
    const withIt = (u.joined || []).filter(c => !c.status?.removed && !isDead(c)).map(c => c.name)
    const name = u.name.length > 22 ? u.name.slice(0, 21) + '…' : u.name
    return `${name}${n > 1 ? ' ' + n : ''}${withIt.length ? ' + ' + withIt.join(', ') : ''}`
  }
  let namesHidden = false // (Ctrl or the corner's Names button hide the plates for now, whatever the Options say: ui/battle.js)
  function drawUnitNames (now) {
    const mode = namesHidden ? 'never' : unitNames()
    const alpha = mode === 'never' ? 0 : mode === 'always' ? 1 : Math.max(0, Math.min(1, (34 - ppi) / 12))
    nameLayer.visible = alpha > 0
    if (!nameLayer.visible) return
    nameLayer.alpha = alpha
    const seen = new Set()
    for (const u of game.units) {
      if (!u.placed || isDead(u) || u.status.removed) continue
      if (u.status.joinedTo && game.units.some(h => h.id === u.status.joinedTo && !h.status.removed && !isDead(h))) continue
      seen.add(u.id)
      const text = plateText(u)
      let p = namePlates.get(u.id)
      if (!p || p.key !== text) {
        p?.box.destroy({ children: true })
        const box = new Container()
        const t = new Text({ text: forDisplay(text), style: { fill: 0xffffff, fontSize: 12, fontFamily: 'Georgia', fontWeight: 'bold' } })
        const bg = new Graphics().roundRect(-t.width / 2 - 5, -t.height / 2 - 2, t.width + 10, t.height + 4, 4)
          .fill({ color: u.side === 0 ? 0x1d3a66 : 0x6a2018, alpha: 0.85 }).stroke({ width: 1, color: SIDE_COLOUR[u.side] })
        t.anchor.set(0.5)
        box.addChild(bg, t)
        nameLayer.addChild(box)
        p = { key: text, box }
        namePlates.set(u.id, p)
      }
      const g = glides.get(u.id)
      const at = g ? frameOf(g, now).pos : u.pos
      // over the middle of the unit (u.pos is the middle of its front edge: half its depth behind that), so the front
      // edge and the action pips over it stay clear
      const back = depth(u) / 2
      // (with the badges showing, the name sits under the badge)
      p.box.position.set(at.x - Math.cos(g ? frameOf(g, now).facing : u.facing) * back, at.y - Math.sin(g ? frameOf(g, now).facing : u.facing) * back + (showIcons() ? 27 / ppi : 0))
      p.box.scale.set(1 / ppi)
      p.box.visible = true
    }
    for (const [id, p] of namePlates) if (!seen.has(id)) p.box.visible = false
  }

  // WHAT A MARK ON THE TABLE MEANS, shown when the mouse rests on it. Each redraw lists where the marks are
  // (`hotspots`, in inches) and what each says.
  let hotspots = []
  const markTip = document.createElement('div')
  markTip.className = 'mark-tip'
  markTip.hidden = true
  document.body.append(markTip)
  const LASTS = { endOfTurn: 'until the end of this turn', nextStartOfTurn: 'until the start of its caster\'s next turn', nextMagicPhase: 'until the next Magic phase', combat: 'while the fight lasts' }
  const spellLine = e => {
    const about = String(Object.values(SPELLS).find(x => x.name === e.spell)?.text || '').replace(/\s+/g, ' ').trim()
    const lasts = e.remains ? 'stays until dispelled' : LASTS[e.until]
    return `• ${e.spell}${lasts ? ` (${lasts})` : ''}${about ? `: ${about.length > 260 ? about.slice(0, 257) + '…' : about}` : ''}`
  }
  // A UNIT THAT HAS LOST ITS NERVE and is running shows a red panic mark over it
  function drawPanicMarks () {
    if (!extraOn('panicMarks')) return
    for (const u of game.units) {
      if (!u.placed || isDead(u) || u.status.removed || u.status.joinedTo || !u.status.fleeing) continue
      const cs = corners(u)
      const x = cs.reduce((t, c) => t + c.x, 0) / cs.length
      const y = cs.reduce((t, c) => t + c.y, 0) / cs.length - 26 / ppi
      const g = new Graphics()
      g.poly([0, -17, 17, 13, -17, 13]).fill(0xd9362b).stroke({ width: 2.5, color: 0xffffff, join: 'round' })
      g.roundRect(-2.2, -7, 4.4, 11, 2).fill(0xffffff)
      g.circle(0, 8.5, 2.4).fill(0xffffff)
      g.position.set(x, y); g.scale.set(1 / ppi)
      labels.addChild(g)
      hotspots.push({ x, y, text: `PANIC: ${u.name} is fleeing.\nIt runs from the enemy and cannot charge, shoot or cast. It may try to rally at the start of its turn with a Leadership test; if it leaves the table it is gone.` })
    }
  }

  // A SPELL ON A UNIT: a gold star to the left of it for a friendly spell in effect on it, a purple skull for an enemy
  // one (game.effects records that name their spell, rules/spells.js). Its card lists them (ui/battle.js).
  function drawSpellMarks () {
    if (!extraOn('spellMarks')) return
    for (const u of game.units) {
      if (!u.placed || isDead(u) || u.status.removed || u.status.joinedTo) continue
      const ids = new Set([u.id, ...(u.joined || []).map(c => c.id)])
      const on = (game.effects || []).filter(e => e.spell && ids.has(e.unitId))
      if (!on.length) continue
      const listed = list => [...new Map(list.map(e => [e.spell, e])).values()].map(spellLine).join('\n')
      const helping = on.filter(e => e.side === u.side); const hexing = on.filter(e => e.side !== u.side)
      const kinds = [helping.length && ['\u2726', 0xffd34d, `AUGMENT: spells helping ${u.name}\n${listed(helping)}`], hexing.length && ['\u2620', 0xc68cff, `HEX: enemy spells on ${u.name}\n${listed(hexing)}`]].filter(Boolean)
      const cs = corners(u)
      const x = Math.min(...cs.map(c => c.x)) - 0.7
      const y = cs.reduce((t, c) => t + c.y, 0) / cs.length
      kinds.forEach(([glyph, colour, about], i) => {
        hotspots.push({ x, y: y + (i - (kinds.length - 1) / 2) * (24 / ppi), text: about })
        const t = new Text({ text: glyph, style: { fill: colour, fontSize: 22, fontWeight: 'bold', stroke: { color: 0x000000, width: 4 } } })
        t.anchor.set(0.5); t.scale.set(1 / ppi); t.position.set(x, y + (i - (kinds.length - 1) / 2) * (24 / ppi))
        labels.addChild(t)
      })
    }
  }

  // A CHARACTER WITH A UNIT shows as a crown on the unit's right-hand side: gold for the army's General, silver for any
  // other character. The same size on the screen at any zoom.
  function drawJoinedMarks () {
    if (!extraOn('joinedMarks')) return
    for (const u of game.units) {
      if (!u.placed || isDead(u) || u.status.removed || u.status.joinedTo) continue
      const with_ = (u.joined || []).filter(c => !c.status?.removed && !isDead(c))
      if (!with_.length) continue
      const gold = with_.some(c => c.isGeneral)
      const cs = corners(u)
      const x = Math.max(...cs.map(c => c.x)) + 0.7
      const y = cs.reduce((t, c) => t + c.y, 0) / cs.length
      const g = new Graphics()
      g.circle(0, 0, 13).fill({ color: 0x15110b, alpha: 0.92 }).stroke({ width: 2, color: SIDE_COLOUR[u.side] })
      g.poly([-8, 5, -8, -5, -3.5, -0.5, 0, -7, 3.5, -0.5, 8, -5, 8, 5]).fill(gold ? 0xffd34a : 0xd7dde6)
      hotspots.push({ x, y, text: `${gold ? 'THE GENERAL' : 'A CHARACTER'} is with ${u.name}:\n${with_.map(c => `• ${c.name}`).join('\n')}` })
      g.position.set(x, y); g.scale.set(1 / ppi)
      labels.addChild(g)
    }
  }

  function redraw () {
    hotspots = []
    drawTable()
    // (the page's action pips follow the camera: src/ui/pips.js)
    handlers.camera?.()
    unitLayer.removeChildren().forEach(c => c.destroy({ children: true }))
    labels.removeChildren().forEach(c => c.destroy())
    const now = performance.now()
    for (const u of game.units) {
      if (!u.placed || isDead(u) || u.status.removed) continue
      // a joined character is drawn by its unit, in its front rank
      if (u.status.joinedTo && game.units.some(h => h.id === u.status.joinedTo && !h.status.removed && !isDead(h))) continue
      const at = glideAt(u, now)
      const sel = u === selected || (!!selected && selected.status?.joinedTo === u.id) // (a joined character picked: its unit lights up)
      unitLayer.addChild(at ? drawUnit({ ...u, pos: at.pos, facing: at.facing }, 1, sel) : drawUnit(u, 1, sel))
    }
    drawUnitNames(now)
    drawSpellMarks()
    drawJoinedMarks()
    drawPanicMarks()
    if (glides.size && !gliding) { gliding = true; requestAnimationFrame(() => { gliding = false; redraw() }) }
    for (const g of ghosts) {
      const c = drawUnit(g.unit, 0.55)
      const tint = new Graphics()
      tint.poly(corners(g.unit).flatMap(p => [p.x, p.y])).stroke({ width: 3 / ppi, color: !g.ok ? 0xff5050 : g.free ? 0x40e0ff : 0x7fe07f })
      c.addChild(tint)
      unitLayer.addChild(c)
    }
    overlay.clear()
    for (const l of lines) {
      overlay.moveTo(l.from.x, l.from.y).lineTo(l.to.x, l.to.y).stroke({ width: 2 / ppi, color: l.colour ?? 0xffffff, alpha: 0.9 })
      if (l.label) {
        const t = new Text({ text: forDisplay(l.label), style: { fill: 0xffffff, fontSize: 14, fontFamily: 'Georgia', stroke: { color: 0x000000, width: 3 } } })
        t.scale.set(1 / ppi)
        t.position.set((l.from.x + l.to.x) / 2, (l.from.y + l.to.y) / 2)
        labels.addChild(t)
      }
    }
    for (const c of circles) overlay.circle(c.at.x, c.at.y, c.r).stroke({ width: 2 / ppi, color: c.colour ?? 0xffffff, alpha: 0.7 })
    drawGuides()
    // spells that stay on the table (Magical Vortex templates, spells.js)
    for (const v of (game.effects || []).filter(e => e.kind === 'vortex')) {
      overlay.circle(v.at.x, v.at.y, v.r).fill({ color: v.side === 0 ? 0xff7030 : 0x40d040, alpha: 0.28 }).stroke({ width: 2 / ppi, color: 0xffe080, alpha: 0.9 })
    }
  }

  // THE MOVE GUIDES, so a player can see whether a wheel still fits. A bar beside the ghost, its level the inches left of the
  // move, falling as the move is used; and the arc the wheeling corner can still travel. A fixed size on the screen
  // (so it reads the same at any zoom); drawn in table inches like everything else here.
  function drawGuides () {
    if (!guides) return
    for (const a of guides.arcs || []) {
      const steps = Math.max(2, Math.ceil(Math.abs(a.to - a.from) / 0.05))
      for (let i = 0; i <= steps; i++) {
        if (i % 2) continue // dashed
        const t0 = a.from + (a.to - a.from) * i / steps; const t1 = a.from + (a.to - a.from) * Math.min(steps, i + 1) / steps
        overlay.moveTo(a.centre.x + Math.cos(t0) * a.r, a.centre.y + Math.sin(t0) * a.r).lineTo(a.centre.x + Math.cos(t1) * a.r, a.centre.y + Math.sin(t1) * a.r)
      }
      overlay.stroke({ width: 2 / ppi, color: a.colour ?? 0xffe080, alpha: 0.85 })
      const e = { x: a.centre.x + Math.cos(a.to) * a.r, y: a.centre.y + Math.sin(a.to) * a.r }
      overlay.circle(e.x, e.y, 4 / ppi).fill({ color: a.colour ?? 0xffe080, alpha: 0.95 })
    }
    const g = guides.gauge
    if (!g) return
    const h = 90 / ppi; const w = 10 / ppi
    const x = g.at.x; const top = g.at.y - h / 2
    const k = g.of > 0 ? Math.max(0, Math.min(1, g.left / g.of)) : 0
    const colour = k > 0.5 ? 0x7fe07f : k > 0.15 ? 0xffc040 : 0xff5050
    overlay.rect(x, top, w, h).fill({ color: 0x14110c, alpha: 0.85 }).stroke({ width: 1.5 / ppi, color: 0xe6dcc6, alpha: 0.9 })
    if (k > 0) overlay.rect(x, top + h * (1 - k), w, h * k).fill({ color: colour, alpha: 0.95 })
    for (let i = 1; i < Math.floor(g.of); i++) { const y = top + h * (1 - i / g.of); overlay.moveTo(x, y).lineTo(x + w * 0.4, y) }
    overlay.stroke({ width: 1 / ppi, color: 0x000000, alpha: 0.6 })
    const t = new Text({ text: `${g.left.toFixed(1)}"\nleft\nof ${g.of}"`, style: { fill: colour, fontSize: 15, fontWeight: 'bold', fontFamily: 'Georgia', align: 'left', stroke: { color: 0x000000, width: 3 } } })
    t.scale.set(1 / ppi)
    t.position.set(x + w + 4 / ppi, g.at.y - 24 / ppi)
    labels.addChild(t)
  }

  // ---- input ----
  const canvas = app.canvas
  let panning = null
  const local = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const unitAt = p => {
    const live = onTable(game).slice().reverse()
    return live.find(u => {
      const cs = corners(u)
      let inside = false
      for (let i = 0, j = cs.length - 1; i < cs.length; j = i++) {
        const a = cs[i]; const b = cs[j]
        if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside
      }
      return inside
    }) || null
  }
  // THE TAPE MEASURE: hold Shift and drag. Measuring is allowed at any time; it changes nothing.
  let measuring = null
  canvas.addEventListener('pointerdown', e => {
    const s = local(e)
    if (e.button === 1 || e.button === 2) { panning = { sx: s.x, sy: s.y, px: pan.x, py: pan.y, moved: false, button: e.button }; return }
    if (e.button === 0 && e.shiftKey) { measuring = { from: toTable(s.x, s.y), to: toTable(s.x, s.y) }; drawTape(); return }
    const p = toTable(s.x, s.y)
    handlers.down?.(p, unitAt(p), e)
  })
  canvas.addEventListener('pointermove', e => {
    const s = local(e)
    if (panning) {
      if (Math.hypot(s.x - panning.sx, s.y - panning.sy) > 4) panning.moved = true
      pan = { x: panning.px + s.x - panning.sx, y: panning.py + s.y - panning.sy }
      userZoomed = true
      redraw()
      return
    }
    const p = toTable(s.x, s.y)
    if (measuring) { measuring.to = p; drawTape(); return }
    handlers.move?.(p, e)
  })
  // (on the window, so a drag that ends off the table still ends; taken off again by destroy())
  const onPointerUp = e => {
    if (panning) {
      const wasRight = panning.button === 2 && !panning.moved
      panning = null
      if (wasRight) { const s = local(e); const p = toTable(s.x, s.y); handlers.right?.(p, unitAt(p), e) }
      return
    }
    if (measuring) { measuring = null; drawTape(); return }
    if (e.target !== canvas) return
    const s = local(e)
    handlers.up?.(toTable(s.x, s.y), e)
  }
  window.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    const s = local(e)
    const before = toTable(s.x, s.y)
    ppi = Math.max(4, Math.min(80, ppi * (e.deltaY < 0 ? 1.12 : 1 / 1.12)))
    pan = { x: s.x - before.x * ppi, y: s.y - before.y * ppi }
    userZoomed = true
    redraw()
  }, { passive: false })
  const resizer = new ResizeObserver(() => { if (!userZoomed) fit(); redraw() })
  resizer.observe(host)

  // KEYBOARD PANNING: W A S D (or the keys chosen on the Options screen) or the arrow keys slide the view while held (as in Void Wars: Nodes), at a steady speed on
  // the screen whatever the zoom. Only the view's position changes, so the table is not redrawn each frame; the page's
  // pips and the friend's pointer follow through handlers.camera. Not while typing in a box, nor with Ctrl, Alt or the
  // Meta key held (those are the browser's and the game's shortcuts, Ctrl+Z among them).
  // (the letters are the Options screen's Keyboard choice, shared/keys.js; the arrow keys always pan too)
  const PAN_DIRS = { panUp: [0, 1], panLeft: [1, 0], panDown: [0, -1], panRight: [-1, 0] }
  const ARROWS = { arrowup: [0, 1], arrowleft: [1, 0], arrowdown: [0, -1], arrowright: [-1, 0] }
  const panDir = k => { if (ARROWS[k]) return ARROWS[k]; const map = keyMap(); const a = Object.keys(PAN_DIRS).find(id => map[id] === k); return a ? PAN_DIRS[a] : null }
  const PAN_SPEED = 700 // screen pixels a second
  const held = new Set()
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') || e.target?.isContentEditable
  const panKey = e => panDir(keyOf(e)) ? keyOf(e) : null
  const onPanDown = e => {
    const k = panKey(e)
    if (!k || typing(e) || e.ctrlKey || e.altKey || e.metaKey) return
    held.add(k)
    if (k.startsWith('arrow')) e.preventDefault() // (the arrows would otherwise scroll the page)
  }
  const onPanUp = e => { const k = panKey(e); if (k) held.delete(k) }
  const onBlur = () => held.clear() // (a key let go in another window would otherwise keep the view sliding)
  window.addEventListener('keydown', onPanDown)
  window.addEventListener('keyup', onPanUp)
  window.addEventListener('blur', onBlur)
  let lastPanTick = performance.now()
  app.ticker.add(() => {
    const now = performance.now()
    const dt = Math.min(0.05, (now - lastPanTick) / 1000)
    lastPanTick = now
    if (!held.size || destroyed) return
    let dx = 0; let dy = 0
    for (const k of held) { const d = panDir(k); if (d) { dx += d[0]; dy += d[1] } }
    if (!dx && !dy) return
    const len = Math.hypot(dx, dy)
    pan = { x: pan.x + dx / len * PAN_SPEED * dt, y: pan.y + dy / len * PAN_SPEED * dt }
    userZoomed = true
    world.position.set(pan.x, pan.y)
    handlers.camera?.()
  })

  const hover = e => {
    const s = local(e)
    // (the nearest mark under the mouse)
    const away = h => { const at = toScreen(h); return Math.hypot(at.x - s.x, at.y - s.y) }
    const hit = hotspots.filter(h => away(h) <= 17).sort((a, b) => away(a) - away(b))[0]
    markTip.hidden = !hit
    if (!hit) return
    markTip.textContent = hit.text
    markTip.style.left = `${Math.min(e.clientX + 16, window.innerWidth - markTip.offsetWidth - 8)}px`
    markTip.style.top = `${Math.min(e.clientY + 16, window.innerHeight - markTip.offsetHeight - 8)}px`
  }
  canvas.addEventListener('pointermove', hover)
  canvas.addEventListener('pointerleave', () => { markTip.hidden = true })

  const tape = new Graphics()
  const tapeLabel = new Text({ text: '', style: { fill: 0xffe080, fontSize: 16, fontFamily: 'Georgia', stroke: { color: 0x000000, width: 4 } } })
  world.addChild(tape, tapeLabel)
  function drawTape () {
    tape.clear(); tapeLabel.text = ''
    if (!measuring) return
    const { from, to } = measuring
    tape.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ width: 3 / ppi, color: 0xffe080 })
    tape.circle(from.x, from.y, 3 / ppi).fill(0xffe080)
    const d = Math.hypot(to.x - from.x, to.y - from.y)
    tapeLabel.text = `${d.toFixed(1)}"`
    tapeLabel.scale.set(1 / ppi)
    tapeLabel.position.set(to.x + 8 / ppi, to.y - 20 / ppi)
  }

  // THE DUST, every frame while any units are engaged. A unit
  // still gliding into contact is left out until it arrives.
  // THE SHOTS: the engine tells the table each volley and breath (game.onShot, rules/shooting.js and specialShots.js)
  const shotFx = createShotFx(shotLayer, { ppi: () => ppi })
  // (and its sound, view/battleSound.js)
  // THE MODELS THAT FELL get a yellow star where they stood, a smaller red one on it, then both fade (rules/damage.js
  // reportFallen). The Options screen turns them off. The state is already final: this only paints.
  const starArt = Promise.all(['/images/hit.png', '/images/unsaved-wound.png'].map(f => Assets.load(f))).catch(err => { console.error('fall stars', err); return null })
  globalThis.__fallStars = { art: starArt, count: () => shotLayer.children.length } // (for the harnesses)
  game.onFallen = async e => {
    if (!extraOn('fallFlash')) return
    const art = await starArt
    if (!art || destroyed) return
    // (at least 38 pixels across, so they are seen zoomed out)
    const size = Math.max(1.5, 38 / ppi)
    const stars = e.spots.map(p => {
      const [yellow, red] = art.map((t, k) => { const s = new Sprite(t); s.anchor.set(0.5); s.position.set(p.x, p.y); s.alpha = 0; const full = (k ? size * 0.55 : size) / Math.max(t.width, t.height); s.scale.set(full); shotLayer.addChild(s); return Object.assign(s, { full }) })
      return { yellow, red }
    })
    const start = performance.now(); const DUR = 1400
    const clamp = v => Math.max(0, Math.min(1, v))
    const tick = () => {
      const ms = performance.now() - start
      if (destroyed || !shotLayer.parent || ms >= DUR) { app.ticker.remove(tick); for (const s of stars) for (const x of [s.yellow, s.red]) if (!x.destroyed) x.destroy(); return }
      const fade = 1 - clamp((ms - 1000) / 400)
      for (const s of stars) {
        s.yellow.alpha = clamp(ms / 150) * fade
        s.red.alpha = clamp((ms - 350) / 150) * fade
        s.red.scale.set(s.red.full * (0.4 + 0.6 * clamp((ms - 350) / 300)))
      }
    }
    app.ticker.add(tick)
  }
  game.onShot = e => { if (e.kind === 'pierce' && !extraOn('pierceFx')) e = { ...e, kind: 'volley', shots: 1, hits: 1 }; shotFx.play(e); shotSound(e, missileOf) }
  app.ticker.add(() => shotFx.tick(performance.now()))
  // THE SPELLS: each lore its own colour and particles (view/spellFx.js); ui/phases.js plays one before a spell resolves
  const spellFx = createSpellFx(shotLayer, { ppi: () => ppi, game })
  app.ticker.add(() => spellFx.tick(performance.now()))
  // THE COMBAT DUST CLOUD SEE-THROUGH in the Combat phase, so the fighters inside it stay in view
  app.ticker.add(() => { const want = game.phase === 'combat' ? 0.35 : 1; if (dust.alpha !== want) dust.alpha = want })
  let dustOn = false
  let dustLines = 0 // how many contacts there were last frame: a new one rings out too
  app.ticker.add(() => {
    const lines = contactLines(game.units, u => glides.has(u.id))
    if (!lines.length) { if (dustOn) { dust.clear(); dustOn = false } return }
    // (a combat beginning: blades ringing, view/battleSound.js)
    if (!dustOn || lines.length > dustLines) battleSound('clash')
    dustLines = lines.length
    dustOn = true
    drawDust(dust, lines, performance.now() / 1000)
  })

  redraw()
  return {
    redraw,
    // leaving the battle: the table's canvas, its ticker and its window listener go with it, or the next
    // battle's canvas sits behind this one (the old table, or black, showed instead of the new battle)
    destroy () {
      destroyed = true
      resizer.disconnect()
      window.removeEventListener('pointerup', onPointerUp)
      markTip.remove()
      window.removeEventListener('keydown', onPanDown)
      window.removeEventListener('keyup', onPanUp)
      window.removeEventListener('blur', onBlur)
      surrounds.destroy()
      app.destroy({ removeView: true }, { children: true })
    },
    setNamesHidden: v => { namesHidden = !!v; redraw() },
    get namesHidden () { return namesHidden },
    // a unit's picture, as the table draws its rank and file (the deployment tray's cards, ui/deployTray.js), or null
    pictureUrl (u) { try { const m = u.models?.find(x => x.role === 'rank') || u.models?.[0]; const k = manifest && spriteKey(u, m, manifest); return k && manifest[k] ? `/dw/images/${manifest[k].file}` : null } catch { return null } },
    // zoom by `factor` about the middle of the screen (the battle screen's zoom keys), within the wheel's limits
    zoomBy (factor) {
      const c = { x: app.screen.width / 2, y: app.screen.height / 2 }
      const before = toTable(c.x, c.y)
      ppi = Math.max(4, Math.min(80, ppi * factor))
      pan = { x: c.x - before.x * ppi, y: c.y - before.y * ppi }
      userZoomed = true
      redraw()
    },
    select (u) { selected = u; redraw() },
    setHighlights (m) { highlights = m; redraw() },
    setGhosts (g) { ghosts = g; redraw() },
    setLines (l) { lines = l; redraw() },
    setCircles (c) { circles = c; redraw() },
    setGuides (g) { guides = g; redraw() },
    clearOverlays () { ghosts = []; lines = []; circles = []; guides = null; highlights = new Map(); redraw() },
    home () { userZoomed = false; fit(); redraw() },
    // the camera: close in on table point `p` (`zoom` times the whole-table view), or glide back to the whole table
    zoomTo (p, zoom = 2.5, ms = 900) {
      const f = fitTarget(); const z = f.ppi * zoom
      const c = { x: f.pan.x + TABLE.w * f.ppi / 2, y: f.pan.y + TABLE.h * f.ppi / 2 }
      userZoomed = true
      return glideCamera({ ppi: z, pan: { x: c.x - p.x * z, y: c.y - p.y * z } }, ms)
    },
    zoomHome (ms = 900) { userZoomed = false; return glideCamera(fitTarget(), ms) },
    // waits for every arrow, bolt and flame on the table to finish (the shoot button waits on it, so the dead
    // are taken away after the missiles reach them)
    settle: cap => Promise.all([shotFx.settle(cap), spellFx.settle(cap)]),
    // a spell's look on the table; resolves when it strikes (view/spellFx.js)
    castSpellFx: e => spellFx.cast(e),
    // a spell dispelled: it gathers at the caster and breaks apart (view/spellFx.js)
    dispelSpellFx: e => (extraOn('dispelFx') ? spellFx.dispel(e) : Promise.resolve()),
    // a spell not cast: it gutters over its caster (view/spellFx.js)
    fizzleSpellFx: e => { if (!extraOn('fizzleFx')) return Promise.resolve(); return spellFx.fizzle(e) },
    get shotsFlying () { return shotFx.busy },
    toScreen,
    unitAt,
    get ppi () { return ppi },
    // how many units are sliding now (the glide), for the harnesses
    get gliding () { return glides.size },
    hasSprites: () => !!manifest
  }
}
