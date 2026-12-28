# Drawing the notes

The staff is the landscape of the game, so the notes must be engraved as in a printed book, and the game must know where each note is.
**Decided on 2026-12-28: we draw with [abcjs](https://github.com/paulrosen/abcjs) 6.7.3**, not with [VexFlow](https://github.com/vexflow/vexflow).

`npm run dev`, then `/notes.html`, shows made-up music with all that the fifty songs need, in any size. Touch a note to colour, hide and move it.

## Why abcjs

| | abcjs 6.7.3 | VexFlow 5.12.0 |
|---|---|---|
| What it is | Draws a whole piece from ABC notation, the format of our songs | A box of parts: staffs, notes, beams, ties. We would arrange them |
| Engraving | Correct in all our examples but for the faults [below](#the-faults-which-remain) | Finer signs (the font Bravura), and accidentals never touch. In our short trial, fingers, dynamics and slurs ran into stems and notes, as avoiding that is left to us |
| Spacing, hands aligned, beams, endings, crescendo | Done | Spacing and beams are done; line widths, rests in the middle of a bar, endings and all heights are ours |
| A single note | A path of its own for each head, accidental and dot; its box is exact | A group of its own for each head, but a letter of a font, so its box is that of the font. The position has to come from VexFlow |
| Code of ours | About 390 lines with the comments, for all of the below | 40 dense lines for a trial with the faults above; for the same result clearly more, and all engraving rules would be ours |
| Download (minified, gzip) | 153 kB; 132 kB without its sound, through an import which it does not document | 487 kB with Bravura inside; 190 kB without a font |
| License | MIT, no font needed | MIT; Bravura has the SIL Open Font License |
| Upkeep | Since 2009, mostly one person; 5 releases in 2026, the last on 2026-11-18; 280 open issues and pull requests | Several people; many releases in the last weeks of 2026, the last on 2026-12-17; 2 open |

VexFlow would look a little finer. abcjs gives correct notes for much less code of our own, in the format we have.
The games know only `src/music/staff.ts`, so a change would not touch them. The strongest reasons for one would be that abcjs is no longer kept up, or that world 5 needs what it cannot do.

## How it works

1. `src/music/notation.ts` writes the text for abcjs from the song which we have read: the chosen phrases, each on a line of its own or broken after some bars, with or without fingers. It remembers where each note is in this text. It needs no browser.
2. `Staff` in `src/music/staff.ts` lets abcjs draw it at a given width and size, and finds each note again by the characters (`startChar`, `endChar`).

```ts
const staff = new Staff(element, song.written);
const { notes, barLines, staves, tooWide } = staff.draw({ phrases: [0], fingers: true, width: 870, lineDistance: 10 });
const { x, y } = notes.get(note.places[0].from)!; // the middle of the head: here lands the fox
staff.mark(note, "played");                       // a CSS class, for colour or snow
staff.move(note, 0, -1);                          // up by one line distance
```

* **All places are in CSS pixels from the upper left corner of the picture.** Inside the SVG, one unit is one pixel too, so the landscape can be drawn into it. On the screen, add `svg.getBoundingClientRect()`.
* **A note with a tie has several heads,** one for each of its `places`. `mark` and `move` change all.
* **Drawing again,** e.g., after the phone was turned, makes new elements. Marks and moves are kept, but whoever holds an element or a place must ask `staff.music` again.
* **`tooWide`** says that the music needed more than the width. abcjs then makes it wider, it never breaks a line by itself. Choose fewer bars or a smaller size.
* A phrase which is played twice is drawn once: both have the same places.

What we write differently for abcjs:

* A rest of a bar as `z` with its length. `Z` is drawn as a rest of several bars with a "1" above, and in 3/4 it moved the bar lines of the two hands apart.
* The fingers of the left hand as text below the staff, as abcjs puts all fingers above.
* An invisible bar line after the second ending, or its bracket goes on over the next phrases.

## The faults which remain

| Fault | Where | How bad |
|---|---|---|
| All ties of a chord bend to the same side; in print, the upper ones bend up and the lower ones down | Worlds 4 and 5 | Small. Could be turned over in `staff.ts` |
| Two accidentals of a chord touch if one is a natural and the notes are a third apart (`[_e=g]`) | World 5, rare | Small, legible |
| A tie touches the dot of its note | Worlds 4 and 5 | Small |
| A sixteenth rest stands close to the next rest, and dense bars are tight at the smallest possible width | World 5 | Give them more width: two bars in a line |
| Stems below a beam are thinner than others, and ledger lines are thin | Everywhere | Hardly seen. To be checked on the phone |
| The fingers of the left hand and those of the right hand on the line below may touch | Several lines of both hands | **To be solved with the sizes of the staff** (next task): `%%staffsep` of ABC sets a least distance between the staffs, but does not look at the fingers |
| Many fingers of a chord make a high pile | Worlds 4 and 5 | The fingers can be left out |
| Beams, ties and slurs belong to no single note: they stay when a note is hidden | Snowed tracks | The snow has to cover them |

## What was checked

On a computer, in headless Chrome 159, with the six made-up examples of `src/notes/examples.ts` (326 notes), in three sizes: whole phrases at 1350 pixels, two bars at 870 and one bar at 380.

* We looked at large pictures of all: clefs, both staffs, 4/4, 3/4, 2/4 and 6/8, upbeats, rests, dots, ties, slurs, beams down to sixteenths, accidentals, key signatures, chords with seconds, repeats with endings, fingers, dynamics. The faults are those above.
* Each of the 326 notes had a head of its own, which was really at the place told. Its height was at most 0.03 pixels off the line or space where its letter belongs. Notes struck together stood below each other within 0.5 pixels, apart from seconds.
* In the built page, with touches, at 892 × 412 and turned to 412 × 892: colour, hiding and moving stay after drawing again.
* **Content Security Policy:** the built page reports nothing. abcjs adds a `<style>` and a `style` attribute, which need our `style-src 'unsafe-inline'`. Without that, Chrome complains in its console, but two pictures which we compared were the same to the pixel.
* Drawing one phrase took 20 to 40 ms, the first time about 120, on a busy computer (load of 22). That is fine when the phone is turned, but not for each step of an animation: animate with `mark`, `move` and CSS.

`npm test` checks without a browser that abcjs understands our text without a warning, and finds each note with its key, length and accidental.

**Not checked:** Firefox, Safari, and the real Galaxy A15.
