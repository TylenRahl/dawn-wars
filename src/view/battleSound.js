// THE BATTLE'S SOUNDS: the table-top noises of a battle, made by the browser's Web Audio as they play (no sound files,
// so nothing here belongs to anyone else). Each is a few oscillators and bursts of noise shaped by filters and fading
// volumes:
//   dice      the dice rattling in the hand and tumbling onto the table (every roll the dice strip shows)
//   arrows    a volley of bows: strings, a rush of air, arrows striking
//   bolt      crossbows and bolt throwers: a heavy thunk
//   bullet    handguns and pistols: a crack of black powder
//   javelin   javelins, axes, stones and darts thrown: a swish
//   cannon    a cannon's boom and its roll of echo
//   lob       a catapult or stone thrower: the arm's creak, then the stone landing
//   breath    a dragon's or a monster's breath: a roar of fire
//   spell     a spell cast: a rising shimmer
//   clash     close combat beginning: blades ringing on blades and shields
//   march     a unit moving: footsteps on turf for as long as it slides
// This game plays the shots (view/board.js game.onShot, through shotSound) and the clash of a combat beginning; the
// others are here ready to be hooked up.
// The Options screen turns them on or off and sets their loudness (src/shared/options.js battleSoundOn,
// battleSoundVolume). Decoration only: it decides nothing and never uses the game's dice (its randomness is
// Math.random, which is safe here because no rule reads it).

import { battleSoundOn, battleSoundVolume } from '../shared/options.js'

let ctx = null
let master = null
let noiseBuffer = null

// The audio context, made the first time a sound plays (a browser lets it start only after a click on the page, which
// a battle always has had). Null where the browser has no Web Audio.
function audio () {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx }
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  master = ctx.createGain()
  master.connect(ctx.destination)
  // one second of white noise, the raw stuff of rattles, rushes and booms
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = noiseBuffer.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return ctx
}

// the Options screen's loudness, squared as the ear hears it
const level = () => (battleSoundVolume() / 100) ** 2

// ---- the building blocks: each schedules one sound `at` seconds from now ----

// a burst of noise through a filter: `type` 'lowpass', 'highpass' or 'bandpass' at `freq` Hz, rising in `attack` s and
// dying away over `decay` s, `gain` loud
function noise ({ at = 0, freq = 1000, q = 1, type = 'bandpass', attack = 0.005, decay = 0.2, gain = 0.5, sweepTo = null }) {
  const t = ctx.currentTime + at
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer
  src.loop = true
  const f = ctx.createBiquadFilter()
  f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + attack + decay)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  src.connect(f).connect(g).connect(master)
  src.start(t, Math.random() * 0.5)
  src.stop(t + attack + decay + 0.05)
}

// a tone: `wave` 'sine', 'triangle', 'square' or 'sawtooth' from `freq` (gliding to `to`), dying away over `decay` s
function tone ({ at = 0, freq = 440, to = null, wave = 'sine', attack = 0.003, decay = 0.3, gain = 0.3 }) {
  const t = ctx.currentTime + at
  const o = ctx.createOscillator()
  o.type = wave
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + attack + decay + 0.05)
}

const rand = (a, b) => a + Math.random() * (b - a)

