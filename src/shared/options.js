// THE PLAYER'S OPTIONS (the Options screen, src/ui/options.js), kept in this browser's localStorage so they are
// remembered next time. Decoration only: none decides anything in a battle, and none uses the game's dice.

const SURROUND_KEY = 'dw.surround'

// (localStorage can be refused, e.g. a private window with storage blocked: then the default is used)
const read = key => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key, value) => { try { localStorage.setItem(key, value) } catch {} }

// ---- what lies around the table (src/view/surrounds.js SURROUNDS draws each) ----
export const SURROUND_IDS = ['off', 'clouds', 'dusk', 'cycle', 'sea', 'field', 'pond']
export function surround () {
  const id = read(SURROUND_KEY)
  return SURROUND_IDS.includes(id) ? id : 'clouds'
}
export function setSurround (id) { if (SURROUND_IDS.includes(id)) write(SURROUND_KEY, id) }

// ---- the table music: the songs in sound_screen/dawnwars/battle/, shuffled, while a battle is on the table ----
const TABLE_MUSIC_KEY = 'dw.tableMusic'
export function tableMusicOn () { return read(TABLE_MUSIC_KEY) !== 'off' }
export function setTableMusicOn (on) { write(TABLE_MUSIC_KEY, on ? 'on' : 'off') }
