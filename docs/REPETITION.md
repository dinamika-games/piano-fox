# After a mistake

What happens when a tone is missed ([DESIGN.md](../DESIGN.md), section 4), above the single tries of [JUDGE.md](JUDGE.md). It only says what to do: ask for these notes, count in, show the keys. It draws and plays nothing, and knows no clock.

| For | Class | File |
|---|---|---|
| Songs, phrase by phrase, and the concert | `Repetition` | `src/judge/repetition.ts` |
| The games of the beat, clapped | `RhythmRepetition` | `src/judge/rhythm.ts` |
| What these two have in common: the stages, the halves, the offers | `Ladder` | `src/judge/ladder.ts` |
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

| Mistakes in this phrase, with [hesitated tries](#hesitating) | Next try | `stage` |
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

### Hesitating

On the **first two tries** of a phrase, the beat waits for a late tone and goes on from it: `step.waits`. How exactly: [JUDGE.md](JUDGE.md#hesitating).

* **If all was right but the beat had to wait, the phrase comes again at once** (`"hesitated"`). It is not won, and it is no mistake. `step.missed` is the first note where the child hesitated, and glows. Looking for the notes without the beat is left out, as the child knew them.
* **It counts as a try**, `state.hesitated`. So the table above goes by mistakes and hesitated tries together: after two of them, of either kind, comes 80%, and the offer after six. So nobody who always hesitates plays the same for ever.
* **From the third try on, the beat does not wait**, also not when the help is gone again. A late tone is then a mistake, as in the design: to win, all must be in time.
* **Not in the concert:** its phrases were all played before, and it is about playing through.
* **While the delay is not known**, a tone which is late by less than half a beat is excused as before, and does not make the beat wait.
* **A pause, or "not sure", after hesitating** counts nothing, not even as a try.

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

## Clapping

`RhythmRepetition` is used as `Repetition`, with claps instead of keys, and for any rhythm, also one which is in no song:

```ts
const rhythms = song.phrases.map((phrase) => ({ passage: passageOf(song, [phrase], "claps"), tempo: phrase.tempo.slow }));
const repetition = new RhythmRepetition(rhythms, { echo: false, state: kept });
// step, newTry, hear, state and skip are as above. "offer": repetition.goOn() after the break. Besides:
if (news.what === "verdict" && !repetition.isForgiven(news.verdict)) stumble(news.verdict);   // not for "right"
if (follower.add(sound) !== undefined) repetition.setTooSoft();                               // ClapLevelFollower
```

* **Whether the phrase went well, only the change tells** ("phrase won", "same again", …), not `ending.won`.
* **Too early or too late:** each verdict has it, with `offset` in seconds. After the try, `step.missed` and `step.how` tell the first mistake which counted, for the voice and for the note which glows. For a clap too many, `missed` is the note after it.
* **There is no step without the beat**, as in songs: a rhythm without a beat is none. The same bars are counted in again at once.

| Mistakes in this phrase | Next try | `stage` |
|---|---|---|
| 0, 1 | As written | as written |
| 2 | The woodpecker knocks it first, and the child counts along | shown first |
| 3 | The same at 80% | slower |
| 4 and more | The same in halves, that with the mistake first | halves |
| 6, 9, 12, … | Before that: `offer` a break | |

Each try without a mistake takes one help away, in the same order, and only the one without any wins the phrase. From the most help, that is five tries.

| Question | Our choice |
|---|---|
| How slow? | Only to 80%, once. Slower, children are not steadier (Kertész and Honbolygó, 2023) |
| Woodpecker, where the game sounds first anyway | `echo: true`. The help is then to count along and to see the rhythm written: `step.countAlong` |
| A short game at the offer | None: without a beat there is nothing to clap. A break, or go on |
| Nobody claps at all | Not counted. The game waits for one clap (`ready`), then counts in again. If there is silence once more, that is a mistake, as we do hear the child; and it waits again |
| "Not sure" | Not counted |
| The level of the claps was lowered during the try | Not counted, whatever was wrong (`"too soft"`); if all was right, it is won. If the level falls only in the next try, as in phrases of fewer than four claps, the first one may have counted |
| Three tries in a row which did not count, as we were not sure | `offer` with `why: "not sure"`: suggest "Hello, hands!" again, or tapping on the screen. So nobody claps the same for ever |
| The delay is not known yet | As in songs, at most three times |
| A pause | `judge.stop()` counts nothing, also in the last rest |

### Forgiving one clap

**If a single clap is missing or too many, the fox does not stumble, nothing counts, and the same bars come again. It is a mistake if the same clap is wrong again, or at the third such try in a row.** The microphone errs by chance; a child who has misread the rhythm does the same again.

* **A try with a flaw never wins.** So no phrase is won which was not heard right once from beginning to end.
* **Clapping in a rest is forgiven once, too**, as a "t" while counting is most likely taken for a clap there. The second time, the bear grunts.
* **Not forgiven:** two flaws in one try; a clap at the wrong moment, as the microphone does not shift claps; and anything in a try in which a key or the screen was struck, as those cannot be misheard.
* **The length of the phrase does not matter for the rule**, as only asking again is given away. In a long phrase, two errors of the microphone are more likely: better take two to four bars.

**How often a right phrase fails and a wrong one passes** was computed with `node tools/claps/forgive.mjs 2000` (some minutes; the same each time): 2000 average children of [TIMING.md](TIMING.md) at 80 beats a minute, whose delay is known from five phrases, and a microphone which errs as often as that in [CLAPS.md](CLAPS.md) did on held-out people. "Counting" means that the child counts aloud, by so much softer than it claps. The errors are independent of each other, and the children do not learn from their mistakes. **All of it is computed; no child was measured.**

* **Nothing forgiven:** each mistake counts.
* **Passes with one:** a phrase with a single flaw is won.
* **Asks once more:** any flaw in the second try counts.
* **Passes with another one:** as ours, but the second try wins if its only flaw is elsewhere.
* **Asks again:** ours.

A right phrase of eight quarters: how often a mistake is counted before it is won, and in brackets the tries until then.



* With a perfect microphone, 6.6% remain. These are claps which came too early or too late.
* So the errors of the microphone cost a right phrase about 3 to 5 points instead of 18 to 21, and every fifth phrase or so is clapped once more. If the voice is only 8 dB softer than the claps, it is still too many.

Other right phrases, while counting 14 dB softer:

| The microphone | nothing forgiven | passes with one | asks once more | passes with another one | asks again |
|---|---|---|---|---|---|
| perfect | 6.6% (1.00) | 6.6% (1.00) | 6.6% (1.00) | 6.6% (1.00) | 6.6% (1.02) |
| nobody talks | 14% (1.00) | 6.8% (1.00) | 7.7% (1.07) | 7.4% (1.07) | 7.5% (1.10) |
| at the goals | 28% (1.00) | 9.4% (1.00) | 14% (1.19) | 11% (1.19) | 12% (1.24) |
| counting, 14 dB softer | 25% (1.00) | 8.3% (1.00) | 12% (1.16) | 9.8% (1.16) | 10% (1.21) |
| counting, 8 dB softer | 51% (1.00) | 18% (1.00) | 34% (1.33) | 26% (1.33) | 30% (1.44) |

A wrong phrase: how often it is won before a mistake is counted, while counting 14 dB softer.

| Rhythm | nothing forgiven | passes with one | asks once more | passes with another one | asks again |
|---|---|---|---|---|---|
| eight quarters | 25% | 8.3% | 12% | 9.8% | 10% |
| three half notes | 22% | 4.9% | 8.6% | 6.3% | 6.6% |
| 1 1 2 1 1 2 | 23% | 7.3% | 11% | 8.8% | 9.2% |
| with rests: 1 1 1 – 1 1 1 – | 23% | 7.3% | 11% | 8.8% | 9.2% |
| ten with eighths | 28% | 9.6% | 14% | 12% | 13% |
| sixteen quarters | 38% | 16% | 24% | 19% | 21% |

* **Passing with one flaw is out of the question**: three of four children who always clap in the rest would win.
* **"Passes with another one"** saves right phrases hardly a mistake, but lets through whoever leaves out some clap each time.
* Who errs only every second time soon claps it right once, and then has won it, as in songs.

### Does it help to know when a clap is expected?

`withExpectation` ([CLAPS.md](CLAPS.md#the-classifier)) asks for less near an expected clap, and for more elsewhere. How much this changes was counted on the part for study: with a voice 14 dB softer, 4 instead of 8 of 872 claps were missed where one is expected, and 19 elsewhere; while somebody only counts, 5.8 instead of 2.3 false claps a minute came where one is expected, and 1.0 elsewhere. The classifier was trained with these people, so the truth may be worse.

| What the child does | nothing forgiven | passes with one | asks once more | passes with another one | asks again |
|---|---|---|---|---|---|
| Claps in the first rest, each time | 1.1% | 77% | 2.2% | 2.6% | 2.2% |
| Claps in both rests, each time | 0.0% | 3.2% | 0.0% | 0.0% | 0.0% |
| Claps in the first rest, every second time | 40% | 87% | 59% | 66% | 62% |
| Leaves out the third clap, each time | 0.2% | 78% | 0.4% | 0.6% | 0.4% |
| Leaves out the second of three, each time | 0.2% | 80% | 0.6% | 0.8% | 0.7% |
| Claps a half note as two quarters, each time | 1.1% | 77% | 2.2% | 2.6% | 2.2% |
| Claps even quarters | 0.0% | 3.3% | 0.0% | 0.1% | 0.0% |
| Swaps long and short | 0.0% | 1.9% | 0.0% | 0.0% | 0.0% |
| Leaves out any one clap, each time another | 0.4% | 79% | 0.5% | 57% | 0.5% |
| Leaves out any one clap, every second time | 39% | 85% | 58% | 77% | 66% |

**We do not use it.** To ask for more elsewhere hides the claps in the rests: about three times as many children who clap there would win. To ask only for less near a clap does little harm, but some, and helps much only if the voice is nearly as loud as the claps. **If the recordings show that children count so loudly, try that half of it.**

### While the woodpecker knocks

From the news `play` until `setQuiet`, the knocks come from the loudspeaker, and the child may count along or clap with them. Nothing of that counts: the answer begins after `setQuiet`. For the task about listening:

* Between them, give nothing to `ClapFinder` and `ClapLevelFollower` either: knocks sound like claps, and could lower the level.
* Call `setQuiet` only when the echo of the room is over, too: `playing.quiet` ([SOUNDS.md](SOUNDS.md)) does not know it.
* The same holds for a voice of the game which counts along or tells "too early". In the try itself, only the child counts, and the tick has to be soft.

### For the next games

*Hurdles*, *Sleeping bear* and *Raft* need nothing more: a rhythm with rests, or of even beats. That the beat falls silent in the fog is only drawn and played. *Woodpecker* has `echo`; "which one was it?" is a rhythm as any other. Not here: *The mill*, with keys and claps in one phrase, and the false rhythm of *Fox detective*, where what sounds is not what is to be clapped: `Echo` can do that, `RhythmRepetition` cannot yet.

## Reading and ear games

The fox waits at each note until it is right. A phrase with a mistake is *helped*, and comes again after the others, until it is played without one.

* After two rounds with a mistake, the keys are shown. Once it is right with them, it comes again without: only that wins.
* Within a round, the keys are shown after three wrong tones in a row at one note.
* After four rounds with a mistake, and then after every two more, the fox suggests a break. `goOn()` leads back.
* If only one phrase is left, it comes again at once.

## What is not here yet

| | Where |
|---|---|
| "Not sure" in songs | Counts nothing, and the same step comes again (`"not sure"`), without a limit. What to do if it goes on so belongs into `onPlayed` |

## How it was checked

`test/repetition.test.ts` plays through the real `Judge` with made-up strikes. It also visits every state which up to 13 mistakes in the first phrase can lead to, in both ways to play, and checks for each: read again it is the same; only a try without help and without a mistake moves on; and who then plays all right wins the phrase in at most six tries.
`test/hesitation.test.ts` lets made-up children hesitate: 20 who need up to 4 s for some notes, and a fifth less at each step, win all phrases; one who never gets quicker gets more help and the offer, but never wins; one who leaves a tone out never gets past it.
`test/rhythm.test.ts` does the same for clapping with states reached by chance, and lets a child clap into the rest each time.
