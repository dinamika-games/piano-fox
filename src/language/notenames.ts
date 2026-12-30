// How the keys are called. NOTE: Provisional. It becomes a setting of its own (DESIGN.md, section 10); until then, it goes with the language.

/** As in English. */
export const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"] as const;

/** With the number of the octave: 60 is C4, the middle C. */
export const fullNameOf = (key: number, names: readonly string[]): string => `${names[key % 12]}${Math.floor(key / 12) - 1}`;
