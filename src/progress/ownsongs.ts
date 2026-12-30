// The songs which a child has made with the fox, in "The fox's own song", as they are kept with its session: plain data, which any other screen
// can show, too. How they become notes on the staff: `songOf` in `../music/ownsong.ts`. See docs/SESSIONS.md, "The own songs". Knows no browser.

/** One key, struck once. All in beats, which are quarter notes, from the start of its two bars. */
export interface OwnNote {
  /** As a MIDI number; 60 is the middle C. */
  key: number;
  start: number;
  length: number;
}

export interface OwnSong {
  /** When it was made, in milliseconds since 1970. */
  made: number;
  /** In which level, by `nameOfLevel`. */
  level: string;
  /** Sharps in the key signature; flats are negative. */
  sharps: number;
  beatsPerBar: 3 | 4;
  /** Beats a minute. */
  tempo: number;
  /** The two bars of the fox, and those of the child; by start, then from the lowest key up. */
  question: OwnNote[];
  answer: OwnNote[];
  /** Whether the child has given it a heart, and when that was changed last; missing if never. With one, it never makes room for a newer song. */
  heart?: { on: boolean; changed: number };
}

/** Where the songs of a child are kept. */
export interface SongShelf {
  /** From the oldest to the newest. */
  readonly all: readonly OwnSong[];
  /** Keeps it at once. */
  add(song: Omit<OwnSong, "made">): void;
}

/** So many are kept for each child, as all of them have to fit on the screen as pictures. If there are more, the oldest one without a heart goes. */
export const MOST_SONGS = 12;
/** So many can have a heart: one place is always left for the next song. */
export const MOST_HEARTS = MOST_SONGS - 1;
export const BARS = 2;
/** The keys which the game knows, E2 to A5. */
const [LOWEST, HIGHEST] = [40, 81];
/** So many tones may be in two bars: chords of three for each hand, at every eighth. */
const MOST_NOTES = 96;

const isIn = (value: unknown, low: number, high: number): value is number => typeof value === "number" && value >= low && value <= high;
const isWholeIn = (value: unknown, low: number, high: number): value is number => isIn(value, low, high) && Number.isInteger(value);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const inOrder = (one: OwnNote, other: OwnNote) => one.start - other.start || one.key - other.key || one.length - other.length;

function readNotes(data: unknown, beats: number): OwnNote[] | undefined {
  if (!Array.isArray(data) || data.length === 0 || data.length > MOST_NOTES) return undefined;
  const notes: OwnNote[] = [];
  for (const one of data as unknown[]) {
    if (!isRecord(one)) return undefined;
    const { key, start, length } = one;
    // Nothing is shorter than an eighth.
    if (!isWholeIn(key, LOWEST, HIGHEST) || !isIn(start, 0, beats - 0.5) || !isIn(length, 0.5, beats - start) || !Number.isInteger(2 * start) || !Number.isInteger(2 * length)) return undefined;
    notes.push({ key, start, length });
  }
  return notes.sort(inOrder);
}

/** `undefined`: it is damaged, or something else. */
export function readOwnSong(data: unknown): OwnSong | undefined {
  if (!isRecord(data)) return undefined;
  const { made, level, sharps, beatsPerBar, tempo } = data;
  if (!isIn(made, 0, 8.64e15) || typeof level !== "string" || !/^\d-\d\d$/.test(level) || !isWholeIn(sharps, -7, 7) || !isWholeIn(tempo, 20, 300)) return undefined;
  if (beatsPerBar !== 3 && beatsPerBar !== 4) return undefined;
  const question = readNotes(data.question, BARS * beatsPerBar);
  const answer = readNotes(data.answer, BARS * beatsPerBar);
  const heart = readHeart(data.heart);
  return question && answer && { made, level, sharps, beatsPerBar, tempo, question, answer, ...(heart === undefined ? {} : { heart }) };
}

function readHeart(data: unknown): OwnSong["heart"] {
  if (!isRecord(data)) return undefined;
  const { on, changed } = data;
  return typeof on === "boolean" && isIn(changed, 0, 8.64e15) ? { on, changed } : undefined;
}

export const hasHeart = ({ heart }: OwnSong): boolean => heart?.on === true;

/** Those which are whole. */
export const readOwnSongs = (data: unknown): OwnSong[] => (Array.isArray(data) ? withoutDoubles(data.flatMap((one) => readOwnSong(one) ?? [])) : []);

/** The same for the same music, whenever it was made. */
const musicOf = ({ level, sharps, beatsPerBar, tempo, question, answer }: OwnSong): string =>
  JSON.stringify([level, sharps, beatsPerBar, tempo, ...[question, answer].map((notes) => [...notes].sort(inOrder).map(({ key, start, length }) => [key, start, length]))]);

/** What was changed later; at the same moment, rather with a heart. */
function laterHeart(one: OwnSong["heart"], other: OwnSong["heart"]): OwnSong["heart"] {
  if (one === undefined || other === undefined) return one ?? other;
  return one.changed > other.changed || (one.changed === other.changed && one.on) ? one : other;
}

/** Each only once, from the oldest to the newest. If the same was made again, its heart stays. */
function withoutDoubles(songs: readonly OwnSong[]): OwnSong[] {
  const all = new Map<string, OwnSong>();
  for (const song of songs) {
    const music = musicOf(song);
    const same = all.get(music);
    const { heart: _heart, ...later } = same === undefined || song.made > same.made ? song : same;
    const heart = laterHeart(song.heart, same?.heart);
    all.set(music, heart === undefined ? later : { ...later, heart });
  }
  return [...all].sort(([a, one], [b, other]) => one.made - other.made || (a < b ? -1 : 1)).map(([, song]) => song);
}

/**
 * All songs of both which have a heart, and of the others the newest, `MOST_SONGS` together. Which side is which makes no difference. NOTE: Two
 * devices together may have more hearts than one gives. They all stay, and still one song without a heart, or a new one could not be heard again. A song which has
 * lost its heart on one device, and has then made room, comes back from another one where it still has it: rather one too many than one lost.
 */
export function mergeSongs(some: readonly OwnSong[], others: readonly OwnSong[]): OwnSong[] {
  const all = withoutDoubles([...some, ...others]);
  const plain = all.filter((song) => !hasHeart(song));
  const stay = new Set(plain.slice(-Math.max(1, MOST_SONGS - (all.length - plain.length))));
  return all.filter((song) => hasHeart(song) || stay.has(song));
}

/** Gives this song a heart, or takes it away; the same songs, if there are `MOST_HEARTS` already. */
export function withHeart(songs: readonly OwnSong[], song: OwnSong, on: boolean, now: number): readonly OwnSong[] {
  if (on && songs.filter(hasHeart).length >= MOST_HEARTS) return songs;
  const music = musicOf(song);
  return songs.map((one) => (musicOf(one) === music ? { ...one, heart: { on, changed: now } } : one));
}
