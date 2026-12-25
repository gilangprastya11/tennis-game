// What a player can look like. An avatar travels as a short code such as
// "x0210…", one base-36 digit per field, so it fits anywhere a character name does.
export const SPECIES = ['human', 'komo', 'otan', 'loreng', 'bekan', 'tari', 'jambul'];
export const SKIN = ['#f6d3b8', '#ecbb94', '#dba27a', '#c98a5e', '#a96d46', '#8a5638', '#653c28', '#452a1f'];
export const HAIR = [
  '#17120f',
  '#3a251a',
  '#6b4226',
  '#a3662f',
  '#d9a752',
  '#efe0bd',
  '#8d8f96',
  '#c2402a',
  '#e8609a',
  '#3f6fd8',
];
export const COLORS = [
  '#f4f1e8',
  '#1b2233',
  '#22375c',
  '#2f6fd0',
  '#35b4d8',
  '#1e9e8f',
  '#46b45a',
  '#c8dc3c',
  '#ffc93a',
  '#f28a2e',
  '#e2483a',
  '#f07aa8',
  '#7a4fc4',
  '#7a4a30',
];
export const COLOR_NAMES = [
  'White',
  'Black',
  'Navy',
  'Blue',
  'Sky',
  'Teal',
  'Green',
  'Lime',
  'Yellow',
  'Orange',
  'Red',
  'Pink',
  'Purple',
  'Brown',
];
export const COATS = [null, '#6f9a4a', '#c8551b', '#8d9099', '#4f86c6', '#d680a6', '#e0b04a', '#4a3b34'];
const C = COLORS.length;
/** field, choices, names for the choices (or a palette) */
export const FIELDS = [
  ['base', ['Person', 'Komodo', 'Orangutan', 'Tiger', 'Proboscis monkey', 'Tarsier', 'Cockatoo']],
  ['skin', SKIN],
  ['face', ['Smile', 'Grin', 'Cool']],
  ['hair', ['None', 'Crop', 'Bob', 'Bun', 'Ponytail', 'Long', 'Curly', 'Spiky', 'Hijab']],
  ['hairc', HAIR],
  ['beard', ['None', 'Moustache', 'Beard']],
  ['hat', ['None', 'Visor', 'Cap', 'Backwards cap', 'Headband', 'Bucket hat']],
  ['hatc', COLORS],
  ['eyewear', ['None', 'Glasses', 'Sunglasses', 'Sport shades']],
  ['top', ['Tank top', 'T-shirt', 'Long sleeves']],
  ['pattern', ['Plain', 'Side stripes', 'Hoops', 'Sash', 'Chest band']],
  ['trim', COLORS],
  ['bottom', ['Shorts', 'Skirt', 'Long pants']],
  ['bottomc', COLORS],
  ['shoes', COLORS],
  ['band', COLORS],
  ['racket', COLORS],
  ['tall', ['Short', 'Medium', 'Tall']],
  ['coat', COATS],
];
const DEF = {
  base: 0,
  skin: 3,
  face: 0,
  hair: 1,
  hairc: 0,
  beard: 0,
  hat: 0,
  hatc: 0,
  eyewear: 0,
  top: 1,
  pattern: 0,
  trim: 0,
  bottom: 0,
  bottomc: 2,
  shoes: 10,
  band: 0,
  racket: 0,
  tall: 1,
  coat: 0,
};
export const PRESETS = {
  ayu: { hair: 3, hat: 1, bottom: 1, bottomc: 2, shoes: 10, pattern: 1 },
  bagas: { skin: 5, face: 1, hat: 3, hatc: 10, bottomc: 0, shoes: 5, band: 10, tall: 2 },
  komo: { base: 1, bottomc: 1, shoes: 8 },
  otan: { base: 2, bottomc: 0, shoes: 3, tall: 2 },
  loreng: { base: 3, bottomc: 2, shoes: 10, pattern: 3 },
  bekan: { base: 4, bottomc: 5, shoes: 8 },
  tari: { base: 5, bottomc: 12, shoes: 6, tall: 0 },
  jambul: { base: 6, bottomc: 10, shoes: 10, tall: 0 },
};
export const encode = (a) => `x${FIELDS.map(([k]) => (a[k] ?? DEF[k]).toString(36)).join('')}`;
export function isAvatar(s) {
  return (
    typeof s === 'string' &&
    s.length === FIELDS.length + 1 &&
    s[0] === 'x' &&
    FIELDS.every(([, list], i) => {
      const c = s[i + 1];
      return /[0-9a-z]/.test(c) && parseInt(c, 36) < list.length;
    })
  );
}
/** True for anything a player may look like: a ready-made character or their own avatar. */
export const isLook = (s) => (typeof s === 'string' && Object.hasOwn(PRESETS, s)) || isAvatar(s);
/** Accepts a preset name or a code. Anything else becomes the default person. */
export function decode(s) {
  if (Object.hasOwn(PRESETS, s)) return { ...DEF, ...PRESETS[s] };
  return isAvatar(s) ? Object.fromEntries(FIELDS.map(([k], i) => [k, parseInt(s[i + 1], 36)])) : { ...DEF };
}
export function randomAvatar(rand = Math.random) {
  const r = (n) => Math.floor(rand() * n),
    a = Object.fromEntries(FIELDS.map(([k, l]) => [k, r(l.length)]));
  a.base = rand() < 0.65 ? 0 : 1 + r(6);
  if (rand() < 0.6) a.coat = 0;
  if (rand() < 0.65) a.beard = 0;
  if (rand() < 0.5) a.eyewear = 0;
  if (rand() < 0.45) a.hat = 0;
  if (a.hair === 8) {
    a.hat = a.beard = 0;
    a.top = 2;
    a.bottom = 2;
  }
  return a;
}
