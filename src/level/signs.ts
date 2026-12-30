// Small drawings for the round pictures of the games, as SVG of 100 by 100: see `offers.ts`.

const NOTE_WIDTH = 5.2;
const head = (x: number, y: number) => `<ellipse cx="${x}" cy="${y}" rx="${NOTE_WIDTH}" ry="3.900" transform="rotate(-20 ${x} ${y})"/>`;
export const quarter = (x: number, y: number, up = 24) => `${head(x, y)}<path d="M${x + 4.5} ${y - 1}V${y - up}"/>`;
/** Two eighths. */
export const pair = (x: number, y: number) => `${head(x, y)}${head(x + 17, y - 3)}<path d="M${x + 4.5} ${y - 1}V${y - 22}M${x + 21.500} ${y - 4}V${y - 25}"/><path stroke-width="4.500" d="M${x + 4.5} ${y - 21}L${x + 21.500} ${y - 24}"/>`;
export const staff = (top: number, gap: number) => `<path class="level-lines" d="${[0, 1, 2, 3, 4].map((i) => `M0 ${top + i * gap}H100`).join("")}"/>`;
/** A river from the left to the right. */
export const RIVER = '<path class="level-river" d="M0 66C25 60 60 38 100 28V66C70 72 40 88 0 98Z"/>';
