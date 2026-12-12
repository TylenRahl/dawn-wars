// A START SCREEN'S MUSIC, AND THE DAY AND NIGHT THAT FOLLOW IT: Alien StruggleMain for the first
// play and the intro, then Alien Struggle looping at half volume. Exports the start / quiet / duck /
// stop controls, introMusic(), whenMenuSongEnds() and QUIET_VOLUME. In this game only QUIET_VOLUME
// is used (by shared/listMusic.js, to match its level); src/ui/music.js has this game's own menu music.
//
// The files are in sound_screen/start screen/, and Vite bundles them from there
// (the `?url` import gives the hashed path in a build and the real one under `npm run dev`).
//
// THE MUSIC IS THE CLOCK. The battlefield asks `light()` every frame and gets its darkness
// from how far into the track the audio element actually is — not from a timer started
// beside it. A timer drifts from the audio the moment the tab stalls or the file buffers,
// and "dusk at 7 seconds" is a promise about the song.
//
// NO SOUND BEFORE A CLICK OR A KEY. Browsers refuse to start audio a page has not been
// touched by, so on a fresh load the music waits for the first pointer press or key, and
// the battlefield holds at daylight until it starts, so dusk still lands on 7 seconds of
// the song. With the menu sound set to Off the same timeline runs silently from a plain
// clock instead. While it waits, the label under the title says so.
//
// IT BUILDS UP. The first play
// rises from silence to full over its first FADE_IN seconds, read off the song's own
// position like the light. The repeats play at full: they follow on from a song already
// playing.
//
// Decoration. It decides nothing and reads no game state.
// The songs are NOT in the repository (see TRACKS.md in sound_screen/start screen/ and CREDITS.md). Each is looked up by
// its file name, so this music is silent until someone puts them back (listed just below).
// SONGS FOR sound_screen/start screen/ (not in the repository; see TRACKS.md there): file name, music video track, start time
//   Alien StruggleMain.mp3   track 01 (00:00)
//   Alien Struggle.mp3   track 02 (00:53)
// (end of the list)
const START = import.meta.glob('../../sound_screen/start screen/*.mp3', { query: '?url', import: 'default', eager: true })
const named = file => Object.entries(START).find(([path]) => path.endsWith('/' + file))?.[1] ?? null
const songUrl = named('Alien StruggleMain.mp3')
const quietUrl = named('Alien Struggle.mp3')
import { setLevel, levelOf } from './volume.js'
import { menuMusicOn } from './theme.js'

const VOLUME = 0.6
const TRANSITION = 7 // seconds for dusk and for dawn
const FADE_IN = 10 // seconds for the first play to rise from silence to VOLUME
const SONG_S = 42.432 // Alien StruggleMain.mp3, measured with ffprobe

// EVERY PLAY THE SAME: daylight 0–7 s, dusk 7–14 s, night until 35 s, then dawn over the
// last 7 s, so the song's end comes back round to the daylight it starts in and the repeat
// has no jump.
const FIRST = [
  { at: 0, dark: 0 },
  { at: 7, dark: 0 },
  { at: 14, dark: 1 },
  { at: SONG_S - TRANSITION, dark: 1 },
  { at: SONG_S, dark: 0 }
]
const REPEAT = FIRST

// THE START SCREEN'S FIRST VISIT: Alien StruggleMain once through. Daylight to 13 s,
// dusk over 7 s to full night at 20 s, night until the last 7 s, dawn to the end so Alien
// Struggle takes over in daylight. FIRST above stays as it was: the intro's (introMusic).
const START_FIRST = [
  { at: 0, dark: 0 },
  { at: 13, dark: 0 },
  { at: 20, dark: 1 },
  { at: SONG_S - TRANSITION, dark: 1 },
  { at: SONG_S, dark: 0 }
]

const ease = x => x * x * (3 - 2 * x)

// darkness 0 (day) to 1 (night) and the label under the title, `s` seconds into a track
function lightAt (keys, s) {
  let i = 0
  while (i + 1 < keys.length && keys[i + 1].at <= s) i++
  const from = keys[i]
  const to = keys[i + 1]
  if (!to || to.dark === from.dark) {
    return { dark: from.dark, name: from.dark === 1 ? 'Night fight' : 'Daylight' }
  }
  const f = ease((s - from.at) / (to.at - from.at))
  return { dark: from.dark + (to.dark - from.dark) * f, name: to.dark > from.dark ? 'Dusk' : 'Dawn' }
}

