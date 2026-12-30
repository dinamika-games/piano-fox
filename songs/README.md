# How to write a song

Each song of Piano Fox is one text file in this directory, e.g., `1-01-hot-cross-buns.abc`: the world, the level, and the title. Apostrophes are left out: "d'Avignon" is `davignon`.
You need to know music, but no programming: the game finds the file by its name. To see your song as the game draws it, choose it in `notes.html`; to hear it, in `sounds.html` (`npm run dev`). The file is in [ABC notation](https://abcnotation.com/learn), so other ABC programs can open it too: paste it into an [online editor](https://editor.drawthedots.com/) to see and hear it.

We use only a part of ABC, described below, and we are strict: **what the game does not understand is an error, with the file, the line and the column**, e.g.

```
songs/3-06-lullaby.abc:21:34: The bar which ends here is too short: it has 2 quarter notes, but M:3/4 needs 3 quarter notes. …
```

## An example

This is made up, and shows most of what there is:

```abc
%abc-2.1
X:401
T:The Made-up Song
T:Das erfundene Lied
C:Trad.
O:England
B:A. Somebody, Some Old Songs (London, 1850), p. 12
F:https://example.org/scan-of-the-old-book
Z:abc-copyright CC0 1.0
%%piano-fox:world 4
%%piano-fox:level 1
%%piano-fox:slow-tempo 60
M:3/4
L:1/4
Q:1/4=100
%%score {RH | LH}
V:RH clef=treble
V:LH clef=bass
K:G
% The first phrase, with an upbeat
[V:RH] !1!D | !p! !2!G2 !4!B/!3!A/ | [!2!G!4!B]2-[GB] | !2!^G !3!A/ z/ !2!=G | !4!B2
[V:LH] z    | [!5!G,,!1!D,]3        | Z                | Z                      | z2
% The second one
[V:RH] !1!D | !f! (!2!G !3!A) !4!B | !2!G2 |]
[V:LH] z    | !1!G,3               | !5!G,,2 |]
```

## The top of the file

One field in each line. `X:` comes first, then `T:`, and `K:` last. A `%` begins a comment. There must be **no empty line**, as a song in ABC ends there; write a `%` instead.

| Line | What it says |
|---|---|
| `%abc-2.1` | Always the first line: the version of ABC |
| `X:401` | The number of the song: world 4, level 01 |
| `T:` | The title. More lines for more titles, e.g., in other languages |
| `C:` | **Who wrote the melody, with the year of death**: `C:Ludwig van Beethoven (1770-1827)`, or `(died 1827)`. One line for each. `C:Trad.` if nobody knows |
| `O:` | Where it comes from. May be missing |
| `B:` | **The old printed edition** with which you compared the melody: author, title, place, year, page |
| `F:` | The address of a scan of it. May be missing |
| `Z:abc-copyright CC0 1.0` | Our arrangement is free for all. Always there |
| `S:`, `N:`, `H:`, `R:` | Notes for people: how it was found, remarks, history, kind of dance. May be missing |
| `%%piano-fox:world 4` | The world, 1 to 5 |
| `%%piano-fox:level 1` | The level, 1 to 10 |
| `%%piano-fox:rights …` | Only for songs with well-known later versions: what you looked at, see [The rights](#the-rights) |
| `%%piano-fox:exception …` | Only if the song has to break a rule, see [Exceptions](#exceptions) |
| `%%piano-fox:slow-tempo 60` | The tempo of the first star, in the same beats as `Q:` |
| `M:3/4` | The meter |
| `L:1/4` | How long a note without a number is: `1/4` is a quarter, `1/8` an eighth |
| `Q:1/4=100` | The tempo of the song, for the second star: 100 quarters a minute. **It also says what one beat is.** In 6/8, one counts dotted quarters: `Q:3/8=60` |
| `%%score {RH \| LH}` | Only for two hands: joins the two staffs |
| `V:RH clef=treble` | The right hand plays, and its clef |
| `V:LH clef=bass` | The left hand plays, and its clef. A song may have one hand or both |
| `K:G` | The key: `C`, `F`, `Bb`, `F#`; minor is `Am`; an old scale is `D dorian` |

A long line goes on in the next one if that begins with `+:`.
Other ABC programs do not know the lines with `%%piano-fox:`. They skip them, perhaps with a warning; the form is the one which the standard gives for this (section 11.5).

### The rights

We may use a melody if all who wrote it died over 70 years ago, or if it is traditional and an old edition shows it. The arrangement has to be your own: never copy one from a newer book or website, not even an "easy" one. Whoever adds a song here gives it to the public under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

* **The years are checked, by the date of today.** Each author must have died in a year which is more than 70 years back: in the European Union, the rights end after 70 full years. One of the editions in `B:` must have been printed at least 96 years ago, in 2026 in 1930 or before: in the USA, old prints are protected for 95 full years.
* ***Happy Birthday*, *When the Saints*, *We Wish You a Merry Christmas* and *Scarborough Fair*** have well-known later versions. They need a line which says what you looked at, and what came out:

  ```
  %%piano-fox:rights Compared note by note with the edition of 1893 named above.
  +:The later version differs in bar 5, and is not used.
  ```
* **No program can tell whether what you write is true.** So these questions remain for you: Who wrote the melody, and did nobody change it later? Did you see it in the old edition yourself? Is the arrangement your own?

## The phrases

**Each line of music is one phrase** (two to four bars), which the child learns and repeats as a whole.

* The line begins with the hand: `[V:RH]` or `[V:LH]`.
* With two hands, each phrase has two lines, first the right hand, then the left one. Both must have the same bar lines and the same length. The hand which does not play has rests.
* A line may begin and end in the middle of a bar, for songs with an upbeat: the end of the first phrase and the upbeat of the second one make a full bar. A line which ends in the middle of a bar has **no** `|` at its end.
* A song which begins with a full bar also ends with one, even if later phrases have upbeats.
* If a line gets too long, end it with `\`, and go on in the next line, *without* the hand at its beginning:

  ```
  [V:RH] C D E F | G A B c |\
         c B A G | F E D C |
  [V:LH] Z | Z |\
         Z | Z |
  ```
* A new tempo is a line of its own between two phrases, `Q:1/4=120`, with the same kind of beats as at the top. The slow tempo changes by as much.

## The notes

| Written | Means |
|---|---|
| `C, D, E,` … `B,` | The octave below the middle C. One more comma: one octave lower |
| `C D E F G A B` | From the middle C on |
| `c d e` … `b` | One octave higher. `c'` is yet another one higher |
| `c2` `c3` `c4` | Twice, three times, four times as long as `L:` says |
| `c/` or `c/2`, `c/4` | Half as long, a quarter as long |
| `c3/2 d/` | With `L:1/4`: a dotted quarter and an eighth |
| `z` `z2` `z/` | Rests, with the same numbers |
| `Z` | A rest for a whole bar |
| `^F` `_B` `=F` | F♯, B♭, F♮. As in print, it counts until the end of the bar, for this octave only |
| `[CEG]2` | A chord: struck together. The length stands behind it, for all its notes |
| `c2-\|c` | A tie: struck once, and held. The `-` stands right behind the first note |
| `[C-E] [CF]` | Only the C is held |
| `!1!C` | The finger, from `!1!` (thumb) to `!5!`. In a chord, each note has its own: `[!1!C!3!E]` |
| `c/d/` or `c/ d/` | Without a space, short notes share a beam |
| `(c d e)` | A slur |
| `.c` | Staccato |

* **Fingers:** a note which is held by a tie gets no finger, as it is not struck again.
* **Accidentals must be clear.** If the same letter comes again in the same bar in another octave, or after the line has changed, write `^`, `_` or `=` there too; the game asks for it.
* **Lengths:** if no single note is so long, as five eighths, write two with a tie.
* **Dynamics** stand before the note: `!pp! !p! !mp! !mf! !f! !ff! !sfz!`. `!<(!` begins a crescendo and `!<)!` ends it; `!>(!` and `!>)!` do the same for a decrescendo. Also `!>!` (accent), `!tenuto!` and `!fermata!`. The game shows them and plays them, moderately ([docs/SOUNDS.md](../docs/SOUNDS.md)), but does not judge them.

## Bars and repeats

| Written | Means |
|---|---|
| `\|` `\|\|` `\|]` | A bar line, a double one, the end |
| `\|: … :\|` | Played twice. Without `\|:`, from the beginning of the song |
| `:: ` | The end of one repeat, and the beginning of the next one |
| `\|: … \|1 … :\|2 …` | Twice, with a first and a second ending |

* Each bar must be complete. Only the first one may be shorter, as an upbeat; then the last one may be shorter by as much. Around a repeat, two parts of a bar may be put together in the same way.
* The game writes the repeats out, so a repeated phrase comes twice. After each `:|`, a new phrase begins.
* An upbeat which comes again belongs *into* the repeat: `|: D | G3 | G2 :|`.
* Put an ending on the same line as the phrase to which it belongs. On a line of its own, it is a phrase of its own.
* A tie cannot go from one phrase into the next, as each is also practised alone.
* Instead of *D. C. al fine*, write the part out again.

## What is checked

```
npm run song -- songs/1-01-hot-cross-buns.abc
```

tells all that is wrong in this song, and at the end what a person still has to check. Without a name, it checks all songs; `npm test` does so, too. A message looks like this:

```
songs/1-01-hot-cross-buns.abc:17:19: Bar 4: A4 is too high: world 1 goes from C4 to G4 (C4 is the middle C).
```

First come the line and the column in the file, then the bar. Bars are counted as they are written, without the repeats; an upbeat is bar 0. If the text itself has a mistake, only the first one is told.

### What each world allows

| | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Hands | Right | Left | In turns, never together | Both, one of them simple \* | Both |
| Keys | C4–G4 | G2–A3 | G2–D5 | G2–D5 | E2–A5 |
| Meters | 4/4, 3/4 | 4/4, 3/4 | and 2/4 | and 6/8 | and 3/8 |
| Notes and rests | Whole, half, dotted half, quarter | The same | and eighths, dotted quarters | The same | and sixteenths, dotted eighths |
| Black keys | None | None | F♯, B♭ | F♯, B♭, G♯ | All |
| Signs at the clef | None | Up to 1♭ | Up to 1♯ or 1♭ | Up to 1♯ or 1♭ | Up to 3 |
| Repeat signs | No | Yes | Yes | Yes | Yes |
| Upbeats | No | No | Yes | Yes | Yes |
| Ties | No | No | No | Yes | Yes |
| Syncopes | No | No | No | No | Yes |
| Beats a minute | 80–120 | 80–120 | 80–120 | 40–150 | 40–150 |
| Keys for one hand at once | 1 | 1 | 1 | 3 | 4 |

\* In each bar, one of the hands strikes only on the beats.

* C4 is the middle C. A rest for a whole bar is always allowed.
* The slow tempo is below that of the song, but at least half of it.
* A phrase has two to four bars. With an upbeat, one may be longer, and another one shorter by as much.
* Two bars must fit next to each other on a phone, with the smallest notes.
* The table comes from [DESIGN.md](../DESIGN.md#6-the-five-worlds), section 6. What it leaves open is our judgement; `tools/songs/worlds.ts` says where.

### Fingers which a child can play

* **Each note which is struck has a finger.**
* **In world 1, the hand never moves:** C 1, D 2, E 3, F 4, G 5.
* **Together,** each finger has one key, no fingers cross, and they are not too far apart. That also counts for a key which is still held.
* **One after the other,** the same distances count, unless the hand has time to move. The thumb may pass under the second, third and fourth finger, or they over it, from world 3 on.

The most keys from one finger to the other, black ones counted; 12 are an octave:

| Fingers | 1-2 | 1-3 | 1-4 | 1-5 | 2-3 | 2-4 | 2-5 | 3-4 | 3-5 | 4-5 |
|---|---|---|---|---|---|---|---|---|---|---|
| Worlds 1–4 | 6 | 7 | 9 | 9 | 3 | 4 | 6 | 2 | 4 | 3 |
| World 5 | 7 | 9 | 11 | 11 | 3 | 5 | 7 | 3 | 5 | 3 |
| The thumb passes, worlds 3–4 | 3 | 2 | 2 | | | | | | | |
| The thumb passes, world 5 | 3 | 3 | 2 | | | | | | | |

The hand **moves** if a finger goes to another key, if two fingers follow each other on the same key, or if the distance is larger than in the table. From strike to strike, at the tempo of the song, it needs 0.5 seconds in worlds 2 and 3, 0.35 in world 4 and 0.25 in world 5, and twice as long for more than an octave. A quarter note at 100 beats a minute takes 0.6 seconds.

Where the numbers come from: the distances are those which Parncutt and others (1997) give for adults, made smaller by the size of the hands of children, which Boyle, Boyle and Booker (2015) measured: the smallest hand for worlds 1 to 4, a middle one of eight to ten years for world 5. The times are our judgement. **All are estimates**, so try the fingers on a real piano. [docs/REFERENCES.md](../docs/REFERENCES.md#writing-the-songs) has the works.

### Exceptions

A few songs need what their world does not have. Then do not change the rule, but say so at the top of the song, with the word in brackets at the end of the message, the bar, and the reason:

```
%%piano-fox:exception span bar 6: The lower C may be left early, as the pause follows.
%%piano-fox:exception tempo: A lullaby must not be faster.
```

* One line for each bar. Without a bar, it is for what concerns the song as a whole, such as the meter and the tempo.
* An exception which is not needed is an error, so none is forgotten when the song changes.
* There are none for the range, the rights, a missing finger, the hands and clefs, the size on the phone, and the name of the file.

## What we do not use

Triplets, grace notes, `>` and `<` for dotted notes, trills, words below the notes, chord symbols and other text, two voices in one hand, and a new key, meter or clef within a song. The game refuses them. If a song really needs one, `src/music/abc.ts` has to learn it first.

The meaning of all signs is in the [ABC standard 2.1](https://abcnotation.com/wiki/abc:standard:v2.1).
