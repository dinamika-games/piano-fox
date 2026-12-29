// What a backup changes, child by child, and how it is told. Knows no browser.

import { type Coat, isSameCoat, PAINTED } from "../game/coat.ts";
import { starCount } from "../game/stars.ts";
import { isSameContent, isUntouched, mergeChildren, portable } from "../progress/merge.ts";
import type { Session } from "../progress/store.ts";
import { BACKUP_TEXTS, fill } from "../texts.ts";
import { lastPlayed, whoIs } from "../who/words.ts";

const TEXTS = BACKUP_TEXTS.look;

/** What happens to a child if the backup is added. */
export interface Row {
  after: Session;
  here: Session | undefined;
  there: Session | undefined;
  /** Something of it changes on this device. */
  isNew: boolean;
  /** Whole sentences, for an adult. */
  notes: string[];
}

export function rowsOf(mine: readonly Session[], theirs: readonly Session[]): Row[] {
  const here = mine.filter((child) => !isUntouched(child)).map(portable);
  const all = mergeChildren(here, theirs);
  const byId = (children: readonly Session[], id: string) => children.find((one) => one.id === id);
  const coatOf = (child: Session): Coat => child.coat ?? PAINTED;
  return all.map((after): Row => {
    const [own, other] = [byId(here, after.id), byId(theirs, after.id)];
    const isNew = own === undefined || !isSameContent(own, after);
    const isRecoloured = ![own, other].some((one) => one !== undefined && isSameCoat(coatOf(one), coatOf(after)));
    const notes = [
      own === undefined ? (here.length === 0 ? TEXTS.added : TEXTS.onlyThere) : other === undefined ? TEXTS.onlyHere : isNew || !isSameContent(own, other) ? TEXTS.merged : TEXTS.same,
      ...(after.name !== undefined && all.some(({ id, name }) => id !== after.id && name === after.name) ? [fill(TEXTS.sameName, { name: after.name })] : []),
      ...(isRecoloured ? [fill(TEXTS.otherFox, { fox: whoIs({ coat: coatOf(after) }) })] : []),
    ];
    // Its fox changes, so it does not simply stay.
    if (isRecoloured && other === undefined) notes.shift();
    return { after, here: own, there: other, isNew, notes };
  });
}

/** E.g., "Stars: 2 · Games won: 6 · Played: yesterday". */
export function reachedBy({ levels, played }: Session, now: number): string {
  const { reached } = BACKUP_TEXTS;
  const all = Object.values(levels);
  const sum = (countOf: (level: (typeof all)[number]) => number) => all.reduce((total, level) => total + countOf(level), 0);
  const parts = [
    [reached.stars, sum(({ stars }) => starCount(stars))],
    [reached.won, sum(({ done }) => Object.keys(done).length)],
    [reached.phrases, sum(({ begun }) => Object.values(begun).reduce((total, { isWon, state }) => total + (isWon === true ? 0 : (state.progress?.won ?? 0)), 0))],
  ] as const;
  const won = parts.filter(([, count]) => count > 0).map(([text, count]) => fill(text, { count }));
  return [...(won.length === 0 ? [reached.nothing] : won), ...(played === undefined ? [] : [fill(reached.played, { when: lastPlayed(played, now) })])].join(" · ");
}
