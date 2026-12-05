# Dawn Wars, Broken Past

**Play it in your browser: https://tylenrahl.github.io/dawn-wars/**\
_The online version has the music and the sound effects (see Licences below)._

A turn-based battle game of rank-and-file regiments for two players at one keyboard, played in the browser.
Blocks of infantry and cavalry, monsters, war machines and wizards manoeuvre on a table measured in inches, charge,
shoot, cast spells and fight in close combat until one side breaks and flees. Every result comes from six-sided dice.
The game measures, rolls and keeps the log, showing what was rolled and what was needed; you make every decision.
There is also a computer opponent.

Eighteen armies, each with its own units, magic items and rules: the Concord Realm, the Rukka Firms, the Kingdom
of Lyonne, the Broken Crowns, the Deephold Clans, the Dominion Hosts, the Hornkin Herds, the Gutlords, the Ilthari
Realms, the Lornefolk of Lorne Wood, the Vhar, the Bloodsworn Courts, the Sand Kings of Kheshet, the Gnawkin, the
Saurians of the Makers' Jungles, the Ashforged, the Jade Dominion of Shen and the Unmade.

## Run it

You need [Node.js](https://nodejs.org) 21 or newer.

```sh
npm install        # once: fetches PixiJS (drawing) and Vite (the local web server)
npm run dev        # starts the game at http://localhost:5175 — open that address in a browser
npm test           # runs the rules tests in the terminal (no browser needed)
npm run build      # makes a static copy in dist/ that any web host can serve
```

## The rules

The rules are in [`rules/core/`](rules/core/), one chapter per file, starting with
[`01-the-game-and-the-dice.md`](rules/core/01-the-game-and-the-dice.md). A short piece of background for each
army is in [`rules/armies/`](rules/armies/). The engine's charts are checked against these chapters by
`src/rules/rules.test.js`, so the book and the game cannot drift apart.

Not everything is in yet: a few magic weapons (18 of 119) have an extra effect from their rule text that the game
does not apply, such as the Thundermace's blast or the Reaver Bow's extra shots. They still fight with their printed
Strength, armour penalty and special rules. Each one is marked "not in yet" in the `src/rules/*Items.js` files.

| Army | Magic weapon | What is not in yet |
|---|---|---|
| Hornkin Herds | Axe of Men | Terror after killing a character in a challenge |
| Hornkin Herds | Hunter's Spear | Through & Through |
| Gutlords | Thundermace | its Thunderstrike blast, used instead of attacking |
| Ilthari Realms | Bow of the Seafarer | Through & Through |
| Ilthari Realms | Reaver Bow | one shot for each of the wielder's Attacks (it fires one) |
| Lornefolk of Lorne Wood | Bow of Lorne | one shot for each of the wielder's Attacks (it fires one) |
| Lornefolk of Lorne Wood | Sereth's Bane | its single re-roll |
| Lornefolk of Lorne Wood | the Smith's Wrath | its once-a-game bolt-thrower shot |
| Vhar | Whip of Agony | the lasting -1 Toughness on whoever it wounds |
| Sand Kings of Kheshet | Destroyer of Eternities | its D6 scything hits, used instead of attacking |
| Sand Kings of Kheshet | The Conqueror's Blade | Killing Blow on a 5 in a challenge, and its 100 victory points |
| Sand Kings of Kheshet | Maatkhar's Blades of Justice | +1 Attack for each enemy rank |
| Sand Kings of Kheshet | The Blessed Blade of Sharu | the lasting -1 To Hit on whoever it wounds |
| Ashforged | Dark Maul | its Strength test for one more Wound |
| Jade Dominion of Shen | The Sword of Reason | Killing Blow on a 5 |
| Jade Dominion of Shen | The Brazen Blade | no Ward or Regeneration save against a natural 6 |
| Jade Dominion of Shen | The Wrath of Lan Yao | no Regeneration save against it |
| Jade Dominion of Shen | Sun & Moon Blades | its parry of a Killing Blow |

## The code

Plain JavaScript modules, no framework. For how the pieces fit together, read
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). In short:

| Folder | What is in it |
|---|---|
| `src/rules/` | The rules engine: the turn, movement and charges, shooting, combat, breaking and fleeing, magic, war machines, each army's own rules, victory. No drawing; it runs in Node for the tests. |
| `src/data/` | The armies (units, points, options), weapons, spells and magic items. |
| `src/main.js`, `src/ui/` | The page: menu, army lists, battle setup, the battle screen and its panels. |
| `src/view/` | Drawing the table, the regiments, shots and spell effects. |
| `src/shared/` | Dice, music and small pieces shared by the screens. |
| `map-editor.html`, `src/mapEditor/` | The map editor: make and save your own maps. |
| `public/` | Pictures served as they are. |
| `sound_screen/` | Music. |

## Licences

- Code and pictures: MIT, see [LICENSE](LICENSE).
- Music: included in `sound_screen/dawnwars/` (the author's, all rights reserved, not covered by the MIT licence); each
  folder's `TRACKS.md` lists its songs. Every sound effect is synthesised and MIT. See [CREDITS.md](CREDITS.md).
- Fonts and npm packages: see [THIRD-PARTY.md](THIRD-PARTY.md).
- Read [DISCLAIMER.md](DISCLAIMER.md): this is an independent game. If you use or change it, what you do with it is
  your responsibility.
