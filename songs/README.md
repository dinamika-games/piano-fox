# How to write a song

Each song of Piano Fox is one text file in this directory, e.g., `1-01-hot-cross-buns.abc`: the world, the level, and the title.
You need to know music, but no programming. The file is in [ABC notation](https://abcnotation.com/learn), so other ABC programs can open it too: paste it into an [online editor](https://editor.drawthedots.com/) to see and hear it.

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
[V:RH] !1!D | !p! !2!G2 !4!B/!3!A/ | [!1!G!3!B]2-[GB] | !4!^c !5!d/ z/ !4!=c | !3!B2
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

**The rights.** We may use a melody if all who wrote it died over 70 years ago, or if it is traditional and an old edition shows it. The arrangement has to be your own: never copy one from a newer book or website, not even an "easy" one. Whoever adds a song here gives it to the public under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

## The phrases

**Each line of music is one phrase** (two to four bars), which the child learns and repeats as a whole.

* The line begins with the hand: `[V:RH]` or `[V:LH]`.
* With two hands, each phrase has two lines, first the right hand, then the left one. Both must have the same bar lines and the same length. The hand which does not play has rests.
* A line may begin and end in the middle of a bar, for songs with an upbeat: the end of the first phrase and the upbeat of the second one make a full bar.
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
* **Dynamics** stand before the note: `!pp! !p! !mp! !mf! !f! !ff! !sfz!`. `!<(!` begins a crescendo and `!<)!` ends it; `!>(!` and `!>)!` do the same for a decrescendo. Also `!>!` (accent), `!tenuto!` and `!fermata!`. The game shows them, but does not judge them.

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

## What we do not use

Triplets, grace notes, `>` and `<` for dotted notes, trills, words below the notes, chord symbols and other text, two voices in one hand, and a new key, meter or clef within a song. The game refuses them. If a song really needs one, `src/music/abc.ts` has to learn it first.

The meaning of all signs is in the [ABC standard 2.1](https://abcnotation.com/wiki/abc:standard:v2.1).
