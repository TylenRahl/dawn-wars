// THE TABLE SIZES. A house choice: 6' x 4' is the usual table and the default; the bigger ones are picked on the Battle
// setup screen, each with its own fixed layout (maps.js): no random terrain and no rivers. TABLE is the table of the
// battle now being played, in inches: game.js createGame sets it, everything else only reads it.
export const TABLE_SIZES = [
  { id: '6x4', w: 72, h: 48, name: "6' x 4' (standard)" },
  { id: '8x4', w: 96, h: 48, name: "8' x 4' (wider)" },
  { id: '8x6', w: 96, h: 72, name: "8' x 6' (wider and deeper)" },
  { id: '10x6', w: 120, h: 72, name: "10' x 6' (largest)" }
]
export const TABLE = { w: 72, h: 48 }
export function setTable (id) {
  const s = TABLE_SIZES.find(x => x.id === id) || TABLE_SIZES[0]
  TABLE.w = s.w; TABLE.h = s.h
}
