// Small signs in the line of a pen, for whoever cannot read: in the corner with the tone heard last, on the buttons of the pause, and
// on the screen of the level. All in a square of 32, see `icons.css`.

import "./icons.css";

const icon = (inner: string) => `<svg class="icon" viewBox="0 0 32 32" aria-hidden="true">${inner}</svg>`;

export const ICONS = {
  ear: icon('<path d="M9 13C9 7 13 4 17 4C22 4 25 8 25 12.500C25 18 19.500 18.500 19 23C18.700 26 17 28 14.500 28C12.500 28 11 26.500 11 24.500"/><path d="M13 13.500C13 10 14.800 8.200 17.200 8.200C19.500 8.200 21 10 21 12.300C21 15.500 17 15.500 16.500 19"/>'),
  keys: icon('<path d="M4.500 7H27.500V25H4.500ZM12.200 18V25M19.800 18V25"/><path class="icon-full" d="M9.700 7H14.700V18H9.700ZM17.300 7H22.300V18H17.300Z"/>'),
  /** Two hands which meet. */
  clap: icon('<path d="M9 27L6 17C5 13.500 8 12.800 9 15.500L10.500 19L13.500 8C14.300 5.500 17.300 6.300 16.700 9L15.500 25Z"/><path d="M19.500 26L18.800 14L23 7.500C24.500 5.300 27 7 25.800 9.300L25 24Z"/><path d="M9 6L7 3.500M13 4V1.500M20 4.500L21 2"/>'),
  /** Some sound, but which? */
  sound: icon('<path d="M3 17C5 9 7 9 9 17S13 25 15 17S19 9 21 17S25 25 28 15"/>'),
  speaker: icon('<path class="icon-full" d="M5 12.500H9.500L16 7V25L9.500 19.500H5Z"/><path d="M20 12Q23 16 20 20M23.500 8.500Q29 16 23.500 23.500"/>'),
  /** The same, silent. */
  silent: icon('<path class="icon-full" d="M5 12.500H9.500L16 7V25L9.500 19.500H5Z"/><path d="M20.500 12.500L27.500 19.500M27.500 12.500L20.500 19.500"/>'),
  /** Two notes joined by a beam: the band plays along. */
  band: icon('<path d="M11 24V7L26 4V21M11 11.500L26 8.500"/><circle class="icon-full" cx="8" cy="24.500" r="3.200"/><circle class="icon-full" cx="23" cy="21.500" r="3.200"/>'),
  /** The same, silent. */
  noBand: icon('<path d="M9 25V7L20 4.800V11M9 11.500L20 9.300"/><circle class="icon-full" cx="6.200" cy="25.200" r="3"/><path d="M19.500 18L27.500 26M27.500 18L19.500 26"/>'),
  /** Somebody says something. */
  says: icon('<path d="M4.500 6H27.500V20.500H15L9 26.500V20.500H4.500Z"/><path d="M10 13.300V13.300M16 13.300V13.300M22 13.300V13.300"/>'),
  /** A piano as it stands in the room, seen from the front. */
  piano: icon('<path d="M4.500 5H27.500V15.500H4.500ZM3 15.500H29V20.500H3ZM5.500 20.500V28M26.500 20.500V28M9 15.500V20.500M13 15.500V20.500M17 15.500V20.500M21 15.500V20.500M25 15.500V20.500M12 9H20"/>'),
  /** The keys on the screen, and a finger which taps them. */
  screen: icon('<path d="M13 21H4.500V6H27.500V12M10.300 6V15M16 6V12.500M21.700 6V10.500"/><path d="M17 29L13.500 24.500C12 22.500 14 21 15.500 22.300L17.300 24V15.500C17.300 13 20.700 13 20.700 15.500V20L25 21C27 21.500 27.500 22.700 27.300 24.500L26.500 29"/>'),
  goOn: icon('<path class="icon-full" d="M10 6L26 16L10 26Z"/>'),
  again: icon('<path d="M8 11.500A10 10 0 1 1 6 17.500"/><path class="icon-full" d="M5 5.500L7 14L14.500 10Z"/>'),
  /** Back to the way through the level: three stops, and the path between them. */
  level: icon('<circle cx="6" cy="24" r="3.200"/><circle cx="15.500" cy="10" r="3.200"/><circle cx="26.500" cy="21" r="3.200"/><path d="M9.200 18.500V18.500M11.700 15V15M19.700 13.500V13.500M22.300 16.300V16.300"/>'),
  /** The map with the way through the worlds. */
  map: icon('<path d="M4 7.500L12 4.500L20 7.500L28 4.500V24.500L20 27.500L12 24.500L4 27.500ZM12 4.500V24.500M20 7.500V27.500"/>'),
  /** The globe, as on a television: here one chooses the language. */
  globe: icon('<circle cx="16" cy="16" r="12"/><path d="M16 4C9 10 9 22 16 28C23 22 23 10 16 4ZM5.500 10.500Q16 14 26.500 10.500M5.500 21.500Q16 18 26.500 21.500"/>'),
  plus: icon('<path d="M16 5V27M5 16H27"/>'),
  /** To change something. */
  pencil: icon('<path d="M5 27L7 20L21.500 5.500L26.500 10.500L12 25ZM18.500 8.500L23.500 13.500"/>'),
  done: icon('<path d="M5 17L12.500 25L27 7.500"/>'),
  /** A rest: the moon, and somebody sleeps. */
  rest: icon('<path d="M16 6A11.500 11.500 0 1 0 27 20.500A9.500 9.500 0 0 1 16 6Z"/><path d="M22 5H28L22 12.500H28"/>'),
  heart: icon('<path d="M16 27C6 20 4 15.500 4 11.500C4 5.500 12.500 4 16 10.500C19.500 4 28 5.500 28 11.500C28 15.500 26 20 16 27Z"/>'),
  /** The notebook of the detective, with a magnifying glass on it. */
  notebook: icon('<path d="M7 4.500H26V27.500H7ZM11.500 4.500V27.500M4.500 9.500H9M4.500 16H9M4.500 22.500H9"/><circle cx="18" cy="13" r="3.700"/><path d="M20.800 15.800L23.500 19"/>'),
  close: icon('<path d="M8 8L24 24M24 8L8 24"/>'),
} as const;

export type IconName = keyof typeof ICONS;
