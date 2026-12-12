// THE MUSIC VOLUME SLIDER, applied to every song. Each music player (src/ui/music.js, src/shared/listMusic.js,
// src/shared/battleMusic.js, src/shared/menuMusic.js) works out the loudness it wants for a song (its fades, its matching of one song's
// loudness to another's) and hands it to setLevel() instead of writing audio.volume itself. setLevel keeps that
// wanted level on the audio element and plays it at the slider's share of it. levelOf() reads the wanted level back,
// so a fade carries on from where it really was, not from the scaled-down number.
//
// Moving the slider changes every song that is playing at once.

import { musicVolume } from './options.js'

const BASE = Symbol('wanted level')
const playing = new Set()

const share = () => (musicVolume() / 100) ** 2 // squared: the ear hears loudness roughly that way

// Play `audio` at `level` (0 to 1) of its full loudness, scaled by the slider.
export function setLevel (audio, level) {
  audio[BASE] = level
  playing.add(audio)
  audio.volume = Math.max(0, Math.min(1, level * share()))
}

// The level last asked for (before the slider's scaling).
export function levelOf (audio) { return audio[BASE] ?? audio.volume }

// A song that has stopped for good is forgotten.
export function forget (audio) { playing.delete(audio) }

if (typeof window !== 'undefined') {
  window.addEventListener('dw:volume', () => {
    for (const a of playing) a.volume = Math.max(0, Math.min(1, (a[BASE] ?? 0) * share()))
  })
}
