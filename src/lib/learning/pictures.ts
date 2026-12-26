/**
 * The small illustrations written lessons show beside the map (see scenes.ts),
 * each drawn as flat shapes in a 120 by 84 box, back to front, in the manner
 * of the Machu Picchu one. Drawn by hand rather than photographs, so there is
 * nothing to download or license, and people and brands are only suggested.
 */

export interface Shape {
  /** An SVG path. */
  d: string;
  fill?: string;
  /** A line's color, and its width in screen pixels. */
  line?: string;
  width?: number;
}

export const PICTURE_SIZE = { width: 120, height: 84 };

const fill = (color: string, ...d: string[]): Shape => ({ d: d.join(''), fill: color });
const line = (color: string, width: number, ...d: string[]): Shape => ({ d: d.join(''), line: color, width });
const oval = (x: number, y: number, rx: number, ry = rx) => `M${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}Z`;
const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`;
/** The same mark at several places. */
const each = (points: readonly (readonly [number, number])[], shape: (x: number, y: number) => string) => points.map(([x, y]) => shape(x, y)).join('');
const row = (count: number, x: number, step: number, y: number) => Array.from({ length: count }, (_, i) => [x + i * step, y] as const);

const SKY = '#dcebf3';
const SEA = '#4aa3b8';
const DEEP = '#2f7f97';
const SAND = '#ead7a4';
const GRASS = '#7fa35e';
const LEAF = '#4f7a45';
const STONE = '#d8d0bf';
const SHADE = '#a99d86';
const INK = '#33373c';
const PALE = '#f7f4ec';
const RED = '#c4382e';
const GOLD = '#e3b341';
const BLUE = '#2d5f9e';
const SKIN = '#8a5a3c';
const MEAT = '#b9703a';
const CRUST = '#8f4f24';
const BONE = '#f1e8d6';

const sky = (color = SKY) => fill(color, rect(0, 0, 120, 84));
const cloud = (x: number, y: number) => fill('#ffffff', `M${x} ${y}q1 -6 7 -5q4 -6 10 -1q7 -1 7 6Z`);
const palm = (x: number, y: number, h: number): Shape[] => [
  line(CRUST, 3, `M${x} ${y}Q${x + 1} ${y - h / 2} ${x + 5} ${y - h}`),
  line(LEAF, 3, `M${x + 5} ${y - h}q-7 -4 -12 2M${x + 5} ${y - h}q-4 -8 -11 -7M${x + 5} ${y - h}q6 -7 12 -3M${x + 5} ${y - h}q8 -1 10 6`),
];
const islet = (x: number, y: number, rx: number, ry: number): Shape[] => [
  fill('#86d3d6', oval(x, y, rx * 1.35, ry * 1.5)),
  fill(SAND, oval(x, y, rx, ry)),
  fill(GRASS, oval(x, y, rx * 0.72, ry * 0.62)),
];
const wing = (d: string, bones: string): Shape[] => [line(BONE, 7, bones), fill(MEAT, d), line(CRUST, 2, d)];

const PICTURE_SHAPES = {
  canal: [
    sky(), fill(GRASS, 'M0 30Q30 20 60 28T120 26V84H0Z'), fill(SEA, 'M52 28H68L96 84H24Z'),
    fill(SHADE, 'M46 28H52L24 84H8Z', 'M68 28H74L112 84H96Z'),
    fill(RED, 'M42 58H78L74 72H46Z'), fill(PALE, rect(50, 38, 20, 8)),
    fill(GOLD, rect(45, 50, 9, 8), rect(66, 50, 9, 8)), fill(BLUE, rect(54, 46, 12, 12)),
    line(PALE, 2, 'M52 28H68'),
  ],
  prison: [
    sky('#cfd6da'), fill('#9aa1a6', rect(0, 20, 120, 64)), fill('#c5cacd', rect(10, 28, 100, 48)),
    fill('#3b4248', each(row(4, 16, 23, 34), (x, y) => rect(x, y, 19, 38))),
    line('#e8ebec', 3, each(row(4, 16, 23, 34), (x, y) => `M${x + 4} ${y}v38M${x + 9.5} ${y}v38M${x + 15} ${y}v38M${x} ${y + 14}h19`)),
    line(INK, 1.5, `M0 14${each(row(12, 0, 10, 14), (x) => `L${x + 5} 8L${x + 10} 14`)}`),
  ],
  missile: [
    sky(), fill(SEA, rect(0, 66, 120, 18)), fill(LEAF, 'M0 66Q30 52 70 60T120 62V68H0Z', 'M84 60V30H88V60Z'),
    fill('#5b6b52', 'M20 58L74 28L80 38L28 66Z'), fill(PALE, 'M26 50L78 20L86 32L33 60Z'), fill(RED, 'M78 20L100 14L86 32Z', 'M26 50L18 48L22 58L33 60Z'),
    fill(INK, oval(34, 68, 6), oval(52, 68, 6), oval(70, 68, 6)),
  ],
  islands: [
    fill('#3fb1bf', rect(0, 0, 120, 84)), fill('#5fc6cb', 'M0 20Q40 40 70 24T120 40V60Q80 50 50 66T0 58Z'),
    ...islet(26, 22, 13, 6), ...islet(56, 36, 16, 6), ...islet(88, 52, 15, 7), ...islet(40, 62, 10, 4), ...islet(98, 22, 8, 4),
    fill(PALE, 'M62 58l9 -2l3 3l-9 2Z'),
  ],
  sprinter: [
    sky(), fill('#b5573f', rect(0, 62, 120, 22)), line(PALE, 1.5, 'M0 70H120M0 78H120'),
    // The famous archer's pose: one arm drawn back, the other pointing up.
    line(SKIN, 7, 'M58 38L44 30L52 25', 'M62 34L78 22L94 10', 'M58 56L46 64L48 76', 'M64 56L76 64L82 76'),
    fill(GOLD, 'M53 30L68 30L66 50H54Z'), fill('#2f7d4f', 'M53 48H67L70 60H50Z'), fill(SKIN, oval(61, 21, 6)), fill(INK, 'M55 20Q56 13 62 14Q68 15 67 20Z'),
  ],
  waffle: [
    sky('#efe3cf'), fill(PALE, oval(60, 46, 52, 30)), fill('#c98a3c', 'M32 24H88Q94 24 94 30V62Q94 68 88 68H32Q26 68 26 62V30Q26 24 32 24Z'),
    fill('#9c5f22', ...[29, 41, 53].map((y) => each(row(5, 31, 12, y), (x, top) => rect(x, top, 9, 9)))),
    fill('#fffaf0', 'M48 38Q46 28 58 28Q70 24 74 34Q82 44 68 48Q50 52 48 38Z'), fill(RED, oval(56, 36, 4), oval(66, 38, 4)),
  ],
  'pen-cap': [
    sky('#f1ece0'), fill('#26364f', 'M20 48H64V62H20Z', 'M64 45H70V65H64Z'), fill('#3a4f70', 'M74 36L108 36Q114 36 114 46V54Q114 64 108 64H74Z'.replace(/36/g, '44').replace(/64/g, '66')),
    fill(GOLD, rect(74, 42, 4, 26), 'M78 38H104V42H78Z', 'M100 42H104V52H100Z'), fill(GOLD, 'M20 48L4 55L20 62Z'), line(INK, 1.2, 'M4 55H14'),
    line('#5574a3', 3, 'M24 51H60M82 48H96'),
  ],
  alps: [
    sky(), cloud(12, 20), cloud(84, 16), fill('#8c9aa6', 'M0 66L26 30L42 50L66 12L92 48L104 34L120 54V84H0Z'),
    fill('#ffffff', 'M26 30L17 43L25 40L30 45L35 41Z', 'M66 12L53 33L61 30L67 37L73 30L80 32Z', 'M104 34L97 42L104 41L110 42Z'),
    fill(GRASS, 'M0 66Q30 56 60 66T120 62V84H0Z'), fill(CRUST, rect(28, 66, 16, 10)), fill(RED, 'M25 67L36 58L47 67Z'),
    fill(LEAF, each([[76, 76], [86, 72], [98, 78]], (x, y) => `M${x} ${y}l5 -14l5 14Z`)),
  ],
  boot: [
    sky('#efe6d6'), fill('#6d4527', 'M46 8H72L70 40Q72 50 88 54Q102 58 100 70H78L74 66L68 70H46Q42 40 46 8Z'), fill('#8a5a35', 'M46 8H72L71.5 16H45Z'),
    fill('#3b2616', 'M46 70H68V76H46Z', 'M78 70H101V74H78Z'), line('#c79b6b', 2, 'M52 20Q50 40 54 62'),
  ],
  basilica: [
    sky(), fill(STONE, rect(20, 44, 80, 26)), fill('#c3b79d', 'M44 44L60 36L76 44Z'), fill('#7f93a3', 'M44 34Q46 14 60 12Q74 14 76 34Z'),
    fill(STONE, rect(44, 32, 32, 6), rect(57, 6, 6, 8)), line(GOLD, 2, 'M60 0V8M57.5 3H62.5'), line('#5f7383', 1.2, 'M52 33Q53 18 60 13M68 33Q67 18 60 13M60 13V33'),
    fill(SHADE, each(row(9, 24, 8.6, 50), (x, y) => rect(x, y, 3.4, 20))), fill('#e6dcc6', rect(0, 70, 120, 14)),
    line(SHADE, 3, 'M18 72Q2 74 4 82M102 72Q118 74 116 82'), line(SHADE, 2, 'M60 68V82'),
  ],
  towers: [
    sky(), cloud(78, 18), fill('#a9b89a', 'M0 62L30 54L60 60L120 50V84H0Z'), fill('#8a8f7c', 'M0 84L14 60L34 44L52 48L70 34L88 44L104 70L112 84Z'),
    fill(LEAF, 'M0 84Q20 66 44 68T96 74L112 84Z'), fill(STONE, rect(26, 26, 12, 22), rect(66, 14, 13, 24)), fill('#c6bba4', rect(38, 38, 30, 10)),
    fill(SHADE, each(row(4, 25, 4, 22), (x, y) => rect(x, y, 2.4, 4)), each(row(4, 65, 4.2, 10), (x, y) => rect(x, y, 2.6, 4)), rect(30, 33, 3, 6), rect(71, 22, 3, 7)),
  ],
  'race-car': [
    sky(), fill('#e9dcc4', rect(0, 14, 30, 34), rect(34, 6, 22, 42), rect(86, 10, 34, 38)), fill(SEA, rect(56, 34, 30, 14)), fill(PALE, 'M60 40H78L74 46H64Z'),
    fill('#8f969c', rect(0, 48, 120, 36)), fill(RED, each(row(8, 0, 16, 48), (x, y) => rect(x, y, 8, 4))),
    fill(RED, 'M12 66L40 62L52 56H70L78 62L108 67V71H12Z', 'M8 54H22V58H18V66H12V58H8Z'), fill(PALE, rect(100, 70, 14, 3), oval(62, 56, 4.5)),
    fill('#1f2226', oval(30, 70, 8), oval(90, 70, 8)), fill('#8a9096', oval(30, 70, 3), oval(90, 70, 3)),
  ],
  footballer: [
    sky(), fill('#6b9a55', rect(0, 58, 120, 26)), line(PALE, 1.5, 'M92 58V26H120'),
    line('#e8bf9c', 6, 'M50 36L36 44M60 36L74 30'), line('#e8bf9c', 7, 'M52 56L42 72M60 56L76 62'), line(PALE, 6, 'M45 66L42 72M70 60L76 62'),
    fill(RED, 'M46 30H64L62 50H48Z'), fill(PALE, 'M47 49H63L66 60H46Z'), fill(BLUE, rect(51, 30, 3, 20)), fill('#e8bf9c', oval(56, 21, 6.5)),
    fill('#e9cf7a', 'M49 21Q49 12 57 13Q64 14 63 20L68 25L62 22Q56 16 49 21Z'), fill(PALE, oval(88, 66, 5.5)), line(INK, 1.2, oval(88, 66, 5.5), 'M85 64L88 62L91 64L90 68H86Z'),
  ],
  longship: [
    sky(), cloud(10, 18), fill(SEA, rect(0, 62, 120, 22)), line(CRUST, 3, 'M60 10V56'), fill(PALE, 'M34 14H86Q92 30 86 44H34Q40 30 34 14Z'),
    fill(RED, 'M42 14H51Q56 30 51 44H42Q47 30 42 14Z', 'M60 14H69Q74 30 69 44H60Q65 30 60 14Z', 'M78 14H86Q92 30 86 44H78Q83 30 78 14Z'),
    fill('#7a4a28', 'M12 34Q14 60 34 66H88Q108 60 110 32Q104 32 103 36Q100 52 86 54H36Q22 52 18 36Q16 30 12 34Z'), fill('#7a4a28', 'M103 36Q100 26 110 26L117 29L110 33Z'),
    fill(GOLD, each(row(3, 40, 20, 56), (x, y) => oval(x, y, 4.5))), fill(BLUE, each(row(2, 50, 20, 56), (x, y) => oval(x, y, 4.5))), line(DEEP, 2, 'M0 70Q8 66 16 70T32 70T48 70T64 70T80 70T96 70T112 70T128 70'),
  ],
  'flat-pack': [
    sky('#e9eef2'), fill(BLUE, rect(6, 14, 108, 40)), fill('#f2c933', rect(16, 22, 60, 16)), fill('#24497a', rect(84, 34, 20, 20)), fill('#c9cfd3', rect(0, 54, 120, 30)),
    fill('#cfa06a', 'M22 60H66V76H22Z'), fill('#b5854f', 'M66 60L74 56V72L66 76Z'), fill('#dfb684', 'M22 60L30 56H74L66 60Z'), line(CRUST, 1.4, 'M44 60V76M30 68H38'),
    line('#e0b27a', 4, 'M90 58V78M106 58V78M90 66H106M90 58H106'),
  ],
  'green-valley': [
    sky(), cloud(80, 14), fill('#9db0ab', 'M0 40L20 22L40 36L64 14L88 34L106 24L120 36V60H0Z'), fill('#ffffff', 'M64 14L55 23L62 22L68 25L74 22Z'),
    fill('#6fa05a', 'M0 44Q26 32 54 44L56 84H0Z', 'M66 44Q96 30 120 42V84H64Z'), fill('#4c5a50', 'M52 42H70L74 72H48Z'), fill('#eef7fa', 'M56 42H66L68 74H54Z'),
    fill(SEA, 'M34 76Q60 68 88 76L96 84H26Z'), fill('#86b56c', 'M0 62Q22 52 44 74L36 84H0Z', 'M120 60Q98 54 78 74L90 84H120Z'),
  ],
  'greek-islands': [
    sky(), fill(DEEP, rect(0, 34, 120, 50)), fill('#8f9f86', 'M0 36Q14 24 30 36Z', 'M44 36Q58 28 72 36Z'), fill('#b49a78', 'M40 84Q50 56 78 48L120 44V84Z'),
    fill(PALE, rect(66, 50, 18, 16), rect(86, 40, 20, 22), rect(52, 66, 22, 18), rect(78, 64, 24, 20), rect(104, 54, 16, 30)),
    fill('#2f6fb3', 'M87 40Q96 26 105 40Z', 'M53 66Q63 54 73 66Z'), fill('#2f6fb3', rect(72, 57, 5, 9), rect(88, 72, 6, 12), rect(94, 48, 5, 8), rect(110, 62, 5, 7)), line(PALE, 1.5, 'M96 26V33M93.5 28.5H98.5'),
    fill(PALE, 'M16 58h14l-3 5h-8Z', 'M22 44v12h-8Z', 'M24 46v10h6Z'),
  ],
  istanbul: [
    sky('#f0dfc8'), fill('#8fb3c4', rect(0, 58, 120, 26)), fill('#b98f6a', rect(0, 50, 40, 10), rect(84, 50, 36, 10)),
    fill('#7d6b66', rect(8, 38, 26, 14), 'M8 38Q10 24 21 23Q32 24 34 38Z', 'M2 52V20L3.5 14L5 20V52Z', 'M37 52V20L38.5 14L40 20V52Z'),
    line(INK, 3, 'M52 66V26M76 66V26'), line(INK, 2, 'M28 56H100'), line(INK, 1.4, 'M28 56Q44 46 52 26Q64 60 76 26Q84 46 100 56'), line(PALE, 1.5, 'M10 70H30M50 76H78M88 70H108'),
  ],
  sneaker: [
    sky('#ececea'), fill(RED, 'M20 22H46L52 34Q70 48 96 50Q108 52 108 62H20Q14 42 20 22Z'), fill('#1f2226', 'M20 22H46L49 28L20 34Z', 'M76 44Q92 48 98 50Q108 52 108 62H80Q86 52 76 44Z', 'M18 50H40V62H20Z'),
    fill(PALE, 'M18 62H109Q110 72 104 72H22Q17 70 18 62Z'), line(PALE, 3, 'M50 34L58 28M57 40L65 33M65 44L73 38'), line('#1f2226', 1.5, 'M18 67H108'), fill(PALE, oval(32, 42, 5)),
  ],
  dubai: [
    sky('#f3dcc0'), fill('#d9b98c', rect(0, 70, 120, 14)), fill('#7d97a8', rect(6, 44, 12, 28), rect(22, 34, 10, 38), rect(84, 38, 11, 34), rect(100, 28, 12, 44)),
    fill('#5c7689', rect(34, 48, 12, 24), rect(72, 46, 10, 26)), fill('#a8bfcc', 'M50 72V48H53V34H56V20H58L59.5 4L61 20H63V34H66V48H69V72Z'), line('#5c7689', 1.2, 'M59.5 20V72M53 48H66M56 34H63'),
    fill(PALE, 'M100 72Q98 58 112 52L112 72Z'),
  ],
  film: [
    sky('#e6e2d8'), fill(INK, rect(22, 34, 76, 40)), fill(PALE, 'M22 32L96 14L98 24L24 42Z'), fill(INK, 'M30 30L40 27.6L46 36.6L36 39Z', 'M50 25L60 22.7L66 31.8L56 34.2Z', 'M70 20.3L80 17.9L86 27L76 29.4Z'),
    line(PALE, 1.5, 'M28 52H92M28 64H92M52 52V74M72 52V74'), fill(GOLD, 'M58 44L66 48L58 52Z'),
  ],
  everest: [
    sky('#c3dcec'), fill('#7f8fa0', 'M0 84L24 48L38 58L64 10L92 52L104 44L120 66V84Z'), fill('#ffffff', 'M64 10L44 46L54 42L60 50L68 40L78 48L86 43Z', 'M24 48L16 60L25 57L32 60L31 53Z'),
    fill('#5e6d7d', 'M64 10L92 52L104 44L120 66V84H78Q80 50 64 10Z'), fill('#ffffff', 'M64 10L78 34L74 38Z'), line(RED, 1.6, 'M64 10V2L70 4.5L64 7'),
  ],
  beach: [
    sky(), fill(SEA, rect(0, 34, 120, 50)), fill('#86d3d6', 'M0 84V60Q50 40 120 52V84Z'), fill(PALE, 'M0 84V66Q52 47 120 59V84Z'), fill(SAND, 'M0 84V69Q54 51 120 63V84Z'),
    ...palm(92, 70, 40), ...palm(104, 74, 30), fill(RED, 'M22 66Q32 52 44 64Z'), line(CRUST, 2, 'M33 60L36 76'),
  ],
  'water-villas': [
    sky(), cloud(14, 16), fill('#46bcc6', rect(0, 32, 120, 52)), fill('#7ad6d6', 'M0 54Q50 44 120 58V84H0Z'), fill(SAND, 'M0 84V72Q34 62 60 84Z'),
    line(CRUST, 4, 'M20 74L110 48'), line(CRUST, 2, each([[60, 46], [82, 40], [102, 36]], (x, y) => `M${x + 2} ${y + 10}v10M${x + 12} ${y + 10}v10`)),
    fill('#e7d3ad', each([[60, 46], [82, 40], [102, 36]], (x, y) => rect(x, y, 14, 10))), fill('#9b6b3c', each([[60, 46], [82, 40], [102, 36]], (x, y) => `M${x - 3} ${y}l10 -9l10 9Z`)), ...palm(14, 74, 34),
  ],
  khan: [
    sky('#dfe6d2'), fill(GRASS, 'M0 58Q40 48 120 56V84H0Z'), fill(PALE, 'M4 58V46Q16 36 28 46V58Z'), fill(RED, rect(13, 49, 6, 9)),
    fill('#6b3f25', 'M34 84Q34 60 60 58Q86 60 88 84Z'), fill('#d5a37a', oval(60, 42, 12, 14)), fill('#7a5230', 'M42 34Q44 16 60 12Q76 16 78 34Q60 28 42 34Z'),
    fill('#4a2f1a', 'M40 32Q60 24 80 32V39Q60 31 40 39Z', 'M53 54Q60 50 67 54L60 68Z'), line('#4a2f1a', 2, 'M52 50Q60 46 68 50', 'M53 41H57M63 41H67'), line(GOLD, 3, 'M60 12V5'),
  ],
  chip: [
    sky('#1f4a3c'), line('#c9a64a', 2, each(row(5, 38, 11, 0), (x) => `M${x} 0V20M${x} 64V84`), each([[0, 28], [0, 36], [0, 44], [0, 52]], (_, y) => `M0 ${y}H28M92 ${y}H120`)),
    fill('#d8d8d4', rect(28, 18, 64, 48)), fill(INK, rect(33, 22, 54, 40)), fill('#59626b', rect(44, 30, 32, 24)), line('#aeb8c1', 1.2, 'M44 38H76M44 46H76M54.6 30V54M65.3 30V54'), fill(GOLD, oval(37, 26, 1.8)),
  ],
  karst: [
    sky(), fill('#3fb1bf', rect(0, 46, 120, 38)), fill('#7b8d7a', 'M4 48Q6 22 18 20Q30 22 32 48Z', 'M84 48Q86 16 100 14Q114 18 116 48Z'), fill('#5f7d58', 'M30 52Q32 24 50 20Q66 24 70 52Z'),
    fill(LEAF, 'M34 36Q38 22 50 20Q62 22 66 36Q50 30 34 36Z', 'M88 30Q92 15 100 14Q110 16 112 30Q100 24 88 30Z'), fill(SAND, oval(50, 53, 24, 3.5)), fill(CRUST, 'M66 68H96L90 73H72Z'), line(CRUST, 2, 'M70 78H94M80 68V56'), fill(PALE, 'M80 54V66H92Z'),
  ],
  singapore: [
    sky('#cfdcec'), fill('#8ea6b8', rect(2, 30, 10, 36), rect(14, 20, 11, 46), rect(27, 34, 9, 32)), fill('#6f8ba0', rect(48, 26, 11, 40), rect(69, 26, 11, 40), rect(90, 26, 11, 40)),
    fill(PALE, 'M42 22Q74 16 110 20L106 26H46Z'), fill(LEAF, each(row(6, 52, 9, 19.5), (x, y) => oval(x, y, 2.4, 1.8))), fill('#5b8fa8', rect(0, 66, 120, 18)),
    fill(PALE, 'M14 66Q14 54 22 52Q20 60 26 62Q28 52 34 54Q34 62 40 66Z'), line(PALE, 1.4, 'M46 74H76M20 78H40M84 78H108'), line('#4e6a80', 1.1, 'M48 36H59M48 46H59M48 56H59M69 36H80M69 46H80M69 56H80M90 36H101M90 46H101M90 56H101'),
  ],
  kangaroo: [
    sky('#f3d9b1'), fill('#c9713f', 'M0 62H120V84H0Z'), fill('#b0552e', 'M70 62Q74 48 90 48H108Q118 50 120 62Z'),
    fill('#8a5530', 'M50 12Q52 4 55 12L57 14Q66 15 66 20Q64 24 57 24Q56 32 58 38Q62 46 60 56Q54 66 44 64L46 74H60V78H40L36 62Q30 56 34 46Q40 34 48 28Q46 18 50 12Z', 'M36 52Q22 62 20 78H12Q14 56 34 44Z'),
    line('#8a5530', 4, 'M56 36L64 42L62 47'), fill(INK, oval(58, 18, 1.2)),
  ],
  medina: [
    sky('#f0dcc0'), fill('#c9784d', rect(0, 10, 120, 74)), fill('#2f7f8f', 'M34 84V46Q28 24 60 16Q92 24 86 46V84Z'), fill('#e8c67e', 'M40 84V48Q36 30 60 23Q84 30 80 48V84Z'), fill('#7a4326', 'M46 84V50Q43 36 60 30Q77 36 74 50V84Z'),
    line('#e8c67e', 1.4, 'M60 30V84M46 58H74M46 70H74'), line('#e9d7b2', 2, each(row(10, 0, 12, 10), (x, y) => `M${x} ${y}l6 6l6 -6`)), fill(GOLD, 'M14 34H22L25 46L18 56L11 46Z', 'M98 34H106L109 46L102 56L95 46Z'), line(INK, 1.4, 'M18 16V34M102 16V34'),
  ],
  pyramids: [
    sky('#f4e2bd'), fill('#f0b94e', oval(98, 18, 8)), fill('#e3c27f', rect(0, 62, 120, 22)), fill('#d9b066', 'M2 66L30 32L58 66Z', 'M34 70L70 18L106 70Z', 'M90 68L104 50L118 68Z'),
    fill('#b98c47', 'M30 32L58 66H40Z', 'M70 18L106 70H82Z', 'M104 50L118 68H109Z'), line('#a57b3c', 1, 'M58 36H77M50 48H86M42 60H97'),
  ],
  drumstick: [
    sky('#bfd3da'), line(BONE, 9, 'M70 54L98 70'), fill(BONE, oval(100, 67, 5), oval(97, 74, 5)), fill(MEAT, 'M78 60Q66 70 44 64Q16 54 18 32Q24 10 48 16Q68 22 76 42Q82 52 78 60Z'),
    line(CRUST, 2, 'M78 60Q66 70 44 64Q16 54 18 32Q24 10 48 16Q68 22 76 42Q82 52 78 60Z'), line('#dc9a5c', 4, 'M28 34Q32 22 44 24'),
  ],
  wing: [
    sky('#bfd3da'), ...wing('M34 8Q52 4 60 18Q64 34 58 46Q74 48 78 60Q80 76 62 78Q42 76 40 58Q36 44 32 34Q24 18 34 8Z', 'M34 14L26 6M72 70L84 76'), line('#dc9a5c', 4, 'M42 16Q50 18 50 32M54 58Q64 58 66 66'),
  ],
  'skinny-wing': [
    sky('#bfd3da'), ...wing('M14 20Q22 12 32 22L62 46L94 62Q104 68 98 73Q90 76 82 68L52 54L20 34Q10 28 14 20Z', 'M18 24L8 14M96 68L112 78'), line('#dc9a5c', 3, 'M24 24L48 44L74 58'),
  ],
  snake: [
    sky('#e6ead6'), line('#4d7a3f', 22, 'M112 22Q96 8 78 18Q64 26 74 38'), line('#6f9c55', 13, 'M112 22Q96 8 78 18Q64 26 74 38'),
    fill('#4d7a3f', 'M88 34Q70 22 44 26Q22 28 12 38L60 44L12 50Q26 66 52 64Q78 64 90 52Z'), fill('#d98a86', 'M22 40L62 44L22 48Z'), fill(PALE, 'M18 38L22 44L25 38.6Z', 'M18 50L22 45L25 49Z'), fill(GOLD, oval(52, 34, 3.4)), fill(INK, oval(52, 34, 1.4)),
    line(BLUE, 4, 'M4 44H50'),
  ],
  football: [
    sky(), fill('#6b9a55', rect(0, 50, 120, 34)), line(PALE, 1.5, 'M0 62H120M60 50V84'), fill('#24508f', 'M66 8H112V34H66Z'), fill(PALE, rect(66, 21, 46, 7)), fill(RED, rect(66, 23.2, 46, 2.6)), line(INK, 2, 'M66 4V50'),
    fill(GOLD, each([[80, 17], [87, 20], [90, 26], [86, 31], [74, 31], [71, 24], [74, 19]], (x, y) => oval(x, y, 1.5))), fill(PALE, oval(34, 54, 17)), line(INK, 1.5, oval(34, 54, 17)),
    fill(INK, 'M34 46L41 51L38.5 59H29.5L27 51Z', 'M34 37L39 39L34 42L29 39Z', 'M50 49L51 56L46 52Z', 'M18 49L17 56L22 52Z', 'M42 68L45 65L41 64Z', 'M26 68L23 65L27 64Z'),
  ],
  diamond: [
    sky('#3a3f47'), fill('#cfe6ee', 'M36 24H84L102 42L60 78L18 42Z'), fill('#eef8fb', 'M36 24L48 42H18Z', 'M60 24L72 42H48Z', 'M84 24L102 42H72Z'), fill('#a5c9d6', 'M48 42H72L60 78Z'), line('#7fa9b8', 1.4, 'M36 24H84L102 42L60 78L18 42ZM18 42H102M36 24L48 42L60 24L72 42L84 24M48 42L60 78L72 42'),
    line(PALE, 2, 'M100 12V22M95 17H105M18 62V70M14 66H22'),
  ],
  chad: [
    sky('#ebebea'), fill('#f1d3b8', 'M44 20Q60 10 78 20L80 36L86 44L80 48L80 56Q84 66 74 70L56 66L50 84H26Q34 66 40 52Z'), fill('#e2bd4f', 'M38 34Q34 12 58 6Q80 6 82 22Q72 18 62 22Q56 26 54 38L50 46L46 60Q42 50 38 34Z'),
    fill('#cfa239', 'M50 46Q52 58 62 60L70 56L82 56Q86 68 74 72L58 68Q48 60 46 54Z'), line(INK, 1.6, 'M66 32H76M80 36L86 44L80 48M70 58H80'), fill(INK, oval(72, 36, 1.5)),
  ],
  seashells: [
    fill('#7fcbd3', rect(0, 0, 120, 26)), fill(PALE, 'M0 24Q20 18 40 25T80 24T120 24V34H0Z'), fill(SAND, 'M0 30Q20 24 40 31T80 30T120 30V84H0Z'),
    fill('#e9a48f', 'M36 74L16 52Q20 36 38 36Q56 36 60 52L42 74Z'), line('#b9674f', 1.6, 'M39 73L22 47M39 73L30 39M39 73V36M39 73L48 39M39 73L55 47'),
    fill('#f2e3c6', 'M74 70Q70 48 86 44Q104 46 102 62Q98 74 84 72Q92 66 90 60Q84 54 80 62Z'), line('#b99a68', 1.6, 'M76 56Q88 48 100 56M75 64Q78 56 86 56'), line('#d98a4b', 5, 'M72 40L82 34M77 31V43M72 34L82 40'),
  ],
  dodo: [
    sky('#dfe9e2'), fill(GRASS, 'M0 68Q60 60 120 68V84H0Z'), line(GOLD, 4, 'M56 62V76L50 78M56 76L62 78M70 62V75L64 78M70 75L76 78'), fill('#8c8f94', 'M42 44Q48 34 64 36Q90 34 92 50Q90 66 66 66Q44 64 42 44Z', 'M42 48Q36 34 38 22Q42 10 52 12Q60 16 58 26Q54 32 58 42Z'),
    fill('#d9c9a0', 'M42 16Q30 14 22 24Q18 32 24 34Q26 30 32 28Q40 28 42 24Z'), fill(PALE, 'M90 44Q104 34 106 44Q104 52 90 52Z', 'M66 48Q80 44 84 52Q78 60 66 56Z'), fill(INK, oval(47, 18, 1.6)),
  ],
} as const satisfies Record<string, readonly Shape[]>;

export type PictureName = keyof typeof PICTURE_SHAPES;
export const PICTURES: Readonly<Record<PictureName, readonly Shape[]>> = PICTURE_SHAPES;
