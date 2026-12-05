// THE OPTIONS SCREEN, from the menu's Options button (main.js). Exports showOptions(host, { onBack }).
// Two settings: BATTLE MUSIC, songs while a battle is on the table (src/ui/music.js), and AROUND THE TABLE, the scenery
// beyond the table's edge (src/view/surrounds.js). Each is remembered in this browser (src/shared/options.js).

import { surround, setSurround, tableMusicOn, setTableMusicOn } from '../shared/options.js'
import { SURROUNDS } from '../view/surrounds.js'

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

// `host` the #options section; `onBack` back to the menu.
export function showOptions (host, { onBack }) {
  const back = el('button', { className: 'big', id: 'opt-back', textContent: 'Back to the menu', onclick: onBack })
  host.replaceChildren(el('div', { className: 'options-screen' },
    el('h2', { textContent: 'Options' }),
    el('section', { className: 'opt-section' }, el('h3', { textContent: 'Sound' }),
      setting('Battle music', 'Songs on the table while the battle is fought, shuffled.',
        choiceRow([{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }], tableMusicOn() ? 'on' : 'off', id => setTableMusicOn(id === 'on')))),
    el('section', { className: 'opt-section' }, el('h3', { textContent: 'Table' }),
      setting('Around the table', 'The scenery beyond the table\'s edge: the sky, the sea, a floating field, a giant pond. It moves and pans with the table. Takes effect when the next battle opens.',
        choiceRow(SURROUNDS, surround(), setSurround))),
    back))
}