// TWO SONGS FOR THE MENUS.
//   - The start screen's first visit: Alien StruggleMain, its day and night following it.
//   - Leaving it for settings, the army lists or the drawer (quietMenuMusic): StruggleMain
//     fades into Alien Struggle over CROSSFADE seconds, and that loops at half the volume.
//   - Back on the start screen it plays on, and the battlefield keeps its ORIGINAL timer
//     (light() is null).
//   - The choose-a-battle screen has the battle music (stopMenuMusic here); back
//     from it is Alien Struggle again, at half volume.
// StruggleMain does not come back until the page is reloaded.
export const QUIET_VOLUME = VOLUME * 0.5
const CROSSFADE = 3 // seconds
// ONE LOOPING SONG FOR THE MENUS: Alien Struggle, at QUIET_VOLUME (half) everywhere it plays: after StruggleMain ends on
// the start screen, on settings, the army lists and the drawer, and back on the start screen. The start screen's day and night keep their own original
// timer (light() is null). StruggleMain is the intro's, and only plays when the intro is
// watched (Settings > Watch the intro): introMusic().
let current = null    // StruggleMain, while the intro is being watched
let loop = null       // Alien Struggle
let wanted = VOLUME   // the level Alien Struggle is heading for
let loopPlaying = false // Alien Struggle has really started (play() was not refused)
let waiting = []        // startMenuMusic's whenPlaying callbacks, until it has

const NO_LIGHT = { light: () => null, stop () {}, stopped: () => false, sound: false, time: () => null, follow () {}, seek () {} }

// The start screen. The FIRST visit since the page loaded plays Alien StruggleMain once through,
// its day and night following the song (START_FIRST), and when it ends Alien Struggle loops on
// at half (QUIET_VOLUME) and the battlefield goes back to its own timer. Every later visit is
// Alien Struggle at half, carrying on at the level it was.
//
// `whenPlaying(fn)` calls fn once the music is really heard — at once if it already is, or if
// there will be no sound (the setting is off) — so the battlefield's entrance waits for the
// music. When the browser refuses sound
// until a click, that is the first click (the start screen's PRESS ANY KEY).
let mainHeard = false // StruggleMain has had its one start-screen play since the page loaded
export function startMenuMusic () {
  const whenPlaying = fn => {
    if (loopPlaying || current?.playing() || (!loop && !current)) fn()
    else waiting.push(fn)
  }
  if (!mainHeard && !loop && !current && menuMusicOn() && typeof Audio !== 'undefined' && songUrl) {   // no song file: as if the music were off
    mainHeard = true
    wanted = VOLUME
    const main = newMenuMusic({
      keys: START_FIRST,
      once: true,
      onPlaying: heard,
      // the song has finished: Alien Struggle takes over (it rises over CROSSFADE)
      onEnd: () => { if (current === main) { current = null; handOver(QUIET_VOLUME) } }
    })
    current = main
    return { ...main, whenPlaying }
  }
  handOver(QUIET_VOLUME)
  return { ...NO_LIGHT, whenPlaying }
}

// the music is really playing: everything waiting on whenPlaying goes
function heard () {
  for (const fn of waiting.splice(0)) fn()
}

// Settings, the army lists, the drawer: Alien Struggle at half.
export function quietMenuMusic (seconds = CROSSFADE) {
  handOver(QUIET_VOLUME, seconds)
}

// The army lists (shared/listMusic.js): Alien Struggle sinks to silence over `seconds` and keeps
// its place, so quietMenuMusic brings it back up where it was rather than from the top.
export function duckMenuMusic (seconds = CROSSFADE) {
  wanted = 0
  const main = current
  current = null
  if (main && !main.stopped()) main.fadeOut(seconds)
  loop?.level(0, seconds)
}

