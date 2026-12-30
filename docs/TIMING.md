# In time, too early or too late?

A strike is in time within **a quarter of a beat, and never stricter than ±120 ms**, after the constant delay was taken out ([DESIGN.md](../DESIGN.md), section 9, "Timing"). This tells how, what we assume, and how fair it is to made-up children.
How to use it: [JUDGE.md](JUDGE.md#the-time). Works are cited in full in [REFERENCES.md](REFERENCES.md).

**In short**, for a device which is 100 ms late:

* **The delay has to be taken out.** Without that, an average first grader is told "off" in 45 to 51 of 100 right phrases of eight quarters. After three phrases it is 8 to 12, after ten 7; with the delay known exactly, it would be 2 to 3.
* **The first phrase is not fair yet:** 42 to 50 of 100. It must not count as a mistake of the child: [REPETITION.md](REPETITION.md#the-first-tries) tells how.
* **Unsteady children** (one in six is at least so unsteady) are still told "off" in 22 to 25 of 100 right phrases. If an adult widens the tolerance by half, in about 1 to 3.
* **A really wrong rhythm does not pass**, such as a long and a short note swapped. But fine differences do: half of the phrases with uneven eighths (⅔ and ⅓ instead of ½ and ½).
* **A delay of 150 ms is learned within 30 ms after 1 to 3 phrases**, for 95% of the children after 3 to 7.
* **No child was measured.** All numbers are from a simulation. The constants should be looked at again with the recordings.

## How it works

**The tolerance** (`src/judge/timing.ts`). A quarter of a beat is 188 ms at 80 beats a minute and 125 ms at 120; from 125 on, 120 ms count.

* **It shrinks for a steady child**, towards three times the spread of its last 24 strikes, by at most 0.0025 beats for each phrase, but not below 0.15 beats or 120 ms. It widens four times as fast again, so a bad day is no punishment. At 120 beats a minute there is almost nothing to shrink.
* **An adult can widen it** by a factor (`setWider`, on [the page for the parents](PARENTS.md#what-one-can-set)), up to 0.45 beats, as the next beat begins at a half. The factor stays when the rest shrinks.
* **Clapping in the first level is easier** (`easy` in `src/game/rules.ts`): at least 1.5 times as wide, so 0.375 beats or 281 ms at 80 beats a minute, also for a steady child. With a quarter of a beat, it was far too difficult when it was tried. What this does to right phrases is below, as "widened by half". The same holds in *The raft*, where only even beats are clapped.

**Which note?** (`src/judge/assign.ts`). Where the next note is closer than twice the tolerance, a strike may be in time for two notes. Then we wait until it is known what followed, and compare all ways to give the strikes to the notes in their order, as Needleman and Wunsch (1970) compare two sequences. A missing note or a strike too many costs 1, a strike in time up to 1, more the later it is, and one at the wrong moment 1.5. So one mistake stays one mistake. Only strikes which are really unclear wait, up to a quarter of a second longer.

**The constant delay** (`src/judge/timekeeper.ts`) is that of the loudspeaker, the microphone or the keys, and the habit of the child, for claps, the piano, a digital piano on a cable, the keys of the computer and the screen each on its own.

* **It is the median** of the last 24 strikes, so single mistakes hardly move it (Hampel, 1974). At first, what we assume counts as four strikes, then less and less.
* **It changes only between two tries**, with one exception: what the ticks of the count-in tell of the device already holds for that try, until its first verdict (`Frame.learnDelay`, `InTime.retime`). Before, the first try went by a guess of 60 ms. With a loudspeaker 0.3 s late or more, its first claps were then missing, too many or too late, although they were right.
* **A tempo which runs away is no delay.** If a phrase clearly gets faster or slower (by the median slope of Sen, 1968), only its start counts, as the child begins with the count-in. With ten strikes or more, as in a concert, the drift has to be clearer (4 instead of 3 times the scatter): in a long try of an unsteady child, mere chance looked like a drift too often, and the delay was then learnt wrong by up to 70 ms. A drift of 5% is still found just as well. Within a phrase the delay is fixed, so the child is told that it runs away.
* **It believes −100 to +200 ms**, and up to 350 ms as long as nobody has measured the device, and nothing from 0.42 beats on, as that is rather between the beats. From 0.36 beats on, it wants to see it in two phrases running. A loudspeaker over Bluetooth may be later. So where the game has heard its own ticks, it takes out this delay first (`setDevice`, [BEAT.md](BEAT.md)), and these limits hold only for what is left. With headphones, or without a microphone, nobody measures it; then device and child together may be about 0.3 s late at 80 beats a minute, and with more, right claps stay too late.
* **It learns nothing** from notes closer than 0.39 s to another one, from wrong keys, or from a phrase in which more than a third of the verdicts belong to no strike in its place.
* **It learns nothing from the first late tone on for which the beat waited** ([JUDGE.md](JUDGE.md#hesitating)): from there, the beat follows the child.
* **What the device measured the last time** with this microphone is where it starts, if there is something (`remindOfDevice`, kept by `src/sound/delaystore.ts`). It may be another loudspeaker today, so the first tries are still judged as kindly as without it, until the game has heard its own ticks again.
* **Else, at the start,** it assumes 60 ms for the microphone, 50 for the screen and 30 for the keys of the computer and a digital piano. **These are guesses.** Phones took 35 to 140 ms for touch and picture together (Nicosia et al., 2023).

People tap a little ahead of a beat (Repp, 2005). Children of 6 and 7 years were on average 19 ms early, but with a standard deviation of 61 ms between the children (Nave et al., 2024). So the habit of the single child matters more than the average, it can go both ways, and the delay may be negative.

## The made-up children

`node tools/timing/simulate.mjs` makes 1000 children for each number, and lets them clap through the real rules of the game. It takes about four minutes, and gives the same each time.

| | From where |
|---|---|
| **Spread** | Kertész and Honbolygó (2023), table 1: first graders tapping with a metronome. Their *consistency* of 0.864 at 80 beats a minute, 0.874 at 120 and 0.728 at 150 is the length of the mean vector on a circle. If the errors are normally distributed, that is a standard deviation of 65, 41 and 51 ms (Mardia and Jupp, 1999) |
| **Habit** | The same table: on average 12.6%, 15.7% and 14.7% of a beat away from the metronome, early or late. That is more than the spread explains, so the rest must be a constant offset, about 90 ms at 80. In 62 of 100 children it is early, as follows from the numbers of Nave et al. (2024) |
| **Differences between children** | The standard deviations of the same table. "Steady" is one above the average, "unsteady" one below |
| **Drift** | Children of kindergarten age tapped every 401 ms instead of 500 once the beat was silent, so 20% faster; adults 432 ms (Šerbetar et al., 2024). With the tick of the game it should be much less, so we tried 0 to 20% |

**Assumed by us:** the errors are normal, and independent of each other (the second table tries otherwise); the device is 100 ms late unless said; clapping is as steady as tapping with a finger, and a rhythm as steady as equal beats; the children do not adapt to what they are told; and **the recognition makes no error**. In truth, claps are missed as well ([CLAPS.md](CLAPS.md)). The study left out trials which were random, so real beginners may be less steady.

## Results

### Is a right rhythm called off?

Phrases of eight quarters with at least one mistake told; in brackets, with two or more.

| Tempo | Child | Delay not taken out | First phrase | After 3 | After 10 | After 10, widened by half | Delay known exactly |
|---|---|---|---|---|---|---|---|
| 80 | steady (one deviation above) | 36% (31%) | 24% (14%) | 2.0% (1.9%) | 0.8% (0.7%) | 0.6% (0.2%) | 0.0% (0.0%) |
| 80 | average | 45% (32%) | 42% (21%) | 7.8% (1.7%) | 7.2% (0.7%) | 0.2% (0.2%) | 3.4% (0.1%) |
| 80 | unsteady (one below) | 59% (37%) | 53% (27%) | 25% (5.0%) | 25% (3.4%) | 1.4% (0.1%) | 18% (1.8%) |
| 80 | any of the class | 43% (32%) | 38% (21%) | 13% (3.0%) | 13% (2.6%) | 1.0% (0.1%) | 7.6% (1.2%) |
| 120 | steady (one deviation above) | 42% (38%) | 38% (29%) | 8.0% (7.6%) | 5.1% (5.0%) | 4.2% (3.2%) | 0.1% (0.0%) |
| 120 | average | 51% (43%) | 50% (35%) | 12% (7.6%) | 7.4% (3.8%) | 3.5% (2.7%) | 2.4% (0.0%) |
| 120 | unsteady (one below) | 62% (48%) | 59% (38%) | 26% (9.8%) | 22% (4.3%) | 2.9% (2.2%) | 13% (0.8%) |
| 120 | any of the class | 50% (41%) | 47% (32%) | 17% (9.2%) | 14% (6.0%) | 4.3% (3.0%) | 5.7% (0.5%) |
| 150 | steady (one deviation above) | 43% (38%) | 25% (17%) | 14% (13%) | 11% (11%) | 2.3% (0.7%) | 0.0% (0.0%) |
| 150 | average | 71% (56%) | 51% (28%) | 29% (13%) | 25% (7.2%) | 4.6% (3.2%) | 15% (1.4%) |
| 150 | unsteady (one below) | 91% (75%) | 76% (45%) | 67% (36%) | 66% (32%) | 20% (9.2%) | 57% (21%) |
| 150 | any of the class | 68% (55%) | 48% (30%) | 36% (20%) | 33% (17%) | 8.3% (4.6%) | 23% (7.9%) |

* Mostly it is a single note, so forgiving one per phrase would help a lot. Section 4 forgives a clap which is missing or too many, not one at the wrong moment: to be decided with real children.
* Some steady children stay wrong at 120: device and habit together are beyond what we believe there.
* At 150 it is not fair: a beat is 400 ms, and the children themselves were less steady. The songs of the first worlds have 80 to 120.

After ten phrases, average child, if each error resembles the last one (correlation):

| Correlation | 80 | 120 |
|---|---|---|
| 0 | 7.2% | 7.4% |
| 0.5 | 8.0% | 9.4% |
| 0.8 | 7.9% | 8.7% |

### Does a wrong rhythm pass?

After five right phrases. In brackets: only one clap missing or too many, which a game may forgive. Lengths are in beats.

| Played | 80 | 120 |
|---|---|---|
| All right | 95% (0.0%) | 92% (0.0%) |
| Long and short swapped: 1 1 2 1 1 2 clapped as 2 1 1 1 1 2 | 0.0% (0.0%) | 0.0% (0.0%) |
| Long note held only 1 beat, all after it too early | 0.0% (0.0%) | 0.0% (0.0%) |
| Even claps instead of 1 1 2 1 1 2 | 0.0% (0.4%) | 0.0% (2.3%) |
| One clap half a beat late, 1 1 1 1 as 1 1½ ½ 1 | 0.0% (0.0%) | 0.0% (0.1%) |
| Two eighths clapped as quarters, all after them late | 0.0% (0.0%) | 0.0% (0.0%) |
| Eighths dotted: ½ ½ as ¾ ¼, three times | 11% (8.5%) | 8.4% (15%) |
| Eighths as thirds: ½ ½ as ⅔ ⅓, three times | 48% (5.6%) | 44% (14%) |
| Between the beats, all half a beat late | 0.0% (0.0%) | 0.0% (1.9%) |

The tolerance is wider than the difference between even and uneven eighths. Whoever wants to teach that needs a stricter rule, which the children of the study could not follow.

### How quickly is a delay learned?

150 ms, by a child without a habit, from the start at 60. The median of the estimates after so many tries, in ms; in brackets, the share of tries with a mistake.

| Tries of | Tempo | 1 | 2 | 3 | 5 | 10 | Within 30 ms after, median | for 95% |
|---|---|---|---|---|---|---|---|---|
| eight quarters, clapped | 80 | 126 (41%) | 143 (8.1%) | 150 (4.8%) | 150 (4.7%) | 149 (5.7%) | 1 | 3 |
| eight quarters, clapped | 120 | 125 (82%) | 140 (13%) | 147 (4.3%) | 148 (3.3%) | 148 (3.6%) | 1 | 3 |
| three half notes, clapped | 80 | 99 (18%) | 117 (6.0%) | 129 (3.2%) | 141 (1.7%) | 150 (1.0%) | 3 | 7 |
| three half notes, clapped | 120 | 97 (48%) | 116 (14%) | 128 (5.3%) | 141 (1.8%) | 150 (0.9%) | 3 | 5 |
| eight quarters on one key, stops at a mistake | 80 | 115 (41%) | 138 (12%) | 147 (6.0%) | 150 (4.7%) | 149 (5.5%) | 2 | 4 |
| eight quarters on one key, stops at a mistake | 120 | 97 (82%) | 128 (33%) | 141 (12%) | 147 (4.2%) | 148 (3.4%) | 2 | 4 |

### Does it hide a tempo which runs away?

Eight quarters, each beat shorter or longer by this much, after ten such phrases. The true delay is 100 ms.

| Drift | 80: told | delay learned | 120: told | delay learned |
|---|---|---|---|---|
| 0% faster | 5.1% | 100 | 3.9% | 100 |
| 2% faster | 19% | 73 | 17% | 82 |
| 5% faster | 95% | 93 | 96% | 96 |
| 10% faster | 100% | 76 | 100% | 87 |
| 20% faster | 100% | -1 | 100% | 26 |
| 5% slower | 96% | 102 | 97% | 100 |
| 10% slower | 100% | 125 | 100% | 111 |

From 5% on it is told, however often it happens. 2% is about 80 ms at the end of the phrase, which the tolerance allows. A strong drift makes the learned delay too small, so the first right phrases after it are judged by a wrong one.

### Does it learn from between the beats?

Ten phrases clapped half a beat late, without a delay. In ms; 60 is the start, so nothing was learned.

| Played with | Tempo | 5% below | Median | 5% above |
|---|---|---|---|---|
| claps | 80 | 60 | 60 | 60 |
| claps | 120 | 60 | 60 | 60 |
| one key, stops at a mistake | 80 | 60 | 60 | 60 |
| one key, stops at a mistake | 120 | 60 | 60 | 60 |

### Does one mistake shift the others?

Mistakes told on average in 16 equal notes, with the delay known. 0, 1 and 1 would be right.

| Notes | As | Tempo | Spread in ms | All right | The 4th missing | One too many after the 4th |
|---|---|---|---|---|---|---|
| quarters | claps | 120 | 10 | 0.00 | 1.00 | 1.00 |
| quarters | claps | 120 | 20 | 0.00 | 1.00 | 1.00 |
| quarters | claps | 120 | 40 | 0.03 | 1.03 | 1.03 |
| eighths | claps | 120 | 10 | 0.00 | 1.00 | 1.00 |
| eighths | claps | 120 | 20 | 0.00 | 1.00 | 0.99 |
| eighths | claps | 120 | 40 | 0.08 | 1.07 | 0.95 |
| sixteenths | claps | 120 | 10 | 0.10 | 1.09 | 0.10 |
| sixteenths | claps | 120 | 20 | 1.61 | 2.39 | 1.59 |
| sixteenths | claps | 120 | 40 | 3.78 | 4.32 | 3.60 |
| sixteenths | taps | 120 | 10 | 0.00 | 1.00 | 0.64 |
| sixteenths | taps | 120 | 20 | 0.16 | 1.15 | 0.69 |
| sixteenths | taps | 120 | 40 | 1.83 | 2.59 | 1.77 |

* **Eighths are fine.**
* **Sixteenths at 120 cannot be judged by clapping**, unless played like a machine: after a clap, nothing is accepted for 90 ms because of the echo, and they are 125 ms apart. Taps on the screen are better. Sixteenths come in world 5.

### How does the tolerance shrink?

At 80 beats a minute, in ms, after so many phrases; the median. It starts at 188.

| Child | 10 | 25 | 50 |
|---|---|---|---|
| steady (one deviation above) | 169 | 153 | 143 |
| average | 186 | 186 | 186 |
| unsteady (one below) | 188 | 188 | 188 |
