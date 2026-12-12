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

// ---- the battle's table-top sounds (src/view/battleSound.js): on or off, and how loud, 0 to 100 ----
const BATTLE_SOUND_KEY = 'dw.battleSound'
const BATTLE_SOUND_VOLUME_KEY = 'dw.battleSoundVolume'
export function battleSoundOn () { return read(BATTLE_SOUND_KEY) !== 'off' }
export function setBattleSoundOn (on) { write(BATTLE_SOUND_KEY, on ? 'on' : 'off') }
export function battleSoundVolume () {
  const n = Number(read(BATTLE_SOUND_VOLUME_KEY))
  return read(BATTLE_SOUND_VOLUME_KEY) !== null && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 80
}
export function setBattleSoundVolume (n) { write(BATTLE_SOUND_VOLUME_KEY, String(Math.max(0, Math.min(100, Math.round(n))))) }

// ---- the music's loudness, 0 to 100 (src/shared/volume.js applies it to every song) ----
const VOLUME_KEY = 'dw.musicVolume'
export const DEFAULT_VOLUME = 80
export function musicVolume () {
  const n = Number(read(VOLUME_KEY))
  return read(VOLUME_KEY) !== null && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : DEFAULT_VOLUME
}
export function setMusicVolume (n) {
  write(VOLUME_KEY, String(Math.max(0, Math.min(100, Math.round(n)))))
  // (the songs already playing change at once: src/shared/volume.js listens for this)
  window.dispatchEvent(new Event('dw:volume'))
}

// ---- how big the table is drawn, and the unit names on it ----
// TABLE VIEW: 'fill' (default) fits the whole table to the window's height and lets the side panels float over its left
// and right edges, with slightly larger model pictures when zoomed out; 'panels' keeps it in the strip between them.
const VIEW_KEY = 'dw.tableView'
export const TABLE_VIEWS = [
  { id: 'fill', label: 'Fill the screen', note: 'The whole table as big as the window allows; the panels float over its edges (WASD moves the view)' },
  { id: 'panels', label: 'Between the panels', note: 'The whole table in the open middle, smaller, nothing under the panels' }
]
export function tableView () { return read(VIEW_KEY) === 'panels' ? 'panels' : 'fill' }
export function setTableView (id) { if (TABLE_VIEWS.some(v => v.id === id)) write(VIEW_KEY, id) }
// UNIT NAMES: a small plate over each unit with its name and models: when zoomed out (default), always, or never
const NAMES_KEY = 'dw.unitNames'
export const UNIT_NAMES = [
  { id: 'far', label: 'When zoomed out', note: 'Shown while the pictures are too small to tell apart; gone once you zoom in' },
  { id: 'always', label: 'Always' },
  { id: 'never', label: 'Never' }
]
export function unitNames () { const v = read(NAMES_KEY); return v === 'always' || v === 'never' ? v : 'far' }
export function setUnitNames (id) { if (UNIT_NAMES.some(v => v.id === id)) write(NAMES_KEY, id) }
// DEPLOYMENT: where the units still to place are listed: a tray of unit cards down the left of the table, or buttons in
// the side panel (src/ui/deployTray.js)
const DEPLOY_KEY = 'dw.deployLayout'
export const DEPLOY_LAYOUTS = [
  { id: 'tray', label: 'Tray on the left', note: 'A card for each unit still to place, with its picture, down the left of the table' },
  { id: 'panel', label: 'In the side panel', note: 'A button for each unit still to place, in the panel on the right' }
]
export function deployLayout () { return read(DEPLOY_KEY) === 'panel' ? 'panel' : 'tray' }
export function setDeployLayout (id) { if (DEPLOY_LAYOUTS.some(v => v.id === id)) write(DEPLOY_KEY, id) }

// THE BATTLE SCREEN'S EXTRAS, each with its own On / Off on the Options screen. All on unless turned off. Off puts back
// what was there before it.
export const EXTRAS = [
  { id: 'rollCard', name: 'Roll-off in the middle of the table', help: 'The two dice and the winner\'s choice on a card in the centre. Off: the question is only in the What now? panel.' },
  { id: 'spellMarks', name: 'Spell icons beside units', help: 'A gold star for a friendly spell on a unit, a purple skull for an enemy one. Off: only the unit\'s card lists them.' },
  { id: 'fizzleFx', name: 'Failed casting animation', help: 'A spell that is not cast gutters over its caster in smoke and falling sparks, under a red cross.' },
  { id: 'dispelFx', name: 'Dispel animation', help: 'A dispelled spell is seen gathering at its caster and breaking apart.' },
  { id: 'pierceFx', name: 'Bolts through the ranks', help: 'A bolt thrower\'s bolt is drawn going through each rank until it stops. Off: one bolt to the target.' },
  { id: 'magicPips', name: 'Cast pips on Wizards', help: 'Each Wizard that can cast has a Cast pip; pressing it spreads its spells around it. Off: cast from the What now? panel.' },
  { id: 'zoomIcons', name: 'Icons when zoomed out', help: 'Zoomed out, each unit shows a badge instead of its models: HQ, HERO, CORE, SPECIAL or RARE, a symbol for infantry, cavalry, monster, chariot or war machine, and an arrow if it shoots. Zoom in to see the models. Off: always the models.' },
  { id: 'fallFlash', name: 'Stars on the models that fall', help: 'A yellow and red star where each model that falls stood. Off: they vanish at once.' },
  { id: 'panicMarks', name: 'Panic mark on fleeing units', help: 'A red warning triangle over any unit that is running away. Rest the mouse on it to read what it means. Off: no mark.' },
  { id: 'joinedMarks', name: 'Crown on units with a character', help: 'A crown beside any unit a character is with: gold for the General, silver for another character. Off: no crown.' },
  { id: 'vanguardPips', name: 'Vanguard pips', help: 'Vanguard move and Stay tags over each Vanguard unit. Off: only the buttons in the What now? panel.' }
]
export const extraOn = id => read(`dw.extra.${id}`) !== 'off'
export function setExtra (id, on) { if (EXTRAS.some(x => x.id === id)) write(`dw.extra.${id}`, on ? 'on' : 'off') }

// THE "WHAT NOW?" PANEL: hidden unless the player has opened it (its tab on the battle screen and the Options screen set
// the same thing)
const WHAT_NOW_KEY = 'dw.whatNow'
export const whatNowShown = () => read(WHAT_NOW_KEY) === 'shown'
export function setWhatNowShown (on) { write(WHAT_NOW_KEY, on ? 'shown' : 'hidden') }

// ---- the weather round the table (view/surrounds.js): looks only. It falls round the table, never on it; its light
// falls on everything.
const WEATHER_KEY = 'dw.weather'
export const WEATHERS = [
  { id: 'auto', label: 'As the scene', note: 'Only the floating field has weather, and it changes by itself' },
  { id: 'changing', label: 'Changing', note: 'A new spell every half minute, whatever is round the table' },
  { id: 'clear', label: 'Clear' },
  { id: 'rain', label: 'Rain' },
  { id: 'storm', label: 'Storm', note: 'Heavy rain, dark light and lightning' },
  { id: 'fog', label: 'Fog' },
  { id: 'snow', label: 'Snow' }
]
export function weather () { const id = read(WEATHER_KEY); return WEATHERS.some(w => w.id === id) ? id : 'auto' }
export function setWeather (id) { if (WEATHERS.some(w => w.id === id)) write(WEATHER_KEY, id) }