// THE BUILDER WAITS FOR ALIEN STRUGGLE to play out before its own music. Alien Struggle stops looping and plays on to its end (it is
// 1 min 43 s), is stopped there, and `fn` is called. With Alien Struggle not playing (the
// setting off, no click yet, or StruggleMain still on), `fn` is called at once. Returns the
// cancel, for leaving before the end: Alien Struggle goes on looping as before.
export function whenMenuSongEnds (fn) {
  if (current || !loop?.finishThen(fn)) { fn(); return () => {} }
  const mine = loop
  return () => mine.keepLooping()
}

// Alien Struggle to `level`. If the intro's StruggleMain is playing, it fades out once Alien
// Struggle has really started, so a file still loading leaves no silent gap between them.
// Already heading for that level (back from the army lists, rising over their slower
// crossfade), the ramp under way is left alone rather than restarted at a different pace.
function handOver (level, seconds = CROSSFADE) {
  const same = wanted === level
  wanted = level
  const main = current
  current = null
  const fadeMain = () => { if (main && !main.stopped()) main.fadeOut(seconds) }
  if (!playLoop(fadeMain)) { if (!same) loop?.level(level, seconds); fadeMain() }
}

// The intro: Alien Struggle stops and StruggleMain plays, its own clock
// the intro's (time(), follow(), seek()).
export function introMusic () {
  loop?.stop()
  loop = null
  current?.stop()
  // held until the intro's Begin (or Skip) starts it, so it does not play under the warning
  current = newMenuMusic({ hold: true })
  return current
}

// Silence: the choose-a-battle screen, and Settings > Menu music > Off.
export function stopMenuMusic () {
  current?.stop()
  current = null
  loop?.stop()
  loop = null
}

