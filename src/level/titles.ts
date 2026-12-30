// The title of a song in the language of the page, if its file has one. The lines `T:` of a file do not say in which language they are, and ABC knows no
// sign for it; so it stands here. The first title is the original one, and stands for all languages which are not named. A test looks whether
// each title is really in its file. Knows no browser.

import type { Song } from "../music/song.ts";
import { nameOfLevel } from "../progress/store.ts";

/** By `nameOfLevel` and the code of the language: only what differs from the first title. */
export const TITLES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "1-04": { en: "Cuckoo, Cuckoo, Calls from the Wood" },
  "1-06": { en: "Lightly Row" },
  "1-09": { de: 'Largo aus der Sinfonie "Aus der Neuen Welt"' },
  "1-10": { de: "An die Freude" },
  "2-01": { en: "Buzz, Buzz, Buzz" },
  "2-02": { en: "All My Little Ducklings" },
  "2-03": { de: "Morgen kommt der Weihnachtsmann", fr: "Ah! vous dirai-je, maman" },
  "2-07": { de: "Lang, lang ist's her" },
  "2-09": { de: "Bruder Jakob", it: "Fra Martino" },
  "2-10": { de: "Sinfonie mit dem Paukenschlag" },
  "3-03": { de: "Auf der Brücke von Avignon" },
  "3-06": { de: "Wiegenlied", fr: "Berceuse" },
  "3-08": { en: "O Christmas Tree", fr: "Mon beau sapin" },
  "3-09": { de: "Zum Geburtstag viel Glück", fr: "Joyeux anniversaire" },
  "3-10": { en: "Fox, You've Stolen the Goose" },
  "4-04": { de: "Stille Nacht, heilige Nacht", fr: "Douce nuit, sainte nuit" },
  "4-06": { de: "Nehmt Abschied, Brüder" },
  "4-09": { de: "Schwanensee", fr: "Le Lac des cygnes" },
  "4-10": { fr: "Galop infernal" },
  "5-01": { de: "Der Frühling", fr: "Le printemps", it: "La primavera" },
  "5-02": { de: "Kanon in D-Dur" },
  "5-03": { fr: "Une petite musique de nuit" },
  "5-04": { de: "Morgenstimmung", fr: "Au matin" },
  "5-05": { fr: "Lettre à Élise" },
  "5-06": { de: "In der Halle des Bergkönigs", fr: "Dans l'antre du roi de la montagne" },
  "5-07": { de: "Musette D-Dur" },
  "5-08": { de: "Wilhelm Tell", fr: "Guillaume Tell", it: "Guglielmo Tell" },
  "5-09": { de: "Menuett in G-Dur", fr: "Menuet en sol majeur" },
};

/** `code`: of the language, as "de". */
export function titleOf({ written: { world, level, titles } }: Pick<Song, "written">, code: string): string {
  const wanted = TITLES[nameOfLevel(world, level)]?.[code];
  return titles.find((title) => title === wanted) ?? titles[0] ?? "";
}
