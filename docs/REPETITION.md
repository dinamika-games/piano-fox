# After a mistake

What happens when a tone is missed ([DESIGN.md](../DESIGN.md), section 4), above the single tries of [JUDGE.md](JUDGE.md). It only says what to do: ask for these notes, count in, show the keys. It draws and plays nothing, and knows no clock.

| For | Class | File |
|---|---|---|
| Songs, phrase by phrase, and the concert | `Repetition` | `src/judge/repetition.ts` |
| The games of the beat, clapped | `RhythmRepetition` | `src/judge/rhythm.ts` |
| What these two have in common: the stages, the halves, the offers | `Ladder` | `src/judge/ladder.ts` |
| Reading and ear games | `Rounds` | `src/judge/rounds.ts`; for *Hide and seek* [`drawncalls.ts`](#calls-drawn-by-lot), for [*Fox detective*](GAMES.md#fox-detective) `cases.ts`, and for its clapped case `clappedcases.ts`, for the one with three witnesses `lineups.ts` |
| Why we are not sure, for the advice | `doubt.ts`: `whyOf`, `Trouble`; the words in `TROUBLE_TEXTS` | `src/judge/doubt.ts`, `src/texts.ts` |
| How far the heard tone was from the right one | `distanceOf(verdict, song.written)` | `src/judge/distance.ts` |

Stopping, finding the exact place, slowing down and repeating until it is right follows Duke, Simmons and Cash (2009), see [REFERENCES.md](REFERENCES.md). They watched advanced adults; the numbers and the order of the help are ours, and no child has tried them yet.

## How it is used

```ts
const repetition = new Repetition(song, { concert: false, state: kept });

function next(seconds: number) {
  const { step } = repetition;       // draw it: do, passage, missed, unclear, showKeys, tempo, trouble, …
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
* **A pause** is `judge.stop()`, or simply closing the page: nothing counts, and the same step comes again. Keys which were shown stay shown; `rulesOf` takes an offer which was not answered for a break.
* **`isExcused(verdict)`**: the fox should not stumble at this one: we are not sure, or heard nothing, or do not know the delay yet. Ask it at the news of the verdict.

## Songs

After a mistake: `notes` (the missed one and the one before it, without the beat), then `play` (count in, the same phrase).

| Mistakes in this phrase one after the other, with [hesitated tries](#hesitating) | Next try | `stage` |
|---|---|---|
| 0, 1 | Whole phrase, full tempo | as written |
| 2 | 80% | slower |
| 3 | 65% | slowest |
| 4 | 65%, the half with the missed note, then the other half | halves |
| 5 and more | The same, with the keys shown, and the fox plays each half first | fox first |
| 6, 9, 12, … | Before that: `offer` a short game, a break, or to go on | |

Each try without a mistake takes one help away: the fox no longer plays first and the phrase is whole again (*keys shown*), then without the keys (*slowest*), then 80%, then the full tempo. After *halves* comes *slowest*. **The phrase is won only by the last one**, `step.wins`. From the most help, that is six tries. A mistake on this way takes back [only one step](#a-mistake-while-the-help-is-taken-away).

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
| **A mistake while the help is taken away** | One step more help, not all of it: [below](#a-mistake-while-the-help-is-taken-away). All mistakes in the phrase go on counting for the offer |
| After the game or the break | The same phrase, with the same help, beginning with the missed note. The next offer comes after three more mistakes |
| The short game | The notes of this phrase, waiting, without the beat. Mistakes there count nothing |
| A phrase was won, then fails | It stays won. In the concert it is repeated as any other. Who plays a sublevel again gets a new `Repetition`, and nothing is taken away |
| The same phrase comes twice in a song | Each is won on its own, as each has its place in the song |
| The child walks away | No mistake the first time, as nothing was heard (`"not heard"`). The game waits for the notes, however long |
| Going on without having won | Only `skip()`, for an adult. It is noted in `state.finished` |

### A mistake while the help is taken away

**It takes back one step** (decided by the user on 2026-12-30). Until then, the help went by the number of all mistakes in the phrase: after five of them, each later mistake led back to the most help, and to five or six clean tries in a row.

| The try which went wrong | The next one |
|---|---|
| as written, the first time in this phrase | as written |
| as written, later | slower |
| slower | slowest |
| slowest | halves, both of them; without halves: fox first |
| halves | fox first, for this half |
| keys shown | fox first, in halves |
| fox first | fox first |

* **On the way up, this is the table above:** as long as no try went well, the step is the number of the mistakes. Several mistakes in a row lead up to the most help from anywhere.
* **From *slowest* comes *halves*, also for who came down from *keys shown*:** up is always the same way, so nothing has to be remembered but the step.
* **Hesitating** counts only in the first two tries, and there it is the same as a mistake.
* **The offer** still goes by all tries of the phrase which went wrong: after 6, 9, 12, …
* **What an older version has kept** needs no change: the child is at the step which was kept, and goes on from there.
* **In clapping** it is the same, with the steps [there](#clapping-1).
* **In reading and ear games** nothing had to change: there, a mistake never threw back by more than one step.

**How long a phrase takes**, computed with `node tools/decision/help.mjs 1000`: 1000 made-up children for each row, the first phrase of level 1-06, the real rules, and the child always says "once more". The middle one, and in brackets what 19 of 20 do not exceed; "before" is the old rule. How often they err is our choice, and no measurement.

| The child errs | Tries before | Tries now | Minutes before | Minutes now | Offers before | Offers now |
|---|---|---|---|---|---|---|
| in 10 of 100 tries, with or without help | 1 (2) | 1 (2) | 0.3 (0.5) | 0.3 (0.5) | 0 (0) | 0 (0) |
| in 25 | 1 (4) | 1 (4) | 0.3 (1.0) | 0.3 (1.0) | 0 (0) | 0 (0) |
| in 50 | 1 (89) | 1 (36) | 0.3 (37) | 0.3 (13) | 0 (11) | 0 (4) |
| in 75 | 27 (over 1000) | 13 (over 1000) | 11 (over 400) | 3.9 (over 400) | 3 (191) | 1 (190) |
| in 75, and with each step of help a third less often | 4 (140) | 6 (58) | 1.2 (57) | 1.6 (18) | 0 (10) | 0 (8) |
| in 90, but slower only in 10 | 31 (192) | 14 (72) | 11 (75) | 3.6 (20) | 1 (12) | 1 (10) |
| in 90, but with the keys shown only in 10, and learns only there | 16 (27) | 17 (32) | 5.7 (10) | 5.6 (11) | 1 (2) | 1 (3) |
| in 95, but slower only in 10, and learns only with the keys shown | 19 (31) | 26 (118) | 6.2 (11) | 7.4 (33) | 1 (1) | 3 (18) |

* **Nobody is stuck for ever** who plays the phrase right now and then, at each step. But whoever errs in three of four tries, however much help there is, may still need very long: 13 of 100 such children had not won after 1000 tries, before 27. (The 4 and the 6 in the fifth row are chance: with both rules, about half have won after four tries.)
* **The bad side is the last row.** Who can play the phrase slowly, but not at full tempo, now goes to and fro between *as written* and *slower*, and sees neither the keys nor the fox playing first. That costs time only if just this help would have taught the child what it lacks; else, as in the row "slower only in 10", going to and fro is quicker, as each try at full tempo costs one clean try and not five. The offer of a break still comes. **With children, watch** whether somebody goes to and fro like this.
* **The whole way through a level**, as the robot plays it, before and now: [LEVEL.md](LEVEL.md#without-a-browser-in-npm-test).

### Hesitating

On the **first two tries** of a phrase, the beat waits for a late tone and goes on from it: `step.waits`. How exactly: [JUDGE.md](JUDGE.md#hesitating).

* **If all was right but the beat had to wait, the phrase comes again at once** (`"hesitated"`). It is not won, and it is no mistake. `step.missed` is the first note where the child hesitated, and glows. Looking for the notes without the beat is left out, as the child knew them.
* **It counts as a try**, `state.hesitated`. So the table above goes by mistakes and hesitated tries together: after two of them, of either kind, comes 80%, and the offer after six. So nobody who always hesitates plays the same for ever.
* **From the third try on, the beat does not wait**, also not when the help is gone again. A late tone is then a mistake, as in the design: to win, all must be in time.
* **Not in the concert:** its phrases were all played before, and it is about playing through.
* **While the delay is not known**, a tone which is late by less than half a beat is excused as before, and does not make the beat wait.
* **A pause after hesitating** counts nothing, not even as a try; neither does "not sure" which stopped the music.

### The concert

One try goes from the current phrase to the end of the song. **Each finished phrase is a checkpoint at once**, also during the try, so keep `state` at each change.
After a mistake, the current phrase gets the same help as always. While there is any, it is played alone; without help, the concert goes on from it to the end.
Where the tempo of the song changes, the game counts in again, since a `Beat` has only one tempo.

### The first tries

Until the delay of the device is learned, right phrases are often told "too early" or "too late" ([TIMING.md](TIMING.md)). `TimeRule.learning` names the ways to play with fewer than six known strikes. As long as the way of the child is among them:

* the music goes on after "too early" and "too late", so the timekeeper hears a whole phrase;
* if nothing else was wrong, nothing counts, and the same phrase comes again (`"getting to know"`);
* **at most three times**. After that, it is the child.

A wrong tone counts from the beginning, a missing one as in [When we are not sure](#when-we-are-not-sure). With notes closer than about half a second, a large delay may look like a missing note, which is not excused. The first songs have none.

## When we are not sure

The child must never pay for what the microphone did not hear, a missed tone must never pass as played, and nobody may play the same for ever.

**What the microphone makes of a tone** was counted with `node tools/decision/doubts.mjs`, on the recorded tones of [DECISION.md](DECISION.md): for each strike, the right key was expected, and then another one.

**Single tones, tuning:**

| | Strikes | right | wrong | unclear | octave | other key | talking | not in time | nothing |
|---|---|---|---|---|---|---|---|---|---|
| right: nobody talks | 2240 | 98.6% | – | 0.5% | – | – | – | – | 0.9% |
| right: nobody talks, not the softest | 1903 | 99.6% | – | 0.3% | – | – | – | – | 0.1% |
| another key: nobody talks | 2240 | 0.1% | 68.7% | 0.5% | 9.7% | 20.1% | – | – | 0.9% |
| another key: nobody talks, not the softest | 1903 | 0.1% | 71.2% | 0.3% | 10.0% | 18.3% | – | – | 0.1% |
| right: nobody talks, softest | 337 | 92.6% | – | 1.8% | – | – | – | – | 5.6% |
| another key: nobody talks, softest | 337 | 0.3% | 54.6% | 1.8% | 7.7% | 30.0% | – | – | 5.6% |
| right: somebody talks | 320 | 97.8% | 0.3% | 0.3% | – | 0.3% | 0.9% | 0.3% | – |
| another key: somebody talks | 320 | 1.6% | 68.1% | 0.3% | 1.9% | 18.4% | 9.4% | 0.3% | – |

**Single tones, held out:**

| | Strikes | right | wrong | unclear | octave | other key | talking | not in time | nothing |
|---|---|---|---|---|---|---|---|---|---|
| right: nobody talks | 2240 | 91.6% | – | 1.2% | 0.2% | – | – | – | 7.0% |
| right: nobody talks, not the softest | 1907 | 97.2% | – | 1.2% | 0.2% | – | – | – | 1.4% |
| another key: nobody talks | 2240 | 0.5% | 59.5% | 1.2% | 8.8% | 22.9% | – | – | 7.0% |
| another key: nobody talks, not the softest | 1907 | 0.5% | 65.8% | 1.2% | 9.5% | 21.7% | – | – | 1.4% |
| right: nobody talks, softest | 333 | 59.2% | – | 1.2% | 0.3% | – | – | – | 39.3% |
| another key: nobody talks, softest | 333 | 0.3% | 23.7% | 1.2% | 5.1% | 30.3% | – | – | 39.3% |
| right: somebody talks | 320 | 89.7% | 2.5% | 0.9% | – | 1.6% | 4.1% | 0.9% | 0.3% |
| another key: somebody talks | 320 | 5.3% | 51.9% | 0.9% | 3.1% | 16.3% | 21.3% | 0.9% | 0.3% |

**Two hands, tuning:**

| | Strikes | right | wrong | unclear | some keys | octave | other key | nothing |
|---|---|---|---|---|---|---|---|---|
| all right | 720 | 64.3% | – | 0.3% | 34.4% | – | 0.7% | 0.3% |
| a key missing | 671 | – | – | 0.3% | 97.9% | – | 1.5% | 0.3% |
| one key another one | 704 | – | 36.4% | 0.3% | 31.0% | 0.4% | 31.7% | 0.3% |

**Two hands, held out:**

| | Strikes | right | wrong | unclear | some keys | octave | other key | nothing |
|---|---|---|---|---|---|---|---|---|
| all right | 720 | 52.4% | – | 0.4% | 43.3% | 0.1% | 0.6% | 3.2% |
| a key missing | 680 | 0.4% | – | 0.4% | 94.3% | – | 1.6% | 3.2% |
| one key another one | 704 | 0.4% | 31.7% | 0.4% | 32.0% | 1.7% | 30.5% | 3.3% |

* **When a right tone fails, mostly nothing at all is heard**: in 7.0 of 8.4 cases of 100 on the held-out pianos, most of them the softest tones. The rules called this "missing", and it counted as a mistake: computed, in almost every second right phrase of eight. So this was the greater injustice, not "not sure".
* **Another key heard, but not clearly, tells against the child.** While nobody talks, that never happened for a right tone, but for every fourth or fifth wrong one.
* **Something unclear, without any key, tells nothing**: it is as frequent for right tones as for wrong ones. So we may go on over it, but not take it for played.
* **When somebody talks**, there are often three sounds or more at one note.

### What the game does in a song

| What was heard at a note | What happens |
|---|---|
| **Something unclear, in time**; or only some of several keys | **The music goes on.** At the end, the phrase comes again, and `step.unclear` has the notes which we want to hear once more. **Only these have to be clear then**, the others only must not be wrong |
| Another key, but not clearly; an octave; talking; something unclear, but not in time | The music stops, nothing counts, and the same step comes again, all of it |
| **Lost sound**, as the device was too slow | As for something unclear, in time |
| **Nothing** | The music stops, and the note is asked for without the beat, as after a mistake: that helps whether it was left out or too soft. **It is no mistake the first time** (`"not heard"`). It is one if it is the same note as the last time, or after three such tries in a row |
| The key of a note which was unclear, only when the next one was due | Perhaps the first sound was a noise and the child came late: nothing counts |

* **A phrase is won when each of its tones was clearly right in the beat**, in tries one after the other in which the music never had to stop. A tone which was not clear is never taken for played.
* **After three tries in a row which counted nothing**, comes `offer` with `why: "not sure"`. The place is kept, and so is what was clear.
* **`trouble`** tells what may help, in each step: `"unclear"` and `"not heard"` (closer, or a little louder), `"some keys"` (together, and all of them louder), `"octave"`, `"other key"`, `"talking"`, `"missed one"`, `"lost sound"`. The words are in `TROUBLE_TEXTS`. At the offer, there are also "Hello, piano!", the keys of the computer or the screen, which earn no stars, and a break (`TROUBLE_OFFER_TEXTS`).
* **Also when an unheard note counts as a mistake**, `trouble` is `"not heard"`, and the game should say only that. We know no more.
* **Keys and the screen cannot be too soft**, so there a missing note counts at once.
* **In the concert**, only the phrases from the first to the last one with an unclear tone come again. If a mistake comes after such a phrase, it does not count yet, as we go back before it.
* **For the pictures:** no crack, no stumbling and no counter at such a note. The ear of the fox may show that it is the fox who did not hear.

### Without a beat

In reading and ear games, while looking for the missed note, and in the short game, the question stays open, and the child plays the tone again whenever it likes. After three times in a row "not sure" at one note, the change is `"hard to hear"`, and `step.trouble` tells what may help, until the tone is right. The try goes on meanwhile; for a break, `judge.stop()`, and the same phrase comes again. The phrase can still be won. If nothing at all is heard, the rules cannot tell a soft tone from a child who thinks: the game may ask after some time.

### A tone which we missed

**If we miss a tone without a beat and the child plays on, each right tone after it looks like a wrong one**: the game still asks for E and hears D and C. This was seen with a recorded piano: after one E which the network did not hear, up to six right tones were called wrong, one after the other. For the child, that is the worst which can happen.

`Whereabouts` (`src/judge/whereabouts.ts`) follows where the child may be if all it played was right:

* **Something unclear, or lost sound,** may have been the next note. So the child may be at the asked note, or one further on for each such sound.
* **A clear key which is the note at one of these places** is "not sure" (`doubt.why` is `"missed one"`), and never "wrong". From then on, the child may be right after that note, or back at the asked one.
* **The asked note may also have been missed without any sign of it**, but this excuses only once at each note, and not the same key again: that is rather the same mistake.
* **It only excuses.** The asked note stays the asked one until it is clearly heard, so a missed tone still never moves on.
* **The key which was right just before**, struck again within 0.8 s, is ignored. The fox answers only after about 0.35 s, so the child may think that it was not heard.
* **The same key later on is ignored as well, but only once after each right tone**, as it may still ring: when Chrome loses a little sound, the network hears a ringing tone as struck again ([DECISION.md](DECISION.md#lost-sound)). A key which was excused is ignored for 1 s in the same way. The rule for the last right key holds in songs with a beat, too, unless the key is the next note. Whoever really repeats the last key by mistake gets no answer the first time (in a song: "missing" instead of "wrong"), and is told at the second.
* **After the try was given up because the hearing was too late**, the child may be anywhere in the phrase, as it may have played on. So may it at the very first phrase, as it may have begun while the game was loading.
* **Keys and the screen are never missed**, so there each other key is a mistake at once.
* **With a beat**, the time tells which note was meant. Only while the beat waits for a late tone, the next key had the same effect. Then the open note is now "missing", which is no mistake the first time.

**How often it helps, and what it costs**, computed with `node tools/decision/missed.mjs 3000`: made-up children, the phrases of *Stepping stones*, the real rules, and a microphone which hears as often as on the held-out pianos. Who "looks" plays the note at which the fox stands; who "plays on" looks only at the end of the phrase. **No child was measured; how many play on without looking, we do not know.** Compared were:

* **Always a mistake:** as it was, but for the last right key, which is ignored in all four.
* **The next note, once:** only the key right after the asked one is excused, once at each note.
* **Any later note:** each key which still comes in the phrase is excused.
* **Ours**, as described.

A child who plays all right: phrases in which a right tone is called wrong.

| | always a mistake | the next note, once | any later note | ours |
|---|---|---|---|---|
| all tones; looks | 0% | 0% | 0% | 0% |
| all tones; plays on | 43% | 37% | 0% | 4.1% |
| not the softest; looks | 0% | 0% | 0% | 0% |
| not the softest; plays on | 16% | 13% | 0% | 0.3% |
| a soft child; looks | 0% | 0% | 0% | 0% |
| a soft child; plays on | 93% | 87% | 0% | 51% |
| all tones; plays on, with one wrong tone which it corrects | 44% | 37% | 0% | 6.3% |
| not the softest; the same | 16% | 13% | 0% | 1.4% |

A child who looks and plays one tone wrong, without the softest tones: how often it is told, if we heard the wrong key clearly.

| | always a mistake | the next note, once | any later note | ours |
|---|---|---|---|---|
| Once: the neighbouring key | 80% | 59% | 22% | 59% |
| Once: leaves the note out and plays the next one | 88% | 0% | 0% | 0% |
| Once: some other key of the five | 82% | 62% | 22% | 62% |
| Up to three times: the neighbouring key | 100% | 97% | 37% | 90% |
| Up to three times: leaves the note out | 100% | 91% | 0% | 70% |
| Up to three times: some other key of the five | 100% | 95% | 40% | 85% |

"Up to three times" are only those of whom we heard the wrong key clearly at least twice. How often the phrase is won although one tone was wrong, once:

| | always a mistake | the next note, once | any later note | ours |
|---|---|---|---|---|
| The neighbouring key | 48% | 61% | 85% | 61% |
| Leaves the note out and plays the next one | 48% | 100% | 100% | 100% |
| Some other key of the five | 47% | 60% | 85% | 60% |

* **To excuse only the next note does not help**, as the child plays on, and the second and third tone are called wrong.
* **To excuse any later note** hides two of three mistakes, and the same one for ever.
* **Ours is unjust to hardly anybody but those who play very softly**, and there the sound has to be made louder ([TUNING.md](TUNING.md)).
* **The price:** about four in ten single mistakes are told only when they come again, and **who leaves out a note once is not told at all, and wins the phrase**. The left out note still has to be played, as the fox waits at it. Already before, a phrase with one wrong tone was won in more than one of three cases, as the wrong key was not heard clearly.
* **This is the side we chose**: rather a mistake which is told late than a right tone which is called wrong. If the children leave out notes often and never notice, think again.

### When the device is too slow

* **Lost sound is told as such**: `Evidence.onLost`, then `Judge.addLost`, with the two moments between which a strike may have got lost. This is more than the gap itself, as the network needs what follows a strike, and must listen for a moment after the gap. For claps, it comes from the count of the lost seconds in the reports of the worker.
* **A note in it is "not sure"** (`"lost sound"`), never "missing" or wrong. In a song the music goes on, and the phrase comes again. Without a beat, `Whereabouts` takes one possible note for each quarter of a second.
* **If the hearing is more than 1 s behind**, `Frame` gives up the try (status `"late"`), and nothing of it counts. The answers would still be right, but the child would strike again, or play on, before it sees them. The page tells the child that it did nothing wrong, and an adult to close other programs, and offers the keys of the computer. Once it is less than 0.6 s behind, the same phrase begins again by itself.
* **At the start as well**, the game waits until the hearing has caught up, since the browser cannot listen while it loads the network.

### Clapping

As before: a clap which was not clear, or one missing or too many, asks for the bars again, and after three such tries comes the offer; now with `trouble`. What was clear in one try is not kept for the next: whoever leaves out another clap each time would win ([below](#forgiving-one-clap)).

### Why this way

Several ways were compared with `node tools/decision/again.mjs 1000`: made-up children who play a phrase of eight tones in time, and a microphone which hears each tone as in the table above (held out), each on its own.

* **The phrase again:** as it was. Any doubt stops the music, and a tone which was not heard is a mistake.
* **Only this tone:** the music goes on, and what was not clear is asked for alone afterwards. We assume that the child finds it then.
* **Only this tone, if nothing tells against it:** the same, but the phrase comes again if another key or an octave was heard.
* **Each tone once:** the music always goes on, and each tone has to be clear in one of the tries.
* **Ours**, through the real rules.

**A right phrase of eight tones: a mistake is counted before it is won, and in brackets the tries until either:**

| The tones | the phrase again | only this tone | only this tone, if nothing tells against it | each tone once | ours |
|---|---|---|---|---|---|
| nobody talks | 46% (1.08) | 44% (1.00) | 44% (1.01) | 47% (1.06) | 11% (1.77) |
| nobody talks, not the softest | 12% (1.13) | 11% (1.00) | 12% (1.01) | 13% (1.10) | 0.7% (1.26) |
| nobody talks, only the softest | 99% (1.03) | 98% (1.00) | 98% (1.00) | 99% (1.00) | 97% (2.10) |
| somebody talks | 30% (1.73) | 22% (1.00) | 24% (1.09) | 31% (1.41) | 28% (1.75) |

**A wrong phrase: it is won before a mistake is counted:**

| What the child does | the phrase again | only this tone | only this tone, if nothing tells against it | each tone once | ours |
|---|---|---|---|---|---|
| Plays the third tone wrong, each time | 0.2% | 29% | 2.2% | 0.3% | 0.2% |
| Plays it wrong only the first time | 30% | 29% | 27% | 26% | 34% |
| Plays it wrong every second time | 49% | 58% | 51% | 49% | 54% |
| Plays some tone wrong, each time another | 0.8% | 29% | 2.1% | 7.2% | 0.8% |
| Leaves the third tone out, each time | 0 | 0 | 0 | 0 | 0 |
| Leaves some tone out, each time another | 0 | 0 | 0 | 0 | 0 |

**The same, while something unclear sounds 27 times a minute:**

| What the child does | the phrase again | only this tone | only this tone, if nothing tells against it | each tone once | ours |
|---|---|---|---|---|---|
| Plays the third tone wrong, each time | 0.2% | 31% | 3.4% | 0.3% | 0.2% |
| Plays it wrong only the first time | 32% | 31% | 29% | 29% | 34% |
| Plays it wrong every second time | 50% | 60% | 53% | 50% | 54% |
| Plays some tone wrong, each time another | 0.8% | 31% | 3.5% | 8.0% | 0.8% |
| Leaves the third tone out, each time | 0 | 28% | 28% | 0 | 0 |
| Leaves some tone out, each time another | 0 | 25% | 25% | 5.2% | 4.2% |

**Eight times two keys: it is won before a mistake is counted, and in brackets the tries until either, 40 at most:**

| What the child does | the phrase again | only this tone | only this tone, if nothing tells against it | each tone once | ours |
|---|---|---|---|---|---|
| All right | 5.5% (12.2) | 74% (1.0) | 74% (1.0) | 40% (2.7) | 79% (6.0) |
| Leaves the left hand out at the third note, each time | 0 (14.7) | 75% (1.0) | 74% (1.0) | 1.0% (4.4) | 3.5% (16.2) |
| Leaves one hand out at the third note, now this one, now that one | 0 (14.7) | 77% (1.0) | 76% (1.1) | 0 (4.2) | 3.5% (15.5) |
| Leaves one hand out somewhere, each time at another note | 0 (15.6) | 75% (1.0) | 74% (1.0) | 34% (2.9) | 75% (7.3) |
| Leaves one hand out at every second note | 0 (16.0) | 76% (1.0) | 73% (1.1) | 0 (4.1) | 0 (16.2) |
| Plays only the right hand | 0 (23.2) | 72% (1.0) | 69% (1.1) | 0 (3.8) | 0 (15.6) |
| Plays one hand in one try, the other one in the next | 0 (23.2) | 72% (1.0) | 69% (1.1) | 0 (3.8) | 0 (15.6) |
| Plays either hand at each note, never both | 0 (23.5) | 77% (1.0) | 73% (1.1) | 0 (4.4) | 0 (16.3) |

* **"Only this tone" is out of the question:** more than one in four phrases with a wrong tone would pass. If nothing tells against it, it is about one in 45, but while something else sounds, more than one in four phrases with a tone left out. And it saves hardly a try, as such doubts are rare.
* **"Each tone once" for all doubts** lets through whoever plays another tone wrong each time. As we stop where another key was heard, ours does so no more often than before.
* **Leaving out a tone, another one each time, while somebody talks without a break** wins more often than before, since the noise is taken for the tone and it was right in the other tries. The other differences are small: fewer unfair mistakes also mean fewer for those who erred once.
* **Who errs only once, or every second time,** soon plays it right once and has then won it, as before.
* **Whoever plays only the softest tones** still gets mistakes counted, though later. No rule can help there: at each second or third tone, nothing is heard. The game says so from the first time on. If the recordings show that children play so softly, the sound has to be made louder ([TUNING.md](TUNING.md)).
* **With two hands,** the old rule hardly ever let a right phrase through: eight chords, of which almost every second one is not clear, are all clear at once in one of about 180 tries. Now what was clear is collected. It still takes about six tries, with an offer in between, so this does not replace a better way to hear chords before world 4.
* **The price:** a chord with a key left out sounds to us like a right one which was not clear. Whoever leaves out one hand at another chord each time wins in the end, as each chord was complete in some other try; whoever always leaves it out at the same one hardly ever does. For single tones, that happens only while something else sounds. See [below](#two-hands).

#### Two hands

Before world 4, we looked for a rule by which nobody wins who leaves out one hand at another chord each time. **We keep the rule as it is**: each chord has to be heard whole, in one of the tries. (All with made-up children, 200 for each number, so differences of some percent mean nothing.)

* **The hearing cannot tell them apart.** Of right chords, 43 of 100 lack a key on the held-out pianos. One more or less in a phrase of eight is lost in that.
* **Tried and refused: collect key by key**, so that a chord counts once each of its keys was heard in some try. Right playing would win in 4.7 to 5.6 tries instead of 6.0. But whoever leaves out one hand at the third note, now this one, now that one, would win in 39 to 79 of 100 cases instead of 3.5, though the hands never played that note together.
* **What helps instead:** each hand plays its phrase alone first ([GAMES.md](GAMES.md#songs-with-both-hands)), so nobody comes to both hands without knowing the notes of each. And with a digital piano, a key left out is certain, and a mistake.

How long a right player needs until each chord of a phrase was clear once, computed from how often each chord of the songs was heard ([DECISION.md](DECISION.md#the-low-tones-and-the-chords-of-worlds-4-and-5)); the median for the four pianos:

| | Tries, as it is | If a key an octave, a twelfth or two octaves above another one were believed |
|---|---|---|
| World 4 | 2.3 to 3.8 | 1.6 to 2.6 |
| World 5 | 3.6 to 9.5 | 2.4 to 5.2 |

* **World 4 can be played by the microphone, world 5 hardly.** Every tenth phrase of world 5 takes 11 tries or more. Each chord was only struck three times there, so the numbers are rough.
* **To be decided by a person:** the last column would let through whoever leaves out just these keys. Or world 5 is meant for a digital piano.

**What this does not show:** the tones come from four recorded pianos, no child was measured, and a child who plays softly does so for the whole phrase. The children here play in time and do not learn.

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

| Mistakes in this phrase one after the other | Next try | `stage` |
|---|---|---|
| 0, 1 | As written | as written |
| 2 | The woodpecker knocks it first, and the child counts along | shown first |
| 3 | The same at 80% | slower |
| 4 and more | The same in halves, that with the mistake first | halves |
| 6, 9, 12, … | Before that: `offer` a break | |

Each try without a mistake takes one help away, in the same order, and only the one without any wins the phrase. From the most help, that is five tries. A mistake on this way takes back one step, [as in songs](#a-mistake-while-the-help-is-taken-away); a rhythm which cannot be halved stays at *slower*.

| Question | Our choice |
|---|---|
| How slow? | Only to 80%, once. Slower, children are not steadier (Kertész and Honbolygó, 2023) |
| Woodpecker, where the game sounds first anyway | `echo: true`. The help is then to count along and to see the rhythm written: `step.countAlong` |
| A short game at the offer | None: without a beat there is nothing to clap. A break, or go on |
| Nobody claps at all | Not counted. The game waits for one clap (`ready`), then counts in again. If there is silence once more, that is a mistake, as we do hear the child; and it waits again |
| "Not sure" | Not counted |
| The level of the claps was lowered during the try | Not counted, whatever was wrong (`"too soft"`); if all was right, it is won. If the level falls only in the next try, as in phrases of fewer than four claps, the first one may have counted |
| Three tries in a row which did not count, as we were not sure | `offer` with `why: "not sure"` and a `trouble`: suggest "Hello, hands!" again, or tapping on the screen. So nobody claps the same for ever |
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

| The microphone | nothing forgiven | passes with one | asks once more | passes with another one | asks again |
|---|---|---|---|---|---|
| perfect | 6.6% (1.00) | 6.6% (1.00) | 6.6% (1.00) | 6.6% (1.00) | 6.6% (1.02) |
| nobody talks | 14% (1.00) | 6.8% (1.00) | 7.7% (1.07) | 7.4% (1.07) | 7.5% (1.10) |
| at the goals | 28% (1.00) | 9.4% (1.00) | 14% (1.19) | 11% (1.19) | 12% (1.24) |
| counting, 14 dB softer | 25% (1.00) | 8.3% (1.00) | 12% (1.16) | 9.8% (1.16) | 10% (1.21) |
| counting, 8 dB softer | 51% (1.00) | 18% (1.00) | 34% (1.33) | 26% (1.33) | 30% (1.44) |

* With a perfect microphone, 6.6% remain. These are claps which came too early or too late.
* So the errors of the microphone cost a right phrase about 3 to 5 points instead of 18 to 21, and every fifth phrase or so is clapped once more. If the voice is only 8 dB softer than the claps, it is still too many.

Other right phrases, while counting 14 dB softer:

| Rhythm | nothing forgiven | passes with one | asks once more | passes with another one | asks again |
|---|---|---|---|---|---|
| eight quarters | 25% | 8.3% | 12% | 9.8% | 10% |
| three half notes | 22% | 4.9% | 8.6% | 6.3% | 6.6% |
| 1 1 2 1 1 2 | 23% | 7.3% | 11% | 8.8% | 9.2% |
| with rests: 1 1 1 – 1 1 1 – | 23% | 7.3% | 11% | 8.8% | 9.2% |
| ten with eighths | 28% | 9.6% | 14% | 12% | 13% |
| sixteen quarters | 38% | 16% | 24% | 19% | 21% |

A wrong phrase: how often it is won before a mistake is counted, while counting 14 dB softer.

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

* **Passing with one flaw is out of the question**: three of four children who always clap in the rest would win.
* **"Passes with another one"** saves right phrases hardly a mistake, but lets through whoever leaves out some clap each time.
* Who errs only every second time soon claps it right once, and then has won it, as in songs.

### Does it help to know when a clap is expected?

`withExpectation` ([CLAPS.md](CLAPS.md#the-classifier)) asks for less near an expected clap, and for more elsewhere. How much this changes was counted on the part for study: with a voice 14 dB softer, 4 instead of 8 of 872 claps were missed where one is expected, and 19 elsewhere; while somebody only counts, 5.8 instead of 2.3 false claps a minute came where one is expected, and 1.0 elsewhere. The classifier was trained with these people, so the truth may be worse.

| | Without it | Only less near a clap | Also more elsewhere |
|---|---|---|---|
| Right, eight quarters, counting, 14 dB softer: a mistake is counted (tries) | 10% (1.21) | 8.8% (1.16) | 8.4% (1.15) |
| Right, eight quarters, counting, 8 dB softer: a mistake is counted (tries) | 30% (1.44) | 17% (1.31) | 16% (1.30) |
| Right, with rests: 1 1 1 – 1 1 1 –, counting, 14 dB softer: a mistake is counted (tries) | 9.2% (1.20) | 8.1% (1.17) | 6.9% (1.14) |
| Right, with rests: 1 1 1 – 1 1 1 –, counting, 8 dB softer: a mistake is counted (tries) | 22% (1.41) | 13% (1.31) | 11% (1.28) |
| Wrong, counting, 14 dB softer: claps in the first rest, each time: is won | 2.2% | 2.4% | 6.4% |
| Wrong, counting, 8 dB softer: claps in the first rest, each time: is won | 6.2% | 7.8% | 18% |
| Wrong, counting, 14 dB softer: claps in both rests, each time: is won | 0.0% | 0.0% | 0.1% |
| Wrong, counting, 8 dB softer: claps in both rests, each time: is won | 0.3% | 0.4% | 2.5% |
| Wrong, counting, 14 dB softer: claps in the first rest, every second time: is won | 62% | 64% | 68% |
| Wrong, counting, 8 dB softer: claps in the first rest, every second time: is won | 49% | 58% | 65% |
| Wrong, counting, 14 dB softer: leaves out the third clap, each time: is won | 0.4% | 1.2% | 1.2% |
| Wrong, counting, 8 dB softer: leaves out the third clap, each time: is won | 0.3% | 1.0% | 1.0% |
| Wrong, counting, 14 dB softer: leaves out the second of three, each time: is won | 0.7% | 1.8% | 2.0% |
| Wrong, counting, 8 dB softer: leaves out the second of three, each time: is won | 1.3% | 1.7% | 1.9% |
| Wrong, counting, 14 dB softer: claps a half note as two quarters, each time: is won | 2.2% | 2.4% | 6.4% |
| Wrong, counting, 8 dB softer: claps a half note as two quarters, each time: is won | 6.2% | 7.8% | 18% |

**We do not use it.** To ask for more elsewhere hides the claps in the rests: about three times as many children who clap there would win. To ask only for less near a clap does little harm, but some, and helps much only if the voice is nearly as loud as the claps. **If the recordings show that children count so loudly, try that half of it.**

### While the woodpecker knocks

From the news `play` until `setQuiet`, the knocks come from the loudspeaker, and the child may count along or clap with them. Nothing of that counts: the answer begins after `setQuiet`. For the task about listening:

* Between them, give nothing to `ClapFinder` and `ClapLevelFollower` either: knocks sound like claps, and could lower the level.
* Call `setQuiet` only when the echo of the room is over, too: `playing.quiet` ([SOUNDS.md](SOUNDS.md)) does not know it.
* The same holds for a voice of the game which counts along or tells "too early". In the try itself, only the child counts, and the tick has to be soft.

### For the next games

*Hurdles* and *Sleeping bear* need nothing more: a rhythm, with rests or without. *The raft* has even beats and `Rhythm.fog`: from there on, the beat falls silent. With "shown first" one still sees it, and with more help there is no fog (`step.fog`). *Woodpecker* has `echo`; "which one was it?" has rules of its own, `WhichOne`: [GAMES.md](GAMES.md#woodpecker). *The mill*, with keys and claps in one phrase, has the rules of a song: [JUDGE.md](JUDGE.md#keys-and-claps-in-one-passage). Not here: the false rhythm of *Fox detective*, where what sounds is not what is to be clapped, and only one clap has to be right: `ClappedCases` ([GAMES.md](GAMES.md#case-3-the-false-rhythm)).

## Reading and ear games

The fox waits at each note until it is right. A phrase with a mistake is *helped*, and comes again after the others, until it is played without one.

* After two rounds with a mistake, the keys are shown. Once it is right with them, it comes again without: only that wins.
* Within a round, the keys are shown after three wrong tones in a row at one note.
* After four rounds with a mistake, and then after every two more, the fox suggests a break. `goOn()` leads back.
* If only one phrase is left, it comes again at once.

### Notes drawn by lot

In *Stepping stones*, `DrawnNotes` in `src/judge/drawnnotes.ts` draws the notes and leaves the rest to `Rounds`. The design says only that the game trains single notes, favours the wrong ones and takes two to four minutes, so these are our choices:

* **Five phrases, eight quarter notes each**, in two bars. That is 40 notes, thus about two minutes at three seconds a note, and longer with mistakes.
* Each tone of the level comes at least once in a phrase, none three times in a row, and never the same order twice running. So nobody can learn it by heart.
* A missed note counts three times as much in the lot, more if it was missed again, and comes at least twice in the next phrases. Each time it is right at once, half a miss is forgotten.
* **A phrase which comes again has other notes** in another order, or one would play it from memory instead of reading it.
* A note which is wrong several times in a row is missed once. "Not sure" never counts.
* There are no fingers over the notes: with the hand in one place, the finger would tell the key, and nobody had to read.
* **In *Climbing tree***, the ways from note to note are drawn instead (`way` in `DrawnNotesOptions`), and `missed` counts kinds of ways, such as a skip down. All else is the same. Which ways: [GAMES.md](GAMES.md#climbing-tree).

### The pace

*Goose chase* compares a child with itself on an earlier day (`src/judge/pace.ts`, option `pace` of `DrawnNotes`). All numbers are our choice.

* **The time of a note** goes from the strike which was right before it to its own right strike. Both are the moments of the strikes, so it does not matter how late the microphone answers, nor how slow the device is. Whoever waits for the fox before going on is slower by the time of the answer, but so it was the day before; and ways to play are never compared with each other.
* **A wrong key** costs the time which it took, and nothing else.
* **What does not count:** the first note of each try; a note at which we were not sure; a note after which the keys are shown, as then nobody has to read; and all of a try which was broken off, as after a pause the same notes come again.
* **The pace is the median**, so it does not matter if somebody came in at the door. Below 16 notes there is none, and only today's goose runs.
* **Only the first chase of a day counts,** as the second one is easier. So one never has to beat what one did when warmed up.
* **Less than a fifth apart is the same.** Computed for a child who reads equally well on both days, with times which vary by a factor of about 1.5: 91% of the pairs are told as the same. Of who became quicker by a fifth, 65% are told so, and by three tenths 95%.
* **A note which took long** (1.6 times the median, once 8 are known) counts as half a miss in the lot; one which was right and quick takes half a miss away, as before.

### Calls drawn by lot

In *Hide and seek*, `DrawnCalls` in `src/judge/drawncalls.ts` gives one tone after the other. The user asked for "as many holes as the tones in an octave", one tone, and a guess (2026-12-29). The rest are our choices:

* **Which tones:** the eight white keys from middle C to the C above it, in each level. Each calls once, in an order drawn by lot, so none comes twice, and eight calls are a game.
* **It gets easier by itself:** where an animal was found, nobody has to look any more. The last one is known without listening.
* **A wrong key costs nothing.** What was found with wrong keys is found, and does not come again. So `Rounds`, "helped" and the offer of a break are not used here, and there is no help.
* **Nobody gets stuck:** after eight wrong keys at one call, the animal comes out by itself and counts as found (`MOST_WRONG`). So also a child who always strikes the same key gets to the end. "Not sure" never counts as wrong.
* **The sublevel is won when all eight are out,** however they were found: whoever only guesses wins it, too. It brings no star. That is the price of a game which a child without a trained ear can finish.
* **How long it takes,** computed for a child at the microphone who strikes a key 1 s after each tone, 100 games each (`test/hideandseek.test.ts`): who knows the tones 31 s; who looks at each burrow once, and not where an animal is, 79 s in the middle and 109 s at most; who strikes any of the eight blindly 144 s in the middle and 193 s at most.
* **A game kept by the first version** (up to 2026-12-29) begins anew. Whoever had won the sublevel has won it.

## What holds for any input

The promises to the child, checked with made-up events over the whole way: what was struck, the decision, the judge, the repetition, and what comes next.

* **A missed tone never moves on.** A phrase is won only if each of its tones was heard clearly, in the beat, without help. Left out, another key, an octave, too soft, unclear, too early or too late: none of them wins, at whichever note it comes.
* **Excused is not played.** What counts no mistake still has to be played clearly later. A tone which was unclear may be so in one of the next tries, as long as the music does not stop; once it has stopped, the whole phrase begins anew. For clapping, it is always the whole rhythm in one try, with no clap missing or too many.
* **A right tone is never called wrong because we missed another one**, or because sound was lost, wherever that is: checked for one tone missed in any way at any note, and for losses of 0.03 to 3 s at any moment, in all games. Known exceptions: two tones missed one after the other without any sign, without a beat ([how often](#a-tone-which-we-missed)); and a tone which rings on and seems struck again within 0.06 s of the next one, or, with a beat, just before the same key is due again.
* **One strike counts for one note**, also exactly on the border between two notes: three strikes never win four notes.
* **Silence never wins, nor does talking**, nor hammering on any keys, all keys at once, or clapping on and on. For who is silent, the game counts in once, then it waits, and counts no mistake.
* **Who plays all right always gets on**: at once from the start, and from any place in at most seven tries for the phrase.
* **Nobody plays the same for ever.** If no try with a beat is right, an offer comes after 18 tries at the latest once the delay is known, mostly much sooner.
* **A place once reached is kept**, also if the page is closed after any step, or in the midst of a try.
* **How the events come does not matter**: late, twice, out of order, or the time in leaps.

"Heard" is what the microphone told: a voice which it takes for the right key counts as this key ([DECISION.md](DECISION.md)).

**What does not hold today**, and is accepted; for the first one, see [above](#two-hands). The tests say so as well, so whoever makes it better will notice:

* With two hands and the microphone, whoever leaves out one of them, at another chord each time, wins.
* So does whoever leaves out a single tone, another one each time, if something else sounds just when it is due.
* Another key together with the right one passes unless it was clearly heard.

## How it was checked

`test/repetition.test.ts` plays through the real `Judge` with made-up strikes. It also visits every state which up to 13 mistakes in the first phrase can lead to, in both ways to play, and checks for each: read again it is the same; only a try without help and without a mistake moves on; and who then plays all right wins the phrase in at most six tries. From each step on the way down, a mistake must lead to the next one only, also in a state of an older version.
The states with unclear and unheard tones are reached by chance: whatever is won had each tone clearly right without help, and since the music stopped the last time.
`test/notsure.test.ts` has the rules for tones which were not clear or not heard, for songs, the concert, and reading and ear games.
`test/hesitation.test.ts` lets made-up children hesitate: 20 who need up to 4 s for some notes, and a fifth less at each step, win all phrases; one who never gets quicker gets more help and the offer, but never wins; one who leaves a tone out never gets past it.
`test/rhythm.test.ts` does the same for clapping with states reached by chance, and lets a child clap into the rest each time.
`test/robot.test.ts` plays the whole level as many kinds of children, one sublevel after the other ([LEVEL.md](LEVEL.md#the-robot)).
`test/promises.test.ts`, `test/chance.test.ts` and `test/events.test.ts` check [what holds for any input](#what-holds-for-any-input), in all games, on five songs and two rhythms. `test/game.ts` tells by itself, only from the events and the beat, what was really played, so a fault of the rules cannot hide itself. All chance has fixed seeds.
