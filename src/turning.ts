// Turns the page with the phone where the phone does not do so itself, as its automatic rotation is off.
//
// * The browser lets no page change that setting, and only one in full screen, never on an iPhone, may turn the screen. So we feel
//   where down is, and turn `<body>` by CSS (`turning.css`). All of the page measures its own boxes, so it notices nothing else.
// * Where the phone turns the screen itself, it is faster than we are, and nothing is left for us to do.
//
// More on it: docs/LEVEL.md, "Turning the phone".

import "./turning.css";

/** As the browser tells it, in degrees; `null` without a sensor. */
export interface Tilt {
  beta: number | null;
  gamma: number | null;
}

/** So far the phone is turned counterclockwise, in degrees, as `screen.orientation.angle` counts. */
export type Quarter = 0 | 90 | 180 | 270;

/** Lying flatter than this, in degrees, nobody can tell which side is up. */
const FLAT = 25;
/** In degrees from a quarter: between two of them, all stays as it is. */
const NEAR = 30;
/** In seconds: longer than a phone takes which turns the screen itself, and than a hand shakes. */
export const HOLDS = 0.8;

/** Which side of the device is up: 0 to 360 degrees counterclockwise from its own upper side, or undefined if it lies flat. */
export function rollOf({ beta, gamma }: Tilt): number | undefined {
  if (beta === null || gamma === null) return undefined;
  const [b, g] = [(beta * Math.PI) / 180, (gamma * Math.PI) / 180];
  // The direction away from the earth, along the width and the height of the device (Device Orientation and Motion, section 3.1).
  const [x, y] = [-Math.cos(b) * Math.sin(g), Math.sin(b)];
  if (Math.hypot(x, y) < Math.sin((FLAT * Math.PI) / 180)) return undefined;
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

/** The quarter in which the device is held, once it has been held so for `HOLDS`. */
export class Holding {
  /** Undefined until it is known. */
  quarter: Quarter | undefined;
  private next: { quarter: Quarter; since: number } | undefined;

  /** Returns in how many seconds to call `settle`, or undefined if there is nothing to wait for. */
  feel(tilt: Tilt, now: number): number | undefined {
    const roll = rollOf(tilt);
    const quarter = roll === undefined ? undefined : (((Math.round(roll / 90) % 4) * 90) as Quarter);
    const isNear = roll !== undefined && Math.abs(roll - Math.round(roll / 90) * 90) <= NEAR;
    if (quarter === undefined || !isNear || quarter === this.quarter) this.next = undefined;
    else if (this.next?.quarter !== quarter) this.next = { quarter, since: now };
    this.settle(now);
    return this.next && this.next.since + HOLDS - now;
  }

  settle(now: number): void {
    // NOTE: A timer may come a little early.
    if (this.next === undefined || now < this.next.since + HOLDS - 0.005) return;
    this.quarter = this.next.quarter;
    this.next = undefined;
  }
}

/** By how much the page has to be turned clockwise, on a screen which the device has turned by `angle` itself. */
export const turnOf = (held: Quarter | undefined, angle: number): Quarter => (held === undefined ? 0 : (((((held - angle) % 360) + 360) % 360) as Quarter));

type Sensor = typeof DeviceOrientationEvent & { requestPermission?(): Promise<PermissionState> };
const sensor = (): Sensor | undefined => (globalThis as { DeviceOrientationEvent?: Sensor }).DeviceOrientationEvent;

let isFelt = false;
let listen = (): void => {};

/** An iPhone tells it only if somebody has allowed it, after a tap. */
export const mayAskToTurn = (): boolean => !isFelt && isTouched() && sensor()?.requestPermission !== undefined;

/** To be called by a tap. */
export async function askToTurn(): Promise<void> {
  if ((await sensor()?.requestPermission?.()) === "granted") listen();
}

/** NOTE: A laptop may have such a sensor, too, but nobody turns it to see the notes. */
const isTouched = (): boolean => matchMedia("(pointer: coarse)").matches;
const angleOfScreen = (): number => (screen.orientation as ScreenOrientation | undefined)?.angle ?? (window as { orientation?: number }).orientation ?? 0;
/** The keyboard of the phone comes where the phone thinks that below is, so the page stands so, too. */
const isTyping = (): boolean => document.activeElement instanceof HTMLInputElement && document.activeElement.inputMode !== "none" && ["text", "search", "number"].includes(document.activeElement.type);

/** For the whole life of the page. Its styles need `turning.css`. */
export function followTurning(): void {
  const { body } = document;
  body.classList.add("turning");
  if (!isTouched()) return;
  const holding = new Holding();
  let timer = 0;
  const show = () => {
    const turn = isTyping() ? 0 : turnOf(holding.quarter, angleOfScreen());
    if (turn === 0) delete body.dataset.turn;
    else body.dataset.turn = String(turn);
  };
  // NOTE: The browser tells only changes, and a phone on the music stand does not move. So a timer looks, too.
  const later = (seconds: number) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      holding.settle(performance.now() / 1000);
      show();
    }, 1000 * seconds);
  };
  const feel = (event: DeviceOrientationEvent) => {
    if (event.beta === null || event.gamma === null) return;
    isFelt = true;
    const before = holding.quarter;
    const rest = holding.feel(event, performance.now() / 1000);
    if (rest !== undefined) later(rest);
    if (holding.quarter !== before) show();
  };
  listen = () => {
    window.removeEventListener("deviceorientation", feel);
    window.addEventListener("deviceorientation", feel);
  };
  listen();
  // Without a tap, this succeeds only if it was allowed before.
  askToTurn().catch(() => {});
  // The device has turned the screen itself: then nothing may wait, or it is turned twice.
  screen.orientation?.addEventListener?.("change", show);
  window.addEventListener("orientationchange", show);
  document.addEventListener("focusin", show);
  // NOTE: Not at once: a tap on a button takes the focus away first, and must still find the button where it was.
  document.addEventListener("focusout", () => later(HOLDS));
}
