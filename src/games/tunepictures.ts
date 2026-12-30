// The pictures of the songs in "The unknown song": what each song tells of, so that who cannot read knows it. Drawn here, as nobody has painted them.
// Knows no browser: each is the inside of an SVG, 100 wide and high.

const ink = (d: string, more = "") => `<path d="${d}" ${more}/>`;
const dot = (x: number, y: number, r = 2.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#4a3222" stroke="none"/>`;
const candle = (x: number) => `<rect x="${x - 3}" y="26" width="6" height="19" fill="#f4b6b0"/>${ink(`M${x} 11Q${x + 6} 19 ${x} 23Q${x - 6} 19 ${x} 11Z`, 'fill="#f6c445"')}`;
const bell = (x: number, y: number, turn: number) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})">${ink("M-19 24Q-14 18 -13 4Q-12 -14 0 -14Q12 -14 13 4Q14 18 19 24Z", 'fill="#f6c445"')}<circle cx="0" cy="28" r="5" fill="#d99a1f"/></g>`;

export const TUNE_PICTURES = {
  moon: ink("M62 12A40 40 0 1 0 88 66A33 33 0 0 1 62 12Z", 'fill="#f9dc7a"') + ink("M44 50Q48 46 52 50M42 66Q50 73 58 67") + ink("M80 22V34M74 28H86", 'stroke-width="3"'),
  lamb:
    ink("M34 70V88M44 72V88M62 72V88M72 70V88", 'stroke-width="5"') +
    ink("M28 66Q14 62 20 50Q14 38 28 36Q32 24 45 29Q55 20 64 30Q78 27 79 41Q90 48 80 58Q80 71 66 69Q56 78 47 70Q36 77 28 66Z", 'fill="#fffdf6"') +
    ink("M12 44Q8 30 20 28Q34 26 34 40Q34 56 24 58Q14 57 12 44Z", 'fill="#e6cdb0"') + ink("M32 32Q42 28 42 37Q38 43 33 39", 'fill="#e6cdb0"') + dot(20, 40) + ink("M15 50Q19 53 23 50"),
  // It looks out of its clock.
  cuckoo:
    ink("M14 44L50 10L86 44Z", 'fill="#a5673a"') + '<rect x="22" y="44" width="56" height="42" fill="#e2b783"/><circle cx="50" cy="60" r="17" fill="#6b4226"/>' +
    ink("M38 66Q36 52 48 50Q58 50 60 58L72 61L60 65Q58 74 48 74Q40 74 38 66Z", 'fill="#8fb4cf"') + dot(52, 58) + ink("M34 86V95M66 86V95") + dot(34, 95, 3.5) + dot(66, 95, 3.5),
  bells: bell(33, 46, 16) + bell(67, 46, -16) + ink("M50 26Q30 6 24 20Q24 32 50 26Q70 6 76 20Q76 32 50 26Z", 'fill="#d2493c"') + ink("M50 26L42 42M50 26L58 42"),
  bee:
    ink("M46 44Q30 12 50 12Q64 16 54 44Z", 'fill="#dcecf5"') + ink("M58 44Q62 14 78 22Q86 34 64 48Z", 'fill="#dcecf5"') +
    ink("M20 60Q22 42 50 42Q82 42 86 60Q82 80 50 80Q22 80 20 60Z", 'fill="#f6c445"') + ink("M46 43Q40 60 46 79M59 43Q54 60 59 79M71 47Q67 60 71 76", 'stroke-width="6"') +
    dot(31, 57) + ink("M27 67Q31 71 36 68M26 46Q20 34 12 36M33 43Q30 30 22 28M86 60L94 60"),
  duck:
    ink("M10 78Q24 70 36 78T62 78T90 78M22 90Q36 83 48 90T76 90", 'stroke="#3b6ea5"') +
    ink("M30 40Q26 16 48 14Q68 16 66 36Q64 44 60 48Q76 54 90 44Q90 74 62 76Q26 78 26 58Q28 48 36 46Z", 'fill="#f9dc4a"') + ink("M31 28L12 32Q16 40 32 39Z", 'fill="#ee8b2c"') + dot(44, 28, 3.2) + ink("M50 58Q62 66 74 57"),
  star: ink("M50 8L61.500 36L92 38.500L69 58.500L76 88L50 72L24 88L31 58.500L8 38.500L38.500 36Z", 'fill="#f6c445"') + dot(42, 48) + dot(58, 48) + ink("M42 58Q50 65 58 58"),
  // One stone falls out of it.
  bridge:
    ink("M4 84Q18 77 30 84T56 84T82 84L96 82", 'stroke="#3b6ea5"') +
    ink("M6 78V34H12V26H26V34H42V48Q26 50 26 78ZM94 78V34H88V26H74V34H58V48Q74 50 74 78Z", 'fill="#c9c2b4"') + ink("M7 46H40M60 46H93M16 34V46M84 34V46M12 60H27M73 60H88", 'stroke-width="2.500"') +
    '<rect x="42" y="56" width="15" height="11" fill="#c9c2b4" transform="rotate(24 50 61)"/>' + ink("M44 40L46 48M55 40L53 49", 'stroke-width="2.500"'),
  barn:
    ink("M14 46L24 24L50 10L76 24L86 46V88H14Z", 'fill="#cf5b45"') + ink("M8 48L21 22L50 7L79 22L92 48", 'stroke-width="5"') +
    '<rect x="33" y="54" width="34" height="34" fill="#fffdf6"/>' + ink("M33 54L67 88M67 54L33 88") + '<rect x="42" y="25" width="16" height="15" fill="#6b4226"/>',
  hat:
    ink("M56 42Q58 14 88 6Q92 28 68 46", 'fill="#d2493c"') + ink("M60 44Q68 24 84 12", 'stroke-width="2.500"') +
    ink("M26 66Q24 34 50 34Q76 34 74 66Z", 'fill="#4f7fae"') + ink("M6 62Q22 74 50 74Q78 74 94 62Q92 86 50 87Q8 86 6 62Z", 'fill="#4f7fae"') + ink("M26 62Q50 70 74 62", 'stroke="#f6c445" stroke-width="5"'),
  cradle:
    ink("M58 54Q56 18 80 16Q96 22 92 56Z", 'fill="#8fb4cf"') + '<circle cx="70" cy="46" r="11" fill="#f5d3b3"/>' + ink("M64 46Q66 49 69 46M73 46Q75 49 78 46", 'stroke-width="2.500"') +
    ink("M8 50Q30 40 60 54H92L84 80H20Z", 'fill="#c98e55"') + ink("M22 56L27 78M40 55L43 79M60 56V79M76 56L74 79", 'stroke-width="2.500"') + ink("M12 82Q50 100 90 82", 'stroke-width="5"'),
  ship:
    ink("M50 8V66", 'stroke-width="4"') + ink("M46 14Q22 34 16 58H46Z", 'fill="#fffdf6"') + ink("M55 18Q78 36 82 58H55Z", 'fill="#f3dcc0"') +
    ink("M50 8L66 12L50 17", 'fill="#d2493c"') + ink("M8 66H92Q88 86 74 88H28Q14 86 8 66Z", 'fill="#a5673a"') + ink("M4 92Q16 85 28 92T52 92T76 92T96 91", 'stroke="#3b6ea5"') + dot(32, 76) + dot(50, 76) + dot(68, 76),
  tree:
    '<rect x="43" y="80" width="14" height="14" fill="#a5673a"/>' + ink("M50 6L68 32H60L78 56H68L88 82H12L32 56H22L40 32H32Z", 'fill="#5f9a56"') +
    '<g stroke-width="2"><circle cx="50" cy="30" r="4" fill="#d2493c"/><circle cx="40" cy="52" r="4" fill="#f6c445"/><circle cx="60" cy="56" r="4" fill="#d2493c"/><circle cx="32" cy="74" r="4" fill="#d2493c"/><circle cx="54" cy="74" r="4" fill="#f6c445"/><circle cx="74" cy="75" r="4" fill="#d2493c"/></g>',
  cake:
    candle(32) + candle(50) + candle(68) + ink("M16 58Q16 45 50 45Q84 45 84 58V84Q84 92 50 92Q16 92 16 84Z", 'fill="#e2b783"') +
    ink("M16 58Q16 45 50 45Q84 45 84 58V64Q78 74 72 64Q66 78 58 66Q50 78 42 66Q35 78 29 65Q22 74 16 64Z", 'fill="#fff0f0"'),
  goose:
    ink("M46 78V93M46 93H37M60 78V93M60 93H51", 'stroke="#d9741c" stroke-width="4"') +
    ink("M32 24Q34 10 46 12Q57 15 53 33Q50 44 55 49Q72 42 94 48Q90 78 60 80Q30 80 32 58Q38 44 38 34Q32 32 32 24Z", 'fill="#fffdf6"') + ink("M33 20L14 26Q22 33 34 31Z", 'fill="#ee8b2c"') + dot(43, 22) + ink("M54 60Q68 68 84 55"),
  swan:
    ink("M10 82Q24 75 36 82T62 82T92 82", 'stroke="#3b6ea5"') +
    ink("M26 26Q28 10 41 12Q57 17 47 38Q38 54 46 60Q58 36 92 34Q94 76 58 77Q24 78 28 54Q42 34 36 26Q32 24 30 32Z", 'fill="#fffdf6"') + ink("M27 24L15 36L31 33Z", 'fill="#ee8b2c"') + dot(37, 20) + ink("M54 62Q66 46 84 44M58 68Q72 60 86 54"),
  flower:
    ink("M50 52Q53 76 49 95", 'stroke="#4d8a48" stroke-width="5"') + ink("M51 78Q66 62 80 70Q72 86 51 84ZM49 88Q34 72 22 80Q30 94 49 93Z", 'fill="#7db56f"') +
    [0, 60, 120, 180, 240, 300].map((turn) => `<ellipse cx="50" cy="19" rx="10" ry="13" fill="#e98fb0" transform="rotate(${turn} 50 38)"/>`).join("") + '<circle cx="50" cy="38" r="9" fill="#f6c445"/>',
} as const satisfies Readonly<Record<string, string>>;
export type TunePicture = keyof typeof TUNE_PICTURES;
export const isTunePicture = (name: string): name is TunePicture => Object.hasOwn(TUNE_PICTURES, name);

/** While nobody knows it. */
export const UNKNOWN = '<path stroke-width="9" d="M32 36Q32 18 50 18Q68 18 68 36Q68 48 51 53V64"/><circle cx="51" cy="81" r="6" fill="#4a3222" stroke="none"/>';

/** NOTE: It has no name, not even for a screen reader: what it shows is the riddle. */
export const drawingOf = (inner: string): string => `<svg class="tune-picture" viewBox="0 0 100 100" aria-hidden="true">${inner}</svg>`;
