# The rules: four kinds of tries

`src/judge/` compares what the child plays with what is written ([DESIGN.md](../DESIGN.md), sections 3 and 4). It knows no browser, no timer, no sound and no picture: it is given what was played and the present time, and tells what happened and what is next. So a test or a robot can play a whole level in no time.

A **passage** is what is to be played: a phrase, several of them, or a few tones (`passage.ts`). A **try** is one time through it, by one of the four kinds of rules. It is used once; to repeat, make a new one.

| Kind | Class | What it does |
|---|---|---|
| Waiting | `Waiting` | Asks for each note until it is right. Any speed |
| In time | `InTime` | Counts in; each note has its moment. A **song** stops at the first note which is not right. A **rhythm**, where all notes are claps, goes on to its end, also through its last rest, and each clap, tap or key counts as a clap |
| Echo | `Echo` | Lets the game sound first, and listens when all is silent. Then it is a `Waiting` or an `InTime`; the latter begins with the next bar of the same beat |
| Free | `Free` | Judges nothing, keeps all |

## How it is used

```ts
const judge = new Judge((news) => {
  switch (news.what) {
    case "play":    // echo only: play it, and when it is silent: judge.setQuiet(clock.now())
    case "beat":    // the beat starts: tick, count-in and fox go by news.beat.secondsAt(…)
    case "ask":     // this note is expected
    case "verdict": // right, wrong, too early, too late, missing, too many, not sure
    case "played":  // free only
    case "end":     // news.ending: won, mistakes, open notes. Begin the next try here
  }
});
judge.begin(new InTime(passageOf(song, [phrase]), { tempo: phrase.tempo.slow }), clock.now());

judge.add(played);                     // microphone (Evidence.onPlayed, playedOf), keys, screen, later MIDI
judge.addUnclear(seconds);             // Evidence.onUnclear
judge.setTime(clock.now(), heardUntil) // many times a second
```

* **`heardUntil`** is the last `Evidence.onComplete`; for claps, `report.seconds - CLAP_DELAY`; `undefined` if the microphone is off. While it is on, the rules wait for it, however late it is: nothing is "missing" which was only not heard yet. If the microphone fails, somebody else has to notice, and say `undefined`.
* **The concert** is one `InTime` over several phrases, so that the beat goes on. `Expected.phrase` tells where to go back to. All phrases have one tempo; a song which changes it needs more of `Beat`.
* **All times are those of the strike**, on the clock of `Played`.

## The time

A `Timekeeper` lives as long as the child sits there: it learns the constant delay and the tolerance from each end, and gives the rule for the next try. Within a try nothing changes. How it learns, and how fair it is: [TIMING.md](TIMING.md).

```ts
const keeper = new Timekeeper(kept);                        // plain data from the session, or nothing
judge.begin(new InTime(passage, { tempo, time: keeper.rule() }), …);   // also Echo
// at the news "end":
keeper.learn(news.ending);
kept = keeper.state;                                        // for this child on this device
keeper.setWider(1.5);                                       // an adult allows for half as much again
```

* **`verdict.offset`** is how much too early (negative) or too late the strike was, in seconds, without the constant delay: for the pictures and for "too early" and "too late".
* **`verdict.strike`** has the time with nothing taken out, and the way it was struck. Only the `Timekeeper` needs it.
* Without `time`, the tolerance is as designed and no delay is taken out.

## Late answers

An answer comes about 0.3 s after the strike, and the beat has gone on meanwhile.

* **Events may come in any order.** They are held until the time (`setTime`) has passed them, and then taken in order. Without the microphone we wait 0.05 s for late events.
* **A verdict may come after the next note was due.** The next question looks back to the end of the last answer, so what was already struck still counts. It is the same between two tries: begin the next one at `ending.until`, and it gets the strikes which the last one did not use.
* **"ask" may be late, too.** With a beat, draw by `Beat`, not by "ask".
* **"Missing"** is told when nothing which could be the note may still come: half a beat after it was due, or half-way to the next note if that is sooner, but never before the note is too late.
* **Leaps** of the time give the same as small steps.

**Which note a strike belongs to:** the next one which was not answered, unless it is closer to the one after it, or comes too early. Then we wait until we know what followed (until the next note can no longer come in time, or this one), and `assign.ts` takes the reading with the fewest mistakes. So one note missing or too many is one mistake, and shifts nothing. With notes further apart than twice the tolerance, only a clap which is too early waits.
For a rhythm, what comes more than half a beat before a note, or before half-way from the last one, is "too many", and the note stays open. For a song, the right key is then "too early" and another one "wrong". Before the first note, nothing counts until half a beat before it, so one may clap along with the count-in.

"Not sure" is told in time only if the note is over and something unclear was heard near it. It is no mistake, but the note stays open, so the try is not won. A song stops there as well.

## Where the later rules fit in

| Rule | Where |
|---|---|
| Judging the time, the constant delay | Done: `timing.ts` and `timekeeper.ts`, see below and [TIMING.md](TIMING.md) |
| Repetition, slower, shorter, with help | Done, above the tries: `repetition.ts` for songs, `rhythm.ts` for clapping, `rounds.ts` for reading and ear games, see [REPETITION.md](REPETITION.md). The four kinds do not know how often something was tried |
| Forgiving one clap | Done, in `rhythm.ts`. The try tells all and forgives nothing, so `ending.won` is false; see [REPETITION.md](REPETITION.md#forgiving-one-clap) |
| Hesitating | `InTimeOptions.stopsAt`, set in `Repetition.newTry`, decides after which verdict the music stops. For the beat to wait, `InTime` must take a new `Beat`: it reads all moments from it, so it can be exchanged, and told again as "beat" |
| "Not sure" asks again | `ending.won` is false while `ending.mistakes` is empty. `Repetition` then gives the same step again and counts nothing |
| Not listening while the game plays | `Judge.add`, for all kinds; now only `Echo` waits for `setQuiet` |

**Not solved here:** *The mill* mixes keys and claps, which the page cannot hear at the same time yet. A chord with a missing key is "not sure", never "missing", as the decision cannot tell the difference.