// Alien Struggle, looping, rising from silence to `wanted` over CROSSFADE when it starts and
// moving to any new level over CROSSFADE after. `onPlaying` is called once it has started.
// Returns false when it does not start (the setting is off, or it is already playing).
function playLoop (onPlaying = null) {
  if (loop || !menuMusicOn() || typeof Audio === 'undefined' || !quietUrl) return false
  const audio = new Audio(quietUrl)
  audio.loop = true
  setLevel(audio, 0)
  let ramp = null
  let stopped = false
  let playing = false
  const gesture = () => { removeGesture(); begin() }
  const removeGesture = () => {
    document.removeEventListener('pointerdown', gesture)
    document.removeEventListener('keydown', gesture)
  }
  // squared on the way up, as every fade here: the ear hears loudness roughly that way
  function rampTo (target, seconds = CROSSFADE) {
    if (ramp !== null) clearInterval(ramp)
    const from = levelOf(audio)
    const t0 = performance.now()
    ramp = setInterval(() => {
      const f = Math.min(1, (performance.now() - t0) / 1000 / seconds)
      setLevel(audio, from + (target - from) * f * f)
      if (f >= 1) { clearInterval(ramp); ramp = null }
    }, 50)
  }
  function begin () {
    if (stopped) return
    audio.play().then(() => {
      playing = true
      loopPlaying = true
      onPlaying?.()
      heard()
      rampTo(wanted)
    }).catch(() => {
      // refused: no click yet. Try again on the first one.
      document.addEventListener('pointerdown', gesture, { once: true })
      document.addEventListener('keydown', gesture, { once: true })
    })
  }
  begin()
  // whenMenuSongEnds: called at the end of the play under way, instead of looping
  let then = null
  audio.addEventListener('ended', () => {
    if (stopped || !then) return
    const fn = then
    then = null
    if (loop === self) loop = null
    self.stop()
    fn()
  })
  const self = {
    level (target, seconds = CROSSFADE) { if (playing && !stopped) rampTo(target, seconds) },
    finishThen (fn) {
      if (!playing || stopped) return false
      then = fn
      audio.loop = false
      return true
    },
    keepLooping () {
      then = null
      audio.loop = true
    },
    stop () {
      stopped = true
      loopPlaying = false
      waiting = []
      removeGesture()
      if (ramp !== null) clearInterval(ramp)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
  }
  loop = self
  return true
}

// `keys`: the first play's day and night. `once`: play through one time only (the start
// screen's first visit), then stop, call `onEnd`, and give light() null. `onPlaying`: called
// when the song really starts.
function newMenuMusic ({ hold = false, keys = FIRST, once = false, onEnd = null, onPlaying = null } = {}) {
  const sound = menuMusicOn() && typeof Audio !== 'undefined' && !!songUrl   // no song file: the same timeline, silent
  const song = sound ? new Audio(songUrl) : null
  let first = true // the first play has its own day and night, and the fade
  let started = false
  let stopped = false
  let fade = null

  // with no sound, the same timeline from a plain clock, a song's length at a time
  const t0 = performance.now()

  if (sound) {
    setLevel(song, 0)
    // NOT `loop = true`: a looping element never fires `ended`, and the end of the first
    // play is where its day and night hand over to the repeats'.
    song.addEventListener('ended', () => {
      if (stopped) return
      if (once) { stop(); onEnd?.(); return }
      first = false
      song.currentTime = 0
      song.play().catch(() => {})
    })
  }

  const gesture = () => { removeGesture(); begin() }
  const removeGesture = () => {
    document.removeEventListener('pointerdown', gesture)
    document.removeEventListener('keydown', gesture)
  }

  // THE INTRO'S CLOCK. While the intro plays, a song the browser held
  // back until a click starts at the intro's second, not at 0, so sound and picture agree.
  let introClock = null

  // squared, because the ear hears loudness roughly that way: a straight line in volume
  // sounds like it arrives almost at once and then barely moves. Timed from when it began to
  // play, so a song started late by the intro (or put back to its start) still builds up.
  function buildUp () {
    if (fade !== null) clearInterval(fade)
    const from = performance.now()
    fade = setInterval(() => {
      const f = first ? Math.min(1, (performance.now() - from) / 1000 / FADE_IN) : 1
      setLevel(song, VOLUME * f * f)
      if (f >= 1) { clearInterval(fade); fade = null }
    }, 50)
  }

  function begin () {
    if (stopped || started) return
    if (introClock) song.currentTime = Math.min(SONG_S - 0.5, Math.max(0, introClock()))
    song.play().then(() => {
      started = true
      buildUp()
      onPlaying?.()
    }).catch(() => {
      // refused: no click yet. Try again on the first one.
      document.addEventListener('pointerdown', gesture, { once: true })
      document.addEventListener('keydown', gesture, { once: true })
    })
  }
  if (sound && !hold) begin()

  function light () {
    if (!sound) {
      const s = (performance.now() - t0) / 1000
      return s < SONG_S ? lightAt(keys, s) : lightAt(REPEAT, (s - SONG_S) % SONG_S)
    }
    if (once && stopped) return null
    // the start screen says PRESS ANY KEY itself
    if (!started) return { dark: 0, name: once ? 'Daylight' : 'Click for music' }
    return lightAt(first ? keys : REPEAT, song.currentTime)
  }

  function stop () {
    stopped = true
    removeGesture()
    if (fade !== null) clearInterval(fade)
    if (!song) return
    song.pause()
    song.removeAttribute('src')
    song.load()
  }

  // Down to silence over `seconds`, then stopped: the first half of the crossfade.
  function fadeOut (seconds) {
    if (!song || stopped) return stop()
    if (fade !== null) clearInterval(fade)
    removeGesture()
    const from = levelOf(song)
    const t0 = performance.now()
    fade = setInterval(() => {
      const f = Math.min(1, (performance.now() - t0) / 1000 / seconds)
      setLevel(song, from * (1 - f) * (1 - f))
      if (f >= 1) stop()
    }, 50)
  }

  // For the intro: the song's position in seconds while it is playing its first time through,
  // else null; and the intro's own clock, for a late start.
  const time = () => (sound && started && !stopped && first && !song.paused ? song.currentTime : null)
  const follow = clock => { introClock = clock }
  // the intro's Begin: the song to `seconds`, building up again from silence
  const seek = seconds => {
    if (!sound || stopped) return
    song.currentTime = seconds
    if (started) buildUp()
  }

  // `start`: a held song begins (the intro's Begin).
  const start = () => { if (sound) begin() }

  const playing = () => started && !stopped

  return { light, stop, fadeOut, time, follow, seek, start, playing, stopped: () => stopped, sound }
}
