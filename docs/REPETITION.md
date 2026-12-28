# After a mistake

What happens when a tone is missed ([DESIGN.md](../DESIGN.md), section 4), above the single tries of [JUDGE.md](JUDGE.md). It only says what to do: ask for these notes, count in, show the keys. It draws and plays nothing, and knows no clock.

| For | Class | File |
|---|---|---|
| Songs, phrase by phrase, and the concert | `Repetition` | `src/judge/repetition.ts` |
| Reading and ear games | `Rounds` | `src/judge/rounds.ts` |
| "That was E. We need D, one step down" | `distanceOf(verdict, song.written)` | `src/judge/distance.ts` |

Stopping, finding the exact place, slowing down and repeating until it is right follows Duke, Simmons and Cash (2009), see [REFERENCES.md](REFERENCES.md). They watched advanced adults; the numbers and the order of the help are ours, and no child has tried them yet.

## How it is used

```ts
const repetition = new Repetition(song, { concert: false, state: kept });

function next(seconds: number) {
  const { step } = repetition;       // draw it: do, passage, missed, showKeys, tempo, …
  const one = repetition.newTry(keeper.rule());
  if (one !== undefined) judge.begin(one, seconds);
  // "offer": ask, then repetition.choose("game" | "break" | "again") and next(…). "done": the end
}
const judge = new Judge((news) => {
  const change = repetition.hear(news);         // what became of it, for the fox and the voice
  if (news.what === "end") keeper.learn(news.ending);
  if (change !== undefined) keep(repetition.state);
  if (news.what === "end") next(clock.now());
});
```

* **After a mistake, begin the next try now**, not at `ending.until`: the child has played on for a moment, and that is no answer to the new question.
* **`state`** is plain data. Whoever reads it again is at the same step. What is damaged, or does not fit to the song, is left out.
* **A pause** is `judge.stop()`, or simply closing the page: nothing counts, and the same step comes again.
* **`isExcused(verdict)`**: the fox should not stumble at this one, see "The first tries".

## Songs

After a mistake: `notes` (the missed one and the one before it, without the beat), then `play` (count in, the same phrase).

| Mistakes in this phrase | Next try | `stage` |
|---|---|---|
| 0, 1 | Whole phrase, full tempo | as written |
| 2 | 80% | slower |
| 3 | 65% | slowest |
| 4 | 65%, the half with the missed note, then the other half | halves |
| 5 and more | The same, with the keys shown, and the fox plays each half first | fox first |
| 6, 9, 12, … | Before that: `offer` a short game, a break, or to go on | |

Each try without a mistake takes one help away: the fox no longer plays first and the phrase is whole again (*keys shown*), then without the keys (*slowest*), then 80%, then the full tempo. After *halves* comes *slowest*. **The phrase is won only by the last one**, `step.wins`. From the most help, that is six tries.

The full tempo is the slow one of the phrase, for the first star; in the concert, that of the song.

### What the design leaves open

| Question | Our choice |
|---|---|
| The first note is missed | It is asked for alone |
| The child errs while looking for the notes without the beat | Not counted. The game waits. After three wrong tones in a row at one note, the keys are shown (`"show keys"`), until this is over |
| Which half comes first? | That with the missed note: this is the exact place |
| Where is a phrase halved? | At the bar line closest to the middle. If none is near the middle, as in a phrase of one bar, before the note closest to it |
| A phrase of one note | Cannot be halved. After *slowest* comes *fox first*, for the whole phrase |
| A mistake in one half | More help for this half. The other one is not asked for again if it was right |
| **A mistake while the help is taken away** | The mistakes go on counting, so there is more help than the last time, never less. So nobody goes to and fro between two steps for ever, and the offer comes at last |
| After the game or the break | The same phrase, with the same help, beginning with the missed note. The next offer comes after three more mistakes |
| The short game | The notes of this phrase, waiting, without the beat. Mistakes there count nothing |
| A phrase was won, then fails | It stays won. In the concert it is repeated as any other. Who plays a sublevel again gets a new `Repetition`, and nothing is taken away |
| The same phrase comes twice in a song | Each is won on its own, as each has its place in the song |
| The child walks away | One mistake, as the first note is missing. Then the game waits for the notes, however long |
| Going on without having won | Only `skip()`, for an adult. It is noted in `state.finished` |

### The concert

One try goes from the current phrase to the end of the song. **Each finished phrase is a checkpoint at once**, also during the try, so keep `state` at each change.
After a mistake, the current phrase gets the same help as always. While there is any, it is played alone; without help, the concert goes on from it to the end.
Where the tempo of the song changes, the game counts in again, since a `Beat` has only one tempo.

### The first tries

Until the delay of the device is learned, right phrases are often told "too early" or "too late" ([TIMING.md](TIMING.md)). `TimeRule.learning` names the ways to play with fewer than six known strikes. As long as the way of the child is among them:

* the music goes on after "too early" and "too late", so the timekeeper hears a whole phrase;
* if nothing else was wrong, nothing counts, and the same phrase comes again (`"getting to know"`);
* **at most three times**. After that, it is the child.

A wrong or missing tone counts from the beginning. With notes closer than about half a second, a large delay may look like a missing note, which is not excused. The first songs have none.

## Reading and ear games

The fox waits at each note until it is right. A phrase with a mistake is *helped*, and comes again after the others, until it is played without one.

* After two rounds with a mistake, the keys are shown. Once it is right with them, it comes again without: only that wins.
* Within a round, the keys are shown after three wrong tones in a row at one note.
* After four rounds with a mistake, and then after every two more, the fox suggests a break. `goOn()` leads back.
* If only one phrase is left, it comes again at once.

## What is not here yet

| | Where |
|---|---|
| Clapping: forgiving one clap, the woodpecker | A rule of its own beside these; `halvesOf` and `TimeRule.learning` serve it, too |
| Hesitating on the first tries | `newTry`, which decides where the music stops; `state.mistakes` tells which try it is |
| Counting the eighths below 80 beats a minute | `step.tempo` |
| "Not sure" | Counts nothing, and the same step comes again (`"not sure"`), without a limit. What to do if it goes on so belongs into `onPlayed` |

## How it was checked

`test/repetition.test.ts` plays through the real `Judge` with made-up strikes. It also visits every state which up to 13 mistakes in the first phrase can lead to, in both ways to play, and checks for each: read again it is the same; only a try without help and without a mistake moves on; and who then plays all right wins the phrase in at most six tries.
