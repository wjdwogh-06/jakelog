// ===== 도트 아이콘 · 비트맵 글꼴 =====
const PX_INK = '#1b1726';
const ICON_SHAPES = {
  bottle: ['...kkkk...', '...kmmk...', '...kwwk...', '..kkwwkk..', '.kwaaaaak.', 'kwbaaaaaak', 'kwaaaaaack', 'kaaaaaaack', 'kcaaaaacck', '.kkkkkkkk.'],
  herb:   ['......kkk.', '.....kbbak', '....kbbaak', '...kbaaack', '..kbaaack.', '..kaaacck.', '.kmkcck...', '.kmkkk....', 'kmk.......', 'kk........'],
  ring:   ['...kkkk...', '..kgwggk..', '..kkggkk..', '.kbaakkak.', 'kbak..kack', 'kak....kck', 'kak....kck', 'kaak..kcck', '.kaacccck.', '..kkkkkk..'],
  shield: ['kkkkkkkkkk', 'kbbbaaaaak', 'kbaaaaaack', 'kbaawwaack', 'kaawwwwack', 'kaaawwaack', '.kaaaaack.', '.kaaaacck.', '..kaacck..', '...kkkk...'],
  feather:['.......kkk', '......kbak', '.....kbaak', '....kbaack', '...kbaack.', '..kbaack..', '.kbaack...', '.kacck....', 'kmkk......', 'kk........'],
  charm:  ['..kkkkkk..', '..kwwwwk..', '..kwrrwk..', '..kwwrwk..', '..kwrrwk..', '..kwwwwk..', '..kwrwwk..', '..kwrrwk..', '..kkkkkk..', '....kk....'],
  coin:   ['..kkkkkk..', '.kbbaaaak.', 'kbbaaaaack', 'kbaacaaack', 'kaaacaaack', 'kaaacaaack', 'kaaacaaack', 'kaaaaaacck', '.kaacccck.', '..kkkkkk..'],
  bag:    ['...kkkk...', '....kk....', '...kbbk...', '..kbaaak..', '.kbaaaaak.', 'kbarraaack', 'kaaaaggack', 'kaaaaaaack', '.kaaaacck.', '..kkkkkk..'],
  pouch:  ['...kkkk...', '....kk....', '...kbbk...', '..kbaaak..', '.kbayyaak.', 'kbayyyyack', 'kaayyyyack', 'kaaayyaack', '.kaaaacck.', '..kkkkkk..'],
  gem:    ['....kk....', '...kbbk...', '..kbwaak..', '.kbwaaaak.', 'kbaaaaaack', 'kaaaaaacck', '.kaaaacck.', '..kaacck..', '...kcck...', '....kk....'],
  book:   ['.kkkkkkkk.', '.kbbbbbak.', '.kaaaaaak.', '.kaayyaak.', '.kaayyaak.', '.kaaaaaak.', '.kaaaaaak.', '.kcccccck.', '.kwwwwwwk.', '.kkkkkkkk.'],
  fang:   ['.kkkkkkk..', 'kwwwwwwwk.', 'kwwwwwwck.', '.kwwwwck..', '.kwwwwck..', '..kwwck...', '..kwwck...', '...krk....', '...kk.....', '..........'],
  berry:  ['....kkk...', '...kgggk..', '..kkkgkk..', '.kbbaaaak.', 'kbwaaaaaak', 'kbaaaaaack', 'kaaaaaaack', 'kaaaaaacck', '.kaaaacck.', '..kkkkkk..'],
  band:   ['..........', '..........', 'kkkkkkkk..', 'kbbbbbbkk.', 'kaaaaaakak', 'kccccccka.', 'kkkkkkkk.k', '.......kak', '........kk', '..........'],
  crown:  ['..........', 'k...kk...k', 'kk.kbbk.kk', 'kbkkaakkbk', 'kbaaaaaaak', 'kaaraaraak', 'kaaaaaaack', 'kcccccccck', 'kkkkkkkkkk', '..........'],
  mapi:   ['kkkkkkkkkk', 'kaaackaaak', 'karacaaaak', 'kaarcaaaak', 'kaaackaaak', 'kaaacrraak', 'kaaackaark', 'kaaacaarak', 'kaaackaaak', 'kkkkkkkkkk'],
  note:   ['kkkkkkk...', 'kwwwwwkk..', 'kwaaaawkk.', 'kwaaaawwck', 'kwwwwwwwck', 'kwbbbbbwck', 'kwwwwwwwck', 'kwbbbbwwck', 'kwwwwwwwck', 'kkkkkkkkkk'],
  shard:  ['...k......', '..kwk.....', '..kbak..k.', '.kbwak.kbk', '.kbaak.kak', 'kbaaackbak', 'kbaaackaak', '.kaacckcck', '..kkkk.kk.', '..........'],
  ticket: ['..........', 'kkkkkkkkkk', 'kbbbbcbbbk', 'kaaaacaaak', '.awaacaaa.', '.waaacaaa.', 'kaaaacaaak', 'kcccccccck', 'kkkkkkkkkk', '..........'],
  candy:  ['..........', '..........', 'k..kkkk..k', 'kakbbaakak', 'kaabaaaaak', 'kakaacckak', 'k..kkkk..k', '..........', '..........', '..........'],
  ball:   ['...kkkk...', '.kkaaaakk.', 'kabaaaaack', 'kaaaaaaack', 'kkkkwwkkkk', 'kwwwkkwwwk', 'kwwwwwwwck', 'kwwwwwwcck', '.kkwwwckk.', '...kkkk...'],
  clock:  ['kk......kk', 'kbk....kbk', '.kkkkkkkk.', 'kawwkwwwak', 'kawwkwwwak', 'kawwkkkwak', 'kawwwwwwak', '.kawwwwak.', '..kkkkkk..', '.kk....kk.'],
  cape:   ['...kkkk...', '..kbaaak..', '.kbaccaak.', '.kacccack.', 'kbaacccaak', 'kbaaaaaaak', 'kaaaaaaack', 'kaaaaaaack', 'kaacaacack', 'kkkkkkkkkk'],
  shoe:   ['..........', '..........', '..kkkkk...', '..kabwak..', '..kawbak..', '.kaaaaaakk', 'kaaaaaaaak', 'kwwwwwwwwk', 'kkkkkkkkkk', '..........'],
  star:   ['....kk....', '...kbbk...', 'kkkkbaakkk', 'kbbaaaaaak', '.kaaaaaak.', '..kaaaak..', '.kaackaak.', '.kak..kak.', 'kak....kak', 'kk......kk'],
  lunch:  ['...kkkk...', '...k..k...', 'kkkkkkkkkk', 'kbwbwbwbwk', 'kwbwbwbwbk', 'kkkkkkkkkk', 'kaaaaaaaak', 'kaaaaaaack', 'kcccccccck', 'kkkkkkkkkk'],
  hshield:['.kkkkkkkk.', 'kwbbyybbck', 'kbaayyaack', 'kayyyyyyck', 'kayyyyyyck', 'kaaayyaack', '.kaayyack.', '.kaayyack.', '..kaacck..', '...kkkk...'],
  knuck:  ['..........', 'kkkkkkkkkk', 'kbbkbbkbbk', 'kb.kb.kb.k', 'kaakaakaak', 'kbaaaaaack', '.kaaaaack.', '..kaaack..', '..kkkkkk..', '..........'],
  flag:   ['kk........', 'kmkkkkkkk.', 'kmabaaaaak', 'kmaawwaaak', 'kmawwwwaak', 'kmaawwaack', 'kmkkkkkkkk', 'kmk.......', 'kmk.......', 'kkk.......'],
  arrow:  ['....kk....', '...kbak...', '..kbaaak..', '.kbaaaaak.', 'kkkkaakkkk', '...kaak...', '...kaak...', '...kaak...', '...kcck...', '...kkkk...'],
  glasses:['..........', '..........', '..........', 'kkkk..kkkk', 'kwakkkkwak', 'kaak..kaak', 'kkkk..kkkk', '..........', '..........', '..........'],
  jar:    ['..kkkkkk..', '..kkyykk..', '.kbaaaaak.', 'kbaaaaaaak', 'kaaaayaaak', 'kaaayyyaak', 'kaaaayaaak', 'kaaaaaaack', '.kaaaacck.', '..kkkkkk..'],
  basket: ['...kkkk...', '..k....k..', '.k......k.', 'kkkkkkkkkk', 'kbaabaabak', 'kabaabaabk', 'kaabaabaak', '.kabaabak.', '.kkkkkkkk.', '..........'],
  glove:  ['..k.k.k...', '.kakakak..', '.kakakakk.', '.kaaaaakak', '.kaaaaaaak', '.kbaaaaak.', '..kaaaak..', '..kcccck..', '..kwwwwk..', '..kkkkkk..'],
  vest:   ['.kk....kk.', 'kaak..kaak', 'kaaakkaaak', 'kayaaaayak', 'kaaayyaaak', 'kayaaaayak', 'kaaayyaaak', 'kayaaaayak', 'kaaaaaaaak', 'kkkkkkkkkk'],
  clover: ['..kk..kk..', '.kbakkbak.', '.kaaaaaak.', '..kaaaak..', '.kbakkbak.', '.kaaaaaak.', '..kkkkkk..', '......kk..', '.....kk...', '..........'],
  safe:   ['kkkkkkkkkk', 'kbbbbbbbak', 'kbkkkkkkak', 'kbkcyyckak', 'kbkycyykak', 'kbkcyyckak', 'kbkkkkkkak', 'kaaaaaaaak', 'kkkkkkkkkk', '.kk....kk.'],
  plaster:['..........', '..........', '.kkkkkkkk.', 'kbbbwwwbbk', 'kacawwwack', 'kaaawwwaak', 'kcccwwwcck', '.kkkkkkkk.', '..........', '..........'],
  roll:   ['..kkkkk...', '.kwwwwwk..', 'kwwcccwwk.', 'kwcwwwcwk.', 'kwcwkwcwk.', 'kwcwwcwwkk', 'kwwccwwwwk', '.kwwwwwwwk', '..kkkkkwwk', '......kkkk'],
  drip:   ['...kkkk...', '...k..k...', '.kkkkkkkk.', '.kwwwwwwk.', '.kwbaaawk.', '.kwaaaawk.', '.kwaaacwk.', '..kkkkkk..', '....kk....', '....kk....'],
  bed:    ['..........', 'kk........', 'kbk.......', 'kbk.kkk...', 'kbkkwwwkkk', 'kbkaaaaaak', 'kbkaabaaak', 'kkkkkkkkkk', 'kcccccccck', 'kk......kk'],
  lump:   ['..........', '...kkk....', '..kbbakk..', '.kbwaaaak.', 'kbbaaaaaak', 'kbaaaacaak', 'kaaaaaaack', '.kaacaacck', '..kkkkkkk.', '..........'],
  keyS:   ['..kkk.....', '.kbaak....', 'kbakkak...', 'kak..kak..', 'kaakkaak..', '.kaacckkkk', '..kkkaaaak', '.....kkack', '.....kak.k', '.....kk...'],
  die:    ['.kkkkkkkk.', 'kwwwwwwwbk', 'kwrwwwwrbk', 'kwwwwwwwbk', 'kwwwrwwwbk', 'kwwwwwwwbk', 'kwrwwwwrbk', 'kwwwwwwwbk', 'kbbbbbbbbk', '.kkkkkkkk.'],
  moon:   ['..kkkk....', '.kbbak....', 'kbbak..k..', 'kbak..kak.', 'kaak...k..', 'kaak......', 'kaaak...kk', '.kaaakkkck', '..kccccck.', '...kkkkk..'],
};
const ICON_PAL = {
  potion:   ['plaster', { a: '#f0b987', b: '#ffd9b3', c: '#c98f5f', w: '#fff6e0' }],
  gpotion:  ['roll',    { w: '#ffffff', c: '#c8c0b0' }],
  spotion:  ['drip',    { a: '#7ce0ff', b: '#d6f6ff', c: '#3a9cc0', w: '#ffffff' }],
  fullheal: ['bed',     { a: '#e0544c', b: '#c98f5f', c: '#7a4a24', w: '#fff6e0' }],
  revive:   ['clock',  { a: '#e0544c', b: '#f2c230' }],
  cube5:    ['ball',   { a: '#6fb8e0', b: '#c8ecff', c: '#3a7aa8' }],
  cube1:    ['ball',   { a: '#6fb8e0', b: '#c8ecff', c: '#3a7aa8' }],
  cube:     ['ball',   { a: '#6fb8e0', b: '#c8ecff', c: '#3a7aa8' }],
  gcube3:   ['ball',   { a: '#9b59d6', b: '#d6b4f5', c: '#5e2f8a' }],
  gcube:    ['ball',   { a: '#9b59d6', b: '#d6b4f5', c: '#5e2f8a' }],
  mcube:    ['ball',   { a: '#f2c230', b: '#fff0a0', c: '#b58612' }],
  candy:    ['candy',  { a: '#5fd38a', b: '#c8ffd8', c: '#2c8a4e' }],
  candybag: ['bag',    { a: '#c98f5f', b: '#ecc79a', c: '#8a5a2e', r: '#5fd38a', g: '#e477b4' }],
  nugget:   ['lump',    { a: '#f2c230', b: '#fff0a0', c: '#b58612', w: '#ffffff' }],
  stealth:  ['cape',   { a: '#46307e', b: '#7a5bc7', c: '#1b1726' }],
  sneaker:  ['shoe',   { a: '#e0544c', b: '#ff9a8a', w: '#ffffff' }],
  transcend:['star',   { a: '#fff0a0', b: '#ffffff', c: '#f2c230' }],
  lunch:    ['lunch',  { a: '#c98f5f', b: '#e0544c', c: '#8a5a2e', w: '#ffffff' }],
  expboost: ['arrow',  { a: '#5fd38a', b: '#c8ffd8', c: '#2c8a4e' }],
  glasses:  ['glasses',{ a: '#9fd4ff', w: '#ffffff' }],
  freeroll: ['ticket', { a: '#8fb2d8', b: '#d6e6f5', c: '#4a6a9a' }],
  thorn:    ['vest',   { a: '#4fae4a', y: '#d9dde6' }],
  echo:     ['glove',  { a: '#fff6e0', b: '#ffffff', c: '#d9c9a3', w: '#e0544c' }],
  piggy1:   ['jar',    { a: '#f58ab9', b: '#ffd0e6', c: '#c0507e', y: '#f2c230' }],
  clover:   ['clover', { a: '#4fae4a', b: '#a6e37a' }],
  coupon:   ['ticket', { a: '#f58ab9', b: '#ffd0e6', c: '#c0507e' }],
  basket:   ['basket', { a: '#c98f5f', b: '#ecc79a' }],
  pouch:    ['pouch',  { a: '#9a6431', b: '#c98f5f', c: '#5e3b1c', y: '#f2c230' }],
  ring:     ['ring',   { a: '#f2c230', b: '#fff0a0', c: '#b58612', g: '#e0544c' }],
  cloak:    ['shield', { a: '#3d8fe0', b: '#9fd4ff', c: '#245a9c' }],
  feather:  ['feather',{ a: '#4fd6c0', b: '#c8fff4', c: '#2a9c8c', m: '#9a6431' }],
  charm:    ['charm',  { r: '#e0544c' }],
  coin:     ['coin',   { a: '#f2c230', b: '#fff0a0', c: '#b58612' }],
  fang:     ['fang',   { r: '#e0544c' }],
  recall:   ['book',   { a: '#e07aa8', b: '#ffc4dc', c: '#9c3f6a', y: '#f2c230' }],
  cheer:    ['flag',   { a: '#f2c230', b: '#fff0a0', c: '#b58612', m: '#9a6431', w: '#e0544c' }],
  bshield:  ['hshield',{ a: '#c0392b', b: '#ff7a6a', c: '#7a1f18', y: '#f2c230', w: '#ffffff' }],
  key:      ['keyS',    { a: '#f2c230', b: '#fff0a0', c: '#a87a10' }],
  gamble:   ['die',     { w: '#fff6e0', b: '#c8b48a', r: '#e0544c' }],
  knuckle:  ['knuck',  { a: '#f2c230', b: '#fff0a0', c: '#b58612' }],
  berry:    ['berry',  { a: '#e0344c', b: '#ff8a9a', c: '#8f1f30', g: '#4fae4a' }],
  band:     ['band',   { a: '#e0544c', b: '#ff9a8a', c: '#a3322c' }],
  legend:   ['crown',  { a: '#f2c230', b: '#fff0a0', c: '#b58612', r: '#e0344c' }],
  map:      ['mapi',   { a: '#e9d5a1', c: '#c4a96a', r: '#e0544c' }],
  ticket1:  ['ticket', { a: '#6fd6c0', b: '#c8fff4', c: '#2a9c8c' }],
  ticket5:  ['ticket', { a: '#9b59d6', b: '#d6b4f5', c: '#5e2f8a' }],
  ticket10: ['ticket', { a: '#f2c230', b: '#fff0a0', c: '#b58612' }],
  salve:    ['jar',    { a: '#ffffff', b: '#ffffff', c: '#c9c3b8', y: '#5fd38a' }],
  firstaid: ['lunch',  { a: '#ffffff', b: '#e0544c', c: '#c9c3b8', w: '#ffffff' }],
  rest:     ['moon',   { a: '#f2c230', b: '#fff0a0', c: '#b58612' }],
};
const iconCache = {};
function iconURL(id) {
  if (iconCache[id]) return iconCache[id];
  const tsT = id.startsWith('ts_') ? id.slice(3) : null;
  const typePal = t => ({ a: TYPES[t].pal[1], b: TYPES[t].pal[0], c: TYPES[t].pal[2] });
  let def = ICON_PAL[id] || (tsT ? ['gem', typePal(tsT)] : null);
  // 기술 노트: 기술 속성 색 / 보상 칸의 '기술 노트': 보상 등급 색
  if (!def && id.startsWith('tm_') && MOVES[id.slice(3)]) def = ['note', { a: TYPES[MOVES[id.slice(3)].type].color, w: '#fff6e0', b: '#9a8f7a', c: '#d9c9a3' }];
  if (!def && /^note[0-2]$/.test(id)) def = ['note', { a: TIER_COLORS[+id[4]], w: '#fff6e0', b: '#9a8f7a', c: '#d9c9a3' }];
  // 강화석(캐릭터마다): cs_속성 → 그 속성 색 결정
  if (!def && id.startsWith('cs_')) def = ['shard', { ...typePal(id.slice(3)), w: '#ffffff' }];
  const [shape, pal] = def || ICON_PAL.potion;
  const rows = ICON_SHAPES[shape];
  const c = document.createElement('canvas'); c.width = c.height = 10;
  const x = c.getContext('2d');
  const base = { k: PX_INK, w: '#ffffff', m: '#9a6431', a: '#fff1dc', b: '#ffffff', c: '#d9c9a3', r: '#e0544c', g: '#4fae4a', y: '#f2c230' };
  rows.forEach((r, y) => [...r].forEach((ch, i) => { if (ch === '.') return; x.fillStyle = pal[ch] || base[ch]; x.fillRect(i, y, 1, 1); }));
  return iconCache[id] = c.toDataURL();
}
const icon = (id, cls = '') => `<img class="ico ${cls}" alt="" src="${iconURL(id)}">`;