// ---- the sounds ----
const SOUNDS = {
  // `n` dice: a shake in the hand, then each die clicking down and tumbling to rest
  dice (n = 2) {
    const k = Math.max(1, Math.min(8, n))
    for (let i = 0; i < 5; i++) noise({ at: i * 0.045, freq: rand(2500, 4000), q: 4, decay: 0.03, gain: 0.12 })
    for (let d = 0; d < k; d++) {
      const t0 = 0.28 + rand(0, 0.08) + d * 0.02
      for (let b = 0; b < 4; b++) noise({ at: t0 + b * (0.06 - b * 0.008), freq: rand(1800, 3200), q: 6, decay: 0.025, gain: 0.25 / (b + 1) })
      tone({ at: t0, freq: rand(700, 1100), wave: 'triangle', decay: 0.04, gain: 0.05 })
    }
  },
  // a volley of `n` bows: the strings, the air, the arrows thudding in
  arrows (n = 10) {
    const k = Math.max(2, Math.min(12, Math.round(n / 2)))
    for (let i = 0; i < k; i++) tone({ at: rand(0, 0.12), freq: rand(110, 160), to: 60, wave: 'triangle', decay: 0.12, gain: 0.08 })
    noise({ at: 0.05, freq: 1200, q: 0.8, attack: 0.25, decay: 0.45, gain: 0.25, sweepTo: 500 })
    for (let i = 0; i < k; i++) noise({ at: 0.75 + rand(0, 0.25), freq: rand(300, 600), q: 2, decay: 0.06, gain: 0.2 })
  },
  // crossbows and bolt throwers: a hard release and a deep thunk
  bolt (n = 1) {
    for (let i = 0; i < Math.min(6, n); i++) { tone({ at: i * 0.06, freq: 180, to: 55, wave: 'square', decay: 0.09, gain: 0.08 }); noise({ at: i * 0.06, freq: 900, q: 3, decay: 0.05, gain: 0.2 }) }
    noise({ at: 0.55, freq: 250, q: 2, decay: 0.12, gain: 0.35 })
  },
  // handguns and pistols: black powder cracks, a little ragged
  bullet (n = 1) {
    for (let i = 0; i < Math.min(8, n); i++) {
      const t = i * rand(0.04, 0.09)
      noise({ at: t, freq: 2000, type: 'lowpass', attack: 0.002, decay: 0.25, gain: 0.45, sweepTo: 300 })
      tone({ at: t, freq: 120, to: 40, decay: 0.18, gain: 0.2 })
    }
  },
  // thrown things: a swish through the air
  javelin (n = 1) {
    for (let i = 0; i < Math.min(6, n); i++) noise({ at: i * 0.07, freq: 1500, q: 1.5, attack: 0.08, decay: 0.2, gain: 0.18, sweepTo: 700 })
  },
  // a cannon: the boom, then its echo rolling away
  cannon () {
    noise({ freq: 1500, type: 'lowpass', attack: 0.003, decay: 0.9, gain: 0.8, sweepTo: 80 })
    tone({ freq: 70, to: 30, decay: 0.8, gain: 0.6 })
    noise({ at: 0.35, freq: 300, type: 'lowpass', attack: 0.1, decay: 1.4, gain: 0.25, sweepTo: 60 })
  },
  // a stone thrower: the arm creaking and swinging, then the stone landing
  lob () {
    tone({ freq: 220, to: 160, wave: 'sawtooth', attack: 0.05, decay: 0.25, gain: 0.05 })
    noise({ at: 0.15, freq: 600, q: 1, attack: 0.05, decay: 0.3, gain: 0.25, sweepTo: 250 })
    noise({ at: 1.1, freq: 400, type: 'lowpass', decay: 0.5, gain: 0.6, sweepTo: 80 })
    tone({ at: 1.1, freq: 60, to: 35, decay: 0.4, gain: 0.4 })
  },
  // breath: a roar of fire swelling and dying
  breath () {
    noise({ freq: 400, type: 'lowpass', attack: 0.25, decay: 1.2, gain: 0.6, sweepTo: 1800 })
    noise({ at: 0.1, freq: 2500, q: 0.7, attack: 0.3, decay: 1, gain: 0.15 })
  },
  // a spell: a shimmer rising, with sparkles
  spell () {
    for (let i = 0; i < 3; i++) tone({ at: i * 0.04, freq: 300 * (i + 1), to: 900 * (i + 1), wave: 'sine', attack: 0.3, decay: 0.7, gain: 0.08 })
    for (let i = 0; i < 10; i++) tone({ at: 0.2 + rand(0, 0.7), freq: rand(1800, 3600), decay: 0.12, gain: 0.04 })
  },
  // close combat: blades ringing on blades and shields, a few blows
  clash () {
    for (let b = 0; b < 4; b++) {
      const t = b * rand(0.18, 0.3)
      noise({ at: t, freq: rand(2500, 4500), q: 3, decay: 0.08, gain: 0.35 })
      for (const f of [1, 2.76, 5.4]) tone({ at: t, freq: rand(500, 900) * f, wave: 'sine', decay: rand(0.25, 0.5), gain: 0.05 / f })
      if (b % 2) noise({ at: t + 0.02, freq: 200, q: 1.5, decay: 0.1, gain: 0.25 }) // a blow on a shield
    }
  },
  // a unit moving for `seconds`: soft footsteps on turf
  march (seconds = 1) {
    const steps = Math.max(2, Math.min(16, Math.round(seconds * 3)))
    for (let i = 0; i < steps; i++) noise({ at: i / 3 + rand(-0.02, 0.02), freq: rand(160, 260), q: 1.2, decay: 0.08, gain: 0.18 })
  }
}

// Play sound `name` (SOUNDS) with its argument, if battle sounds are on. Never throws: a sound that cannot play is skipped.
// (the same sound twice within GAP ms is heard once: an action rolling dice ten times, or ten units starting to slide
// together, would otherwise be a din)
const GAP = { dice: 150, march: 250, clash: 400 }
const lastPlayed = {}
export function battleSound (name, arg) {
  try {
    if (!battleSoundOn() || !SOUNDS[name]) return
    const now = performance.now()
    if (GAP[name] && now - (lastPlayed[name] ?? -Infinity) < GAP[name]) return
    lastPlayed[name] = now
    if (!audio()) return
    master.gain.value = level()
    SOUNDS[name](arg)
  } catch (e) { console.warn('battle sound', name, e) }
}

// The sound for a shot the engine reports (game.onShot, drawn by view/shotFx.js): by the weapon's missile (shotFx.js
// missileOf) for a volley, or by the shot's kind.
export function shotSound (e0, missileOf) {
  // (a bolt going through the ranks sounds as one bolt)
  shotSoundOf(e0.kind === 'pierce' ? { ...e0, kind: 'volley', shots: 1, hits: 1 } : e0, missileOf)
}
function shotSoundOf (e, missileOf) {
  if (e.kind === 'cannon') return battleSound('cannon')
  if (e.kind === 'lob') return battleSound('lob')
  if (e.kind === 'breath') return battleSound('breath')
  if (e.kind !== 'volley' || !e.shots) return
  const m = missileOf(e.weapon, e.key)
  if (m === 'arrow') battleSound('arrows', e.shots)
  else if (m === 'bolt' || m === 'bigbolt') battleSound('bolt', e.shots)
  else if (m === 'bullet') battleSound('bullet', e.shots)
  else if (m === 'magic') battleSound('spell')
  else if (m === 'bomb') battleSound('cannon')
  else battleSound('javelin', e.shots)
}
