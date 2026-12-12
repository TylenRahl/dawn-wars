// THE KEYBOARD: which key does what on the battle screen, changed on the Options screen's Keyboard section
// (src/ui/options.js) and kept in this browser. A layout (QWERTY or AZERTY) sets them all at once; any one can then be
// changed by pressing the key wanted. The arrow keys always pan as well, whatever is chosen.
//
// Keys are stored as the character the key types (KeyboardEvent.key, lower case), so a layout's own letters work:
// on an AZERTY keyboard the key marked Z gives 'z'. Read by src/view/board.js (panning), src/ui/battle.js (zoom, the
// whole table, turning a unit being placed) and src/ui/phases.js (turning a unit in a free move).

const KEYS_KEY = 'dw.keys'

// every action that has a key: its id, its name on the Options screen, and the key on each layout
export const KEY_ACTIONS = [
  { id: 'panUp', label: 'Move the view up', qwerty: 'w', azerty: 'z' },
  { id: 'panLeft', label: 'Move the view left', qwerty: 'a', azerty: 'q' },
  { id: 'panDown', label: 'Move the view down', qwerty: 's', azerty: 's' },
  { id: 'panRight', label: 'Move the view right', qwerty: 'd', azerty: 'd' },
  { id: 'zoomIn', label: 'Zoom in', qwerty: 'q', azerty: 'a' },
  { id: 'zoomOut', label: 'Zoom out', qwerty: 'e', azerty: 'e' },
  { id: 'home', label: 'Show the whole table', qwerty: 'home', azerty: 'home' },
  { id: 'panels', label: 'Hide or show all the panels', qwerty: 'h', azerty: 'h' },
  { id: 'turnLeft', label: 'Turn a unit left (while placing or turning it)', qwerty: 'q', azerty: 'a' },
  { id: 'turnRight', label: 'Turn a unit right (while placing or turning it)', qwerty: 'e', azerty: 'e' }
]
export const LAYOUTS = [
  { id: 'qwerty', label: 'QWERTY (W A S D)' },
  { id: 'azerty', label: 'AZERTY (Z Q S D)' }
]
// Two actions may share a key only as these pairs do: zooming and turning a unit, which never happen at once (a unit
// being turned takes the key; otherwise it zooms).
const MAY_SHARE = [['zoomIn', 'turnLeft'], ['zoomOut', 'turnRight'], ['zoomIn', 'turnRight'], ['zoomOut', 'turnLeft']]

const read = () => { try { return JSON.parse(localStorage.getItem(KEYS_KEY) || '{}') || {} } catch { return {} } }
const write = map => { try { localStorage.setItem(KEYS_KEY, JSON.stringify(map)) } catch {} }

// the key name stored for an event: the character typed, lower case ('w', 'home', 'arrowup')
export const keyOf = e => (e.key || '').toLowerCase()

// The whole map now: { panUp: 'w', ... } (the QWERTY layout for any action not set)
export function keyMap () {
  const saved = read()
  return Object.fromEntries(KEY_ACTIONS.map(a => [a.id, typeof saved[a.id] === 'string' && saved[a.id] ? saved[a.id] : a.qwerty]))
}
// whether event `e` is the key for `action`
export function isKey (e, action) { return keyOf(e) === keyMap()[action] }

// Set one action's key. Returns null when done, or the name of the action that already has that key (it is not set).
export function setKey (action, key) {
  const map = keyMap()
  const clash = KEY_ACTIONS.find(a => a.id !== action && map[a.id] === key && !MAY_SHARE.some(([x, y]) => (x === action && y === a.id) || (y === action && x === a.id)))
  if (clash) return clash.label
  write({ ...map, [action]: key })
  return null
}
// Set every key from a layout (LAYOUTS).
export function useLayout (layout) { write(Object.fromEntries(KEY_ACTIONS.map(a => [a.id, a[layout] || a.qwerty]))) }

// How a key is shown: 'W', 'Home', 'Space'
export function keyLabel (key) {
  if (key === ' ') return 'Space'
  if (key.length === 1) return key.toUpperCase()
  return key.charAt(0).toUpperCase() + key.slice(1)
}
