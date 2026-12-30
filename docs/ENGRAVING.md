# Drawing the notes

The staff is the landscape of the game, so the notes must be engraved as in a printed book, and the game must know where each note is.
**Decided on 2026-12-28: we draw with [abcjs](https://github.com/paulrosen/abcjs) 6.7.3**, not with [VexFlow](https://github.com/vexflow/vexflow).

`npm run dev`, then `/notes.html`, shows the songs in `songs/`, and made-up music with all that the fifty songs need, in any size. Touch a note to colour, hide and move it. *Show it as in the game* fills the screen as a game will: see [On each screen](#on-each-screen).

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

1. `src/music/notation.ts` writes the text for abcjs from the song which we have read: the chosen bars on each line, with or without fingers, or only the rhythm. It remembers where each note is in this text. It needs no browser.
2. `Staff` in `src/music/staff.ts` lets abcjs draw it at a given width and size, and finds each note again by the characters (`startChar`, `endChar`).

```ts
const staff = new Staff(element, song.written);
const lines = linesOf(song.written, [0], 2); // the first phrase, with at most two bars on a line
const { notes, barLines, staves, tooWide } = staff.draw({ lines, fingers: true, width: 870, lineDistance: 12 });
const { x, y } = notes.get(note.places[0].from)!; // the middle of the head: here lands the fox
staff.mark(note, "played");                       // a CSS class, for colour or snow
staff.move(note, 0, -1);                          // up by one line distance
```

* **All places are in CSS pixels from the upper left corner of the picture.** Inside the SVG, one unit is one pixel too, so the landscape can be drawn into it. On the screen, add `svg.getBoundingClientRect()`.
* **A note with a tie has several heads,** one for each of its `places`. `mark` and `move` change all.
* **Drawing again,** e.g., after the phone was turned, makes new elements. Marks and moves are kept, but whoever holds an element or a place must ask `staff.music` again.
* **`tooWide`** says that the music needed more than the width. abcjs then makes it wider, it never breaks a line by itself. Choose fewer bars or a smaller size.
* A phrase which is played twice is drawn once: both have the same places.
* **`meter: false`** leaves out the meter, for a line which is not the first of the song.
* **`rhythm: "right"`** draws only the rhythm of that hand, for the clapping games: one line, all stems up, a chord as one head, no fingers, signs or dynamics. Rests, dots, ties, beams, repeats and the meter are there. `mark`, `move` and the places work as with pitch. `Sheet` draws its line, the bar lines and the stems thicker than engraved (`sheet.css`), as a single thin line is easily lost beside the bold notes.

The games do not use `Staff` by themselves, but a `Sheet` (`src/music/sheet.ts`), which arranges it on the screen.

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
| The fingers of the left hand and those of the right hand on the line below may touch | Several lines of both hands in one `Staff` | None in the game: `Sheet` draws each line by itself, and leaves the room which its fingers need |
| An accent goes through the finger number above the same chord | 5-10, last bar of the first phrase | Small |
| Many fingers of a chord make a high pile | Worlds 4 and 5 | The fingers can be left out |
| Beams, ties and slurs belong to no single note: they stay when a note is hidden | Snowed tracks | Its pieces are written without beams and slurs, and the snow covers the ties |

## On each screen

`planScreen` and `planLayout` in `src/music/layout.ts` decide, without a browser, how large the notes are, how many lines there are and which bars stand on each. `Sheet` draws it.

```ts
const sheet = new Sheet(element, song, { phrases: [0, 1], fingers: true }); // played without a stop
const { turn, device, music } = planScreen(width, height); // without the notch and the bars of the browser
if (!turn) sheet.fit(device, music.width, music.height);   // again when the window changes
sheet.mark(note, "played");
sheet.goTo(phrase, note.start); // when it was struck; also to go back after a mistake
sheet.placeOf(nextNote);        // here lands the fox
```

On a high note, the fox would cover the finger above it. So `liftOf` in `staff.ts` puts all fingers of the right hand in that line higher, but only into the room which the line has above anyway: no note gets smaller. Under a fermata or a bracket they stay where they are, and also on a phone sideways with two staffs above the keys, where there is no such room (`tight`).

### How small may the notes be?

**The lines are at least 12 CSS pixels apart**, so the staff is at least 48 high. If the music does not fit, there are fewer bars; then the fingers go, then the room for the fox. The notes never become smaller.

* On the Galaxy A15, 12 pixels are about 2.2 mm: its [screen](https://www.gsmarena.com/samsung_galaxy_a15-12637.php) has 1080 dots at about 396 to the inch, so it is 69 mm wide, for about 385 CSS pixels.
* **The eye:** below about 0.2° for the height of an "x", adults read slower and slower (Legge and Bigelow, 2011). From 60 cm, that is 2.1 mm. We take the distance of the lines for the "x", since that is the height of a note head. This is our analogy: the study is about letters, not notes.
* **Print:** orchestras want staffs of 8.5 mm, which is 2.1 mm from line to line, and accept nothing below 7 mm (MOLA, 2006). That is for adults who play well.
* **A web page cannot know its real size.** By its definition a CSS pixel looks equally large from the usual distance of each device ([CSS Values 4](https://www.w3.org/TR/css-values-4/#reference-pixel)), but a phone on the music stand is farther away than in the hand. We reckon with about 0.16 mm for the smallest pixels, on some phones: there, 12 pixels make a staff of 7.5 mm. On tablets a pixel has about 0.19 mm, and on computers 0.2 to 0.28 mm.
* Children read larger print, so from 15 pixels on we rather show more bars, and below 15 we give up a bar for larger notes. 24 pixels are the most. We found no study on the size of notes for children: these two numbers are our judgement.

### What is where

All sizes and arrangements are tried, and `worthOf` gives points for them. What counts, from the most important: seeing the next line in time, large notes, phrases which are not broken, more than one bar on a line.

| | One hand | Both hands |
|---|---|---|
| Computer, tablet sideways | Up to 2 lines | 1 line, or 2 next to each other |
| Tablet upright | Up to 4 lines | Up to 3 lines |
| Phone sideways | A phrase, and the next one below it if there is room; or 2 lines next to each other | 1 line, or 2 next to each other |
| Phone upright | Please turn it. A rhythm: up to 4 lines. *The run* (`GameKind.upright`): a phrase over several lines | Please turn it |

* A bar of 48 pixels at the top is for the buttons and the tone heard last. The hands get a sixth of the height at the bottom, on a phone nothing.
* Above each staff there are four distances of lines for the fox, or more if fingers or high notes need it.
* A phrase may also be broken before its first or second ending.
* How much space the music needs is **estimated** before it is drawn, from what we measured. The estimate leaves more room than abcjs would.

### Turning over

**No line ever moves.** When the first note of a line is struck, the line before it is exchanged for the next one to come, as when half a page is turned. So with two places, one reads above, below, above, and always sees the line which follows. A repeat which is still on the screen is read again where it stands.

* Pianists look about a second ahead when sight-reading, amateurs about two notes (Furneaux and Land, 1999). When the first note of the new line sounds, they have left the old one.
* Replacing worked better than scrolling in the experiment of Bell et al. (2005), with a digital music stand.
* The next line is drawn ahead of time, so that turning takes no time while the fox runs.
* After a mistake, `goTo` with the start of the phrase shows it at the same places as before.
* The place is kept as phrase and beat, not as a line. So all stays when the phone is turned, although the lines are other ones then.
* The page has the height `100svh`, which already leaves out the bars of the browser. So nothing is drawn anew when they go away. The insets of the notch are its padding.

**Where it does not work: `ahead` is false.** For both hands on a phone there is often room for one line only. Then the next one appears when its first note should already sound. In a single phrase this happens only when it is dense (world 5). In the concert it happens at the end of each line. There the next line comes early (`Stage.turnEarly`): half a beat after the last note of the line has begun, or after half of that note if it is short. So one sees it a little ahead, but loses the end of the old line. **Whether that is enough, only a child or a player at the phone can tell.** Otherwise the music has to wait there, or the concert is not offered on a phone.

**In world 5, some bars are too high for a phone** with the bars of the browser (810 × 330): then the meadow goes, and as a last resort the lines are less than 12 pixels apart, but at least 9 (`LEAST`); `tooLarge` stays true. By our estimate, this happens in the concerts of 5-02 and 5-04, and in 5-05, 5-06, 5-07 and 5-10; the smallest is 10.3 pixels. In 5-10, the keys on the screen may still cover the lowest stems.

## What was checked

On a computer, in headless Chrome 159, with the six made-up examples of `src/notes/examples.ts` (326 notes), in three sizes: whole phrases at 1350 pixels, two bars at 870 and one bar at 380.

* We looked at large pictures of all: clefs, both staffs, 4/4, 3/4, 2/4 and 6/8, upbeats, rests, dots, ties, slurs, beams down to sixteenths, accidentals, key signatures, chords with seconds, repeats with endings, fingers, dynamics. The faults are those above.
* Each of the 326 notes had a head of its own, which was really at the place told. Its height was at most 0.03 pixels off the line or space where its letter belongs. Notes struck together stood below each other within 0.5 pixels, apart from seconds.
* In the built page, with touches, at 892 × 412 and turned to 412 × 892: colour, hiding and moving stay after drawing again.
* **Content Security Policy:** the built page reports nothing. abcjs adds a `<style>` and a `style` attribute, which need our `style-src 'unsafe-inline'`. Without that, Chrome complains in its console, but two pictures which we compared were the same to the pixel.
* Drawing one phrase took 20 to 40 ms, the first time about 120, on a busy computer (load of 22). That is fine when the phone is turned, but not for each step of an animation: animate with `mark`, `move` and CSS.

`npm test` checks without a browser that abcjs understands our text without a warning, and finds each note with its key, length and accidental.

**The layout**, in the built page in headless Chrome 159, at 854 × 385, 854 × 330, 385 × 854, 1280 × 800, 800 × 1280 and 1920 × 1080:

* The six examples from the first to the last note, with fingers: no line reached out of its area or into another one, also with a made-up notch of 44 pixels at both sides. At 330 pixels, both hands fit only without fingers.
* Of 382 lines with one to all bars of the examples, with and without fingers or as a rhythm, none needed more than estimated, in any direction.
* The phone turned upright and back in the middle of a phrase: marks and place stay. Going on took at most 50 ms where a line was not yet drawn, else a few.
* We looked at pictures of all examples, and of the rhythm of four of them.

**Not checked:** Firefox, Safari, and the real Galaxy A15. Above all, whether a child reads 12 pixels from the music stand.
