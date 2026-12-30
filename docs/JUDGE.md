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
    case "beat":    // the beat runs, at first with the count-in: give all news to a Pulse, see "What is counted, seen and heard"
    case "wait":    // the beat stands still at this note, as it is late
    case "ask":     // this note is expected
    case "verdict": // right, wrong, too early, too late, missing, too many, not sure, hesitated
    case "played":  // free only
    case "end":     // news.ending: won, mistakes, open notes. Begin the next try here
  }
});
judge.begin(new InTime(passageOf(song, [phrase]), { tempo: phrase.tempo.slow }), clock.now());

judge.add(played);                     // microphone (Evidence.onPlayed, playedOf), keys, screen, MIDI
judge.addUnclear(seconds);             // Evidence.onUnclear
judge.addLost(from, to);               // Evidence.onLost: the device was too slow, and nobody knows what sounded there
judge.setTime(clock.now(), heardUntil) // many times a second
```

* **`heardUntil`** is the last `Evidence.onComplete`; for claps, `report.seconds - CLAP_DELAY`; `undefined` if the microphone is off. While it is on, the rules wait for it, however late it is: nothing is "missing" which was only not heard yet. If the microphone fails, somebody else has to notice, and say `undefined`. If it is more than a second behind, `Frame` gives up the try and waits (status `"late"`).
* **The concert** is one `InTime` over several phrases, so that the beat goes on. `Expected.phrase` tells where to go back to. All its phrases have one tempo: where a song changes it (5-06), the concert counts in again. Only when it is played to the child does the beat go through all tempos, by the `changes` of `Beat`.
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
* **`verdict.timing`** is the time alone, "in time", "too early" or "too late", also if it was the wrong key. `verdict.result` has only one of the two, and the key goes first.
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
For a rhythm, what comes more than half a beat before a note, or before half-way from the last one, is "too many", and the note stays open. For a song, the right key is then "too early" and another one "wrong". Before the first note, nothing counts until half a beat before it, so one may clap along with the count-in. If a rhythm begins with a rest, that rest counts as well, from its beginning on (less the tolerance).

"Not sure" is told in time only if the note is over and something unclear was heard near it. It is no mistake, but the note stays open, so the try is not won. A song stops there as well, unless `stopsAt` lets it go on: `verdict.doubt` tells why we are not sure (`doubt.ts`), and whether something sounded when the note was due (`inTime`). "Missing" only means that nothing was heard; if sound was lost at that moment, it is "not sure" instead. What becomes of both: [REPETITION.md](REPETITION.md#when-we-are-not-sure).

## Hesitating

With `waits`, the beat of a song waits for a tone which is late, and goes on from it. `Repetition` sets it on the first tries of a phrase ([REPETITION.md](REPETITION.md#hesitating)). What the design leaves open, no child has tried yet:

| Question | Our choice |
|---|---|
| From when does the beat wait? | From when a strike would be too late: a quarter of a beat after the note was due. What is less late is right, and changes nothing |
| How long? | 4 seconds after the note was due (`PATIENCE`), at any tempo. Then the note is missing |
| The right key comes | The verdict is `"hesitated"`, which is no mistake, but the note stays open, so the try is not won |
| How does the beat go on? | **As if this strike had been in time**: the next note is due one note length after it. There is no beat to breathe in: whoever simply plays on would be too early then. Whoever needs longer makes the beat wait once more, and that costs nothing |
| The next key comes early | After the first hesitating, the beat follows in this direction, too, up to half a beat or half-way to the last note: perhaps the child found back to the old beat. This is `"hesitated"` as well, with a negative `offset` |
| A wrong key while the beat waits | A mistake, and the music stops: looking for the note comes next, without the beat. If it is the key of the next note, the open one is `"missing"`: at any moment if the microphone heard it, as we may have missed the note itself; from the keys and the screen only at the moment of the next note |
| Something unclear when the note was due | Most probably this was the note, so the beat does not wait. If the right key still comes within half a beat, or half-way to the next note, it is `"hesitated"`; otherwise "not sure" |
| Something unclear while it waits | The beat waits on. If nothing clear follows, it is "not sure" |
| The same key several times, and one is left out | Cannot be told from a late one, so it is `"hesitated"`. One key is then missing at the end, so such a try is never won, and ends with a mistake |
| The delay is not known yet | "Too late" which is excused stays "too late", up to half a beat, and the beat goes on unchanged |
| Rhythms, the concert, tries with help | The beat does not wait. The first are about the beat, the second about playing through |

`Timekeeper` learns only from what came before the first `"hesitated"`: afterwards the beat follows the child, and any delay would look like the one we assume.

## Alone with the beat

In the fog of *The raft*, the child neither hears nor sees the beat (`aloneFrom` of `InTime`, only for a rhythm). Nobody keeps a tempo exactly then: children of kindergarten age tapped 20% faster (Šerbetar et al., 2024). By the silent beat, a child only 8% faster would be half a beat off after six claps, though it claps evenly.

* **The beat goes with the child:** after each clap in time, it moves by 85% of what the clap was early or late. Not by all, as a single clap wavers.
* **Only so far:** at most by a quarter of a beat for each beat since it fell silent. So a tempo which is far off is told, and clapping anything is not enough.
* **A clap which was not in time** moves nothing.
* At each such clap there is the news "beat" again, with `countIn: 0`.
* `verdict.strike` is not given there, as with "hesitated": this beat says nothing about the delay of the device.

How many of 300 rides were called wrong, at 75 beats a minute, with a tolerance of 0.375 beats, 4 beats with the tick and then 4 or 8 alone. The claps were spread by 65 ms, as those of first graders (made-up claps, not children):

| Tempo when alone | 4 alone | 8 alone | 4 alone, by the silent beat | 8 alone, by the silent beat |
|---|---|---|---|---|
| As before | 0% | 0% | 0% | 0% |
| 8% faster | 0% | 3% | 29% | 100% |
| 14% faster | 5% | 16% | 99% | 100% |
| 20% faster | 33% | 61% | 100% | 100% |
| 30% faster | 97% | 100% | 100% | 100% |

Slower gives about the same.

## Keys and claps in one passage

Only in *The mill*: a passage in which some `Expected.keys` are "clap" and others are not (`isMixed`). It follows the rules of a song, and each note asks only for what is due there. Nothing of this changes a song or a rhythm.

* **At a rest, any sound which is no tone is a clap.** The page tells what `Evidence` calls unclear as a clap with just enough certainty (`gamepage.ts`). Why, and how well that works: [GAMES.md](GAMES.md#the-mill).
* **A clear key at a rest** is no clap. If no clap comes, it is "missing". An unlikely one from the microphone may have been a clap, so it is "not sure".
* **A sound before a rest** may be anything, so by the microphone it is never "too early". If nothing follows, it is "not sure". A tap or the space bar can be too early.
* **A clap where a key is due** is no mistake: two may play, and one of them is wrong only for itself.
* **The beat waits for a late clap**, but not for one which was left out: once the next key was struck, the clap is missing.
* **It does not tick where a clap is due** (`Count.isSilentAt`), as what sounds at the moment of a tick is never told.
* **The first key not heard** is still forgiven after a clap, as the microphone hears both.

## What is counted, seen and heard

`Count` (`count.ts`) tells the ticks and what one says to them. It is in the news "beat" and "play", and can be made for any step: `new Count(step.passage, step.tempo)`.

* **From 80 beats a minute on, the beats: "1 2 3 4". Below, also what lies between: "1 and 2 and".** This goes by the tempo of the single try, so it comes and goes with the help. The first song has 80 beats: at 80% and 65% the eighths are counted, and in the last try, which wins, they are not.
* **In 6/8, a beat is a dotted quarter.** Below 80 of them a minute, one counts to six; otherwise "1 2".
* **The numbers are those of the bar**, also in the count-in, after an upbeat, in the second half of a phrase, and after the beat has waited. Before an upbeat of an eighth, the count-in ends with "4", and the note is on the "and".
* **Written eighths fall on the ticks.** From 80 on, they do not change what is counted.

`Pulse` (`pulse.ts`) follows all news and tells what to show and to play at any moment:

```ts
const pulse = new Pulse();
new Judge((news) => { pulse.hear(news); … });
pulse.shownAt(clock.now());        // in beats, negative in the count-in; undefined: no beat
pulse.isWaiting;                   // the fox balances on its note
pulse.ticks(from, to);             // { seconds, beat, kind: "bar" | "beat" | "between", says: 1 | "and" | … }
```

* **Where the beat may wait, the fox stands on each note until it is answered.** As the microphone answers about 0.3 s after the strike, we know only then that the beat should have stood still. So nothing ever has to jump back. The fox then has the rest of the note for its jump.
* **At most one tick sounds after a late note** before we know that it is late: about 0.6 s after it was due, at 80 beats a minute. At "wait", take back the ticks which are planned but have not sounded yet.
* **With notes closer than about 0.4 s**, the answer comes when the next one is almost due, so the fox would be late at each. No song has such notes in a first try yet. To be decided with the first eighths, in world 3.

## Where the later rules fit in

| Rule | Where |
|---|---|
| Judging the time, the constant delay | Done: `timing.ts` and `timekeeper.ts`, see below and [TIMING.md](TIMING.md) |
| Repetition, slower, shorter, with help | Done, above the tries: `repetition.ts` for songs, `rhythm.ts` for clapping, `rounds.ts` for reading and ear games, see [REPETITION.md](REPETITION.md). The four kinds do not know how often something was tried |
| Forgiving one clap | Done, in `rhythm.ts`. The try tells all and forgives nothing, so `ending.won` is false; see [REPETITION.md](REPETITION.md#forgiving-one-clap) |
| Hesitating, counting the eighths | Done, see above |
| Tick and visible beat | Done: `Pulse`, see above, and `Air`, which plans the ticks: [BEAT.md](BEAT.md) |
| "Not sure" asks again | Done, in `Repetition`, `Rounds` and `RhythmRepetition`: [REPETITION.md](REPETITION.md#when-we-are-not-sure) |
| Not listening while the game plays | Done, before `Judge.add`: what the microphone heard then never gets there, see [BEAT.md](BEAT.md). `setQuiet` gets `Air.quietAt` |

A chord with a missing key is "not sure" by the microphone, never "missing", as the decision cannot tell the difference. The keys of a digital piano, the computer and the screen are never missed, so there it is "missing", and a mistake.

**A chord of which the microphone heard only some keys, but those in time, is "not sure"**, also when the next quick note follows at once. Before, the wait for the rest of the chord swallowed that note, or the chord was called missing, and the music stopped.

**Chords without a beat:** when a chord is asked for until it is right, its keys may be heard one by one, in several strikes, as the microphone may miss the same key again and again. A wrong key begins it anew. This is only for the microphone, and it wins no phrase.

**When the beat waited, but the child did not:** if several notes with the same key follow each other and we miss one, the next one seems to be the missed one, played late. If a "wrong" key after it fits to the beat as it was before, or if a key comes at the moment of a later note, we take the asked note as not heard, instead of calling the child wrong.