// 타입 아이콘 (7×7 흰색 실루엣)
const TYPE_ICON = {
  fire:   ['...#...', '..##...', '..###..', '.####..', '.#####.', '###.###', '.#####.'],
  water:  ['...#...', '..###..', '..###..', '.#####.', '##.####', '##.####', '.#####.'],
  leaf:   ['....###', '..#####', '.####.#', '.###.##', '.##.###', '.#.###.', '#......'],
  elec:   ['...###.', '..###..', '.###...', '.#####.', '...###.', '..###..', '.##....'],
  metal:  ['..###..', '.#####.', '##...##', '##...##', '##...##', '.#####.', '..###..'],
  ice:    ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'],
  shadow: ['..###..', '.##....', '##.....', '##.....', '##.....', '.##....', '..###..'],
  normal: ['.......', '..###..', '.#####.', '.#####.', '.#####.', '..###..', '.......'],
};
const typeIconCache = {};
function typeIconURL(t) {
  if (typeIconCache[t]) return typeIconCache[t];
  const c = document.createElement('canvas'); c.width = c.height = 7;
  const x = c.getContext('2d'); x.fillStyle = '#ffffff';
  TYPE_ICON[t].forEach((r, y) => [...r].forEach((ch, i) => { if (ch === '#') x.fillRect(i, y, 1, 1); }));
  return typeIconCache[t] = c.toDataURL();
}

