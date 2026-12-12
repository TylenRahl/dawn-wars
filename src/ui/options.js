// THE OPTIONS SCREEN, from the menu's Options button (main.js). Exports showOptions(host, { onBack }).
// DISPLAY: full screen, picture quality, the table's size and unit names; BATTLE SCREEN: where deployment is listed,
// the What now? panel and each extra on or off; SOUND: the music volume, battle music and battle sounds; TABLE: the
// scenery beyond the table's edge; KEYBOARD: the keys that move the view and turn a unit. Each is remembered in this
// browser (src/shared/options.js, theme.js, keys.js).

import { surround, setSurround, WEATHERS, weather, setWeather, tableMusicOn, setTableMusicOn, battleSoundOn, setBattleSoundOn, battleSoundVolume, setBattleSoundVolume, musicVolume, setMusicVolume, TABLE_VIEWS, tableView, setTableView, UNIT_NAMES, unitNames, setUnitNames, DEPLOY_LAYOUTS, deployLayout, setDeployLayout, EXTRAS, extraOn, setExtra, whatNowShown, setWhatNowShown } from '../shared/options.js'
import { RESOLUTIONS, resolution, setResolution } from '../shared/theme.js'
import { KEY_ACTIONS, LAYOUTS, keyMap, setKey, useLayout, keyLabel, keyOf } from '../shared/keys.js'
import { battleSound } from '../view/battleSound.js'
import { SURROUNDS, surroundThumb } from '../view/surrounds.js'

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) if (k) e.append(k); return e }

// A row of buttons, one per choice, the chosen one lit. `choices` [{ id, label, note }]; `onPick(id)` stores it.
function choiceRow (choices, current, onPick) {
  const row = el('div', { className: 'opt-choices' })
  const draw = chosen => {
    row.replaceChildren(...choices.map(c => {
      const b = el('button', { className: 'opt-choice' + (c.id === chosen ? ' chosen' : ''), textContent: c.label, title: c.note || '' })
      b.setAttribute('aria-pressed', String(c.id === chosen))
      b.onclick = () => { onPick(c.id); draw(c.id) }
      return b
    }))
  }
  draw(current)
  return row
}

// One setting: its name, a line saying what it does, and its control.
const setting = (name, help, control) => el('div', { className: 'opt-setting' },
  el('div', { className: 'opt-name' }, el('b', { textContent: name }), el('span', { textContent: help })), control)

// the battle sounds' loudness slider (a volley plays as it is let go, to hear it)
function fxVolume () {
  const text = el('span', { className: 'opt-volume-text', textContent: `${battleSoundVolume()}%` })
  const slider = el('input', { type: 'range', min: 0, max: 100, step: 5, value: battleSoundVolume() })
  slider.oninput = () => { setBattleSoundVolume(+slider.value); text.textContent = `${slider.value}%` }
  slider.onchange = () => battleSound('arrows', 8)
  return el('div', { className: 'opt-volume' }, slider, text)
}

const ON_OFF = [{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }]