// 3×5 비트맵 글꼴 (데미지 숫자 등)
const FONT35 = {
  '0': ['###', '#.#', '#.#', '#.#', '###'], '1': ['.#.', '##.', '.#.', '.#.', '###'], '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'], '4': ['#.#', '#.#', '###', '..#', '..#'], '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'], '7': ['###', '..#', '.#.', '.#.', '.#.'], '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'], '-': ['...', '...', '###', '...', '...'], '+': ['...', '.#.', '###', '.#.', '...'],
  '!': ['.#.', '.#.', '.#.', '...', '.#.'], 'L': ['#..', '#..', '#..', '#..', '###'], 'V': ['#.#', '#.#', '#.#', '#.#', '.#.'],
  'U': ['#.#', '#.#', '#.#', '#.#', '###'], 'P': ['###', '#.#', '###', '#..', '#..'], 'C': ['###', '#..', '#..', '#..', '###'],
  'R': ['###', '#.#', '##.', '#.#', '#.#'], 'I': ['###', '.#.', '.#.', '.#.', '###'], 'T': ['###', '.#.', '.#.', '.#.', '.#.'],
  'M': ['#.#', '###', '###', '#.#', '#.#'], 'S': ['###', '#..', '###', '..#', '###'], 'B': ['##.', '#.#', '##.', '#.#', '##.'],
  'O': ['###', '#.#', '#.#', '#.#', '###'], 'W': ['#.#', '#.#', '###', '###', '#.#'], 'A': ['.#.', '#.#', '###', '#.#', '#.#'],
  'N': ['#.#', '###', '###', '###', '#.#'], 'G': ['###', '#..', '#.#', '#.#', '###'], 'E': ['###', '#..', '##.', '#..', '###'],
  'H': ['#.#', '#.#', '###', '#.#', '#.#'], 'Y': ['#.#', '#.#', '.#.', '.#.', '.#.'], 'K': ['#.#', '##.', '#..', '##.', '#.#'],
  ' ': ['...', '...', '...', '...', '...'], '★': ['.#.', '###', '###', '.#.', '#.#'], '/': ['..#', '..#', '.#.', '#..', '#..'],
};
function textWidth35(s, sc) { return s.length * 4 * sc - sc; }
function drawText35(c, s, x, y, sc, color, outline = PX_INK) {
  s = String(s).toUpperCase();
  const draw = (ox, oy, col) => {
    c.fillStyle = col;
    [...s].forEach((ch, i) => {
      const g = FONT35[ch] || FONT35[' '];
      g.forEach((r, gy) => [...r].forEach((p, gx) => { if (p === '#') c.fillRect(x + ox + (i * 4 + gx) * sc, y + oy + gy * sc, sc, sc); }));
    });
  };
  if (outline) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) draw(dx * sc, dy * sc, outline);
  draw(0, 0, color);
}

// 4×4 베이어 디더링
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x, y, t) => t * 16 > BAYER[(y & 3) * 4 + (x & 3)];