// `host` the #options section; `onBack` back to the menu.
export function showOptions (host, { onBack }) {
  // full screen
  const fullButton = el('button', { className: 'opt-choice', id: 'opt-fullscreen' })
  const fullLabel = () => { fullButton.textContent = document.fullscreenElement ? 'Leave full screen' : 'Go full screen' }
  fullButton.onclick = async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen() } catch {}
    fullLabel()
  }
  document.addEventListener('fullscreenchange', fullLabel)
  fullLabel()

  // the music's loudness
  const volumeText = el('span', { className: 'opt-volume-text', textContent: `${musicVolume()}%` })
  const slider = el('input', { type: 'range', min: 0, max: 100, step: 5, value: musicVolume(), id: 'opt-volume' })
  slider.oninput = () => { setMusicVolume(+slider.value); volumeText.textContent = `${slider.value}%` }

  // KEYBOARD: a layout for all the keys at once, then each key: click it, then press the key wanted
  const keyRows = el('div', { className: 'opt-keys' })
  const keyMsg = el('div', { className: 'opt-key-msg', id: 'opt-key-msg' })
  let capture = null // the key press being waited for: () => remove its listener
  const stopCapture = () => { capture?.(); capture = null }
  const drawKeys = () => {
    const map = keyMap()
    keyRows.replaceChildren(...KEY_ACTIONS.map(a => {
      const b = el('button', { className: 'opt-choice opt-key', textContent: keyLabel(map[a.id]), title: 'Click, then press the key you want' })
      b.dataset.action = a.id
      b.onclick = () => {
        stopCapture()
        b.textContent = 'Press a key…'
        keyMsg.textContent = `Press the key for "${a.label}". Escape keeps ${keyLabel(map[a.id])}.`
        const onKey = e => {
          e.preventDefault(); e.stopPropagation()
          stopCapture()
          const k = keyOf(e)
          if (k === 'escape') { keyMsg.textContent = ''; drawKeys(); return }
          const clash = setKey(a.id, k)
          keyMsg.textContent = clash ? `${keyLabel(k)} is already "${clash}": change that one first.` : `${a.label}: ${keyLabel(k)}.`
          drawKeys()
        }
        window.addEventListener('keydown', onKey, true)
        capture = () => window.removeEventListener('keydown', onKey, true)
      }
      return el('div', { className: 'opt-key-row' }, el('span', { textContent: a.label }), b)
    }))
  }
  drawKeys()
  const layoutRow = el('div', { className: 'opt-choices' }, ...LAYOUTS.map(l => {
    const b = el('button', { className: 'opt-choice', textContent: l.label })
    b.onclick = () => { stopCapture(); useLayout(l.id); keyMsg.textContent = `Every key set for ${l.label}.`; drawKeys() }
    return b
  }))

  const back = el('button', { className: 'big', id: 'opt-back', textContent: 'Back to the menu', onclick: () => { stopCapture(); document.removeEventListener('fullscreenchange', fullLabel); onBack() } })
  // a button per surround, each with a little picture of it
  const aroundRow = el('div', { className: 'opt-tables' })
  const drawAround = chosen => {
    aroundRow.replaceChildren(...SURROUNDS.map(t => {
      const picture = el('canvas', { className: 'opt-around', width: 144, height: 96 })
      surroundThumb(t.id, picture)
      const b = el('button', { className: 'opt-table' + (t.id === chosen ? ' chosen' : ''), title: t.note }, picture, el('span', { textContent: t.label }))
      b.setAttribute('aria-pressed', String(t.id === chosen))
      b.onclick = () => { setSurround(t.id); drawAround(t.id) }
      return b
    }))
  }
  drawAround(surround())

  // THE SUB-MENUS: Screen, Table, Sound and Gameplay
  const section = (title, ...rows) => el('section', { className: 'opt-section' }, el('h3', { textContent: title }), ...rows)
  const extra = x => setting(x.name, x.help, choiceRow(ON_OFF, extraOn(x.id) ? 'on' : 'off', id => setExtra(x.id, id === 'on')))
  const seen = ['dispelFx', 'fizzleFx', 'pierceFx', 'fallFlash', 'spellMarks', 'panicMarks', 'joinedMarks', 'zoomIcons'] // (the marks and animations: how the table looks)
  const pages = [
    { id: 'screen', label: 'Screen', body: [
    section('Display',
      setting('Full screen', 'The game fills the whole monitor. Press Escape to leave it.', fullButton),
      setting('Resolution', 'How many pixels the table is drawn with: Low is lighter on an older computer, Standard is one pixel per screen pixel, Sharp uses your screen\'s full density, Ultra draws at twice the pixels on any screen.',
        choiceRow(RESOLUTIONS, resolution(), setResolution)),
      setting('Table view', 'Fill the screen draws the whole table as big as the window allows, with the panels over its edges (move the view with WASD); Between the panels keeps it smaller in the middle.',
        choiceRow(TABLE_VIEWS, tableView(), setTableView)),
      setting('Unit names on the table', 'A small plate over each unit with its name and how many models, so units can be told apart without zooming in.',
        choiceRow(UNIT_NAMES, unitNames(), setUnitNames))),
    section('Marks and animations', ...EXTRAS.filter(x => seen.includes(x.id)).map(extra))] },
    { id: 'table', label: 'Table', body: [
    section('Table',
      setting('Around the table', 'The scenery beyond the table\'s edge: the sky, the sea, a floating field, a giant pond. It moves and pans with the table. Takes effect when the next battle opens.',
        aroundRow),
      setting('Weather', 'Looks only. It falls round the table, never on it. Takes effect when the next battle opens.',
        choiceRow(WEATHERS, weather(), setWeather)))] },
    { id: 'sound', label: 'Sound', body: [
    section('Sound',
      setting('Music volume', 'How loud every song plays.', el('div', { className: 'opt-volume' }, slider, volumeText)),
      setting('Battle music', 'Songs on the table while the battle is fought, shuffled.',
        choiceRow([{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }], tableMusicOn() ? 'on' : 'off', id => setTableMusicOn(id === 'on'))),
      setting('Battle sounds', 'The table-top sounds of a battle: bows, crossbows, guns, cannon and clashing blades.',
        choiceRow([{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }], battleSoundOn() ? 'on' : 'off', id => { setBattleSoundOn(id === 'on'); if (id === 'on') battleSound('arrows', 8) })),
      setting('Battle sounds volume', 'How loud the battle sounds play. Let go of the slider to hear a volley.', fxVolume()))] },
    { id: 'gameplay', label: 'Gameplay', body: [
    section('Battle screen',
      setting('Deployment', 'Where the units still to place are listed: a tray of unit cards with their pictures down the left of the table, or buttons in the side panel.',
        choiceRow(DEPLOY_LAYOUTS, deployLayout(), setDeployLayout)),
      setting('What now? panel', 'The panel on the right with the help text, the questions and the selected unit\'s buttons. Hidden: its tab stays on the edge, glows when a question is waiting, and opens it.',
        choiceRow([{ id: 'hidden', label: 'Hidden' }, { id: 'shown', label: 'Shown' }], whatNowShown() ? 'shown' : 'hidden', id => setWhatNowShown(id === 'shown'))),
      ...EXTRAS.filter(x => !seen.includes(x.id)).map(extra)),
    el('section', { className: 'opt-section' }, el('h3', { textContent: 'Keyboard' }),
      setting('Layout', 'Sets every key below for your keyboard. The arrow keys always move the view too.', layoutRow),
      el('div', { className: 'opt-setting opt-keys-wrap' }, el('div', { className: 'opt-name' }, el('b', { textContent: 'Keys' }), el('span', { textContent: 'Click a key, then press the one you want. Zoom and turning a unit may share a key: while you are placing or turning a unit the key turns it, otherwise it zooms.' }), keyMsg), keyRows))] }
  ].map(p => ({ ...p, page: el('div', { className: 'opt-page', id: `opt-page-${p.id}` }, ...p.body), tab: el('button', { className: 'opt-choice opt-tab', id: `opt-tab-${p.id}`, textContent: p.label }) }))
  const open = id => {
    stopCapture()
    for (const p of pages) { p.page.hidden = p.id !== id; p.tab.classList.toggle('chosen', p.id === id); p.tab.setAttribute('aria-pressed', String(p.id === id)) }
    drawKeys()
  }
  for (const p of pages) p.tab.onclick = () => open(p.id)
  open('screen')

  host.replaceChildren(el('div', { className: 'options-screen' },
    el('h2', { textContent: 'Options' }),
    el('div', { className: 'opt-tabs' }, ...pages.map(p => p.tab)),
    ...pages.map(p => p.page),
    back))
}
