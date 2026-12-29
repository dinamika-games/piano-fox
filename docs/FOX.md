# The fox

How the fox of the game is made, and how a game shows it. To look at it: `npm run dev`, then `fox.html`.

* **The look** is `dev/fox.png`, chosen on 2026-12-28.
* **The game shows sprites**: pictures painted beforehand, drawn on a 2D canvas. It renders nothing in 3D.
* **The movements** follow measurements of dogs, cats and foxes [as far as there are any](#the-movements).
* **The 3D model** `dev/piano-fox-rigged.blend` is a tool of development. The movements in it are of unknown origin and not in the game.
* Nothing in `dev/` gets into the built page; a test checks it.

## From the painting to the sprite

The model has plain colours, balls for paws and other proportions than the painting. A filter which paints it over in watercolour would give another, plainer fox, and would have to invent each brush stroke anew for every picture. So we go the other way round, and **move the painting itself**:

1. `tools/fox/clean.py` takes the stray red and yellow pixels away from the edge.
2. `tools/fox/layers.py` cuts the painting into 11 parts (tail, body, head, two pairs of legs, …). What was hidden behind another part is painted: the colour spreads from what is visible beside it, with the grain of the same paper, and the outline goes on in ink of uneven width.
3. `tools/fox/movements.py` says for each picture where the paws are, and how the body, back, neck, head, ears, scarf and tail turn. The run reads the measured strides from `tools/fox/gallop.py`.
4. `tools/fox/puppet.py` bends the parts accordingly. It has the bones of the model, and one more which bends the back. The legs are bent so that the paws get to their places; if a paw on the ground is out of reach, the body comes down. The tail takes over 0.6 of the turns, as the painted one is thick and would fold.
5. `tools/fox/face.py` paints the other faces: eyes half closed, closed and laughing, and the mouth open as far as needed. The lid is a wash of the orange beside it; the jaw is cut out along the painted mouth and turned down.
6. `tools/fox/make.py` packs the pictures, and writes what the game needs to know.

Movements are written as numbers, not made by hand in Blender, so anybody can repeat and change them. `tools/fox/poses.py` still reads an action from the skeleton of the 3D model, to try one out.

The ideas behind step 4 are by Magnenat-Thalmann et al. (1988) and Gleicher (1998), see [REFERENCES.md](REFERENCES.md#the-movements-of-the-fox).

### How to run it

Python with the packages of `tools/fox/requirements.txt`. The files in `dev/` are in Git LFS.

```shell
python -m venv ~/fox-venv && ~/fox-venv/bin/pip install -r tools/fox/requirements.txt

# All sprites, and the icons.
~/fox-venv/bin/python tools/fox/make.py stand breathe run jump dig
~/fox-venv/bin/python tools/fox/stills.py listen detective wobble stumble cheer yawn
~/fox-venv/bin/python tools/fox/icons.py

# Do the movements keep to the measurements, and do the paws stand still? Takes a second.
~/fox-venv/bin/python tools/fox/check_movements.py
```

**Try out elsewhere first**: `--out tools/fox/trials`, which git ignores. Without it, the sprites go to `public/fox/`, and thus into the game, and each version stays in the storage of Git LFS for good. `fox.html?sprite=NAME` shows any sprite in `public/fox/`.

Blender is needed **only** to try out an action of the 3D model, or of another one with the same bones (`--model`):

```shell
~/fox-venv/bin/python tools/fox/make.py walk --action Walk --every 2 --loop --beats 2 \
    --blender ~/blender-portable/blender --out tools/fox/trials
```

We tried it with the portable [Blender 4.5.18 LTS](https://download.blender.org/release/Blender4.5/), which needs no installation. Blender 5 (on Ubuntu, `sudo apt install blender`) is **not tried**. We expect it to work: Blender 5.0 removed the old way to read the curves of an action, but `poses.py` only plays the action and looks where the bones are.

### What a movement has to keep to

* The names of the bones of the 3D model stay as they are. Only turns in the plane of the picture count, as seen from the side: a head turned towards us, or a leg spread sideways, does not show.
* The fox stays in its place, as the game moves it. Up and down is in the pictures, also in a jump.
* A leg which would have to be longer than the painted one is stretched as far as it goes. The legs have three bones: down to the hock or wrist, down to the paw, and the paw.
* What does not go round begins and ends with the painting itself.

## The painted poses

On 2026-12-28, 12 poses came as single pictures, `dev/pictures/fox-*.png`. A single picture cannot be moved joint by joint. So `tools/fox/stills.py` takes the whole of it, and the game squashes, lifts and tilts it a little while it draws. The standing fox goes down to 0.84 of its height, and what comes up again is the pose. So there are never two foxes to be seen, and a pose costs 57 kB instead of 500.

Each pose is brought to the size and place of `dev/fox.png`: we compared head, tail and scarf, and enlarged by 0.95 to 1.05. The fur can be recoloured as before. The magnifying glass, the little lines and the yellow flashes stay.

| Sprite | What we did | Why |
|---|---|---|
| `listen`, `detective` | New. Held as long as the game likes, breathing | We had nothing like it |
| `wobble` | New: on one leg, to and fro, less and less. *Stepping stones* shows it at a wrong tone, instead of `stumble` | It is what the game tells: the fox nearly slips from the stone. It smiles, so it does not scold, and it covers less |
| `cheer` | Theirs, in two leaps, instead of ours | It laughs with the whole face; ours was up on its hind legs with a small mouth |
| `yawn` | Theirs, sitting, instead of ours | The mouth is wide open, to be seen at 60 pixels. It sits down first, and `listen` is the picture before and after it |
| `stumble` | Both: our first five pictures, in which the paw steps into nothing, then theirs | Our fox went down with its eyes closed; theirs is startled. The paws fit together |
| `dig` | Ours stays | Ours digs with both paws and looks into the hole. Theirs looks ahead, and is only one moment of it |
| `stand`, `run`, `jump` | Ours stay; `fox-stand`, `-run-1`, `-run-2`, `-jump` and `-land` are not in the game | The run and the jump follow measurements, and need all their pictures |

To hold a pose: `fox.act("listen", true)`, and `fox.rest()` when it is over. It then gets up, and `rest` returns how long that takes. A jump may also come at once; then it goes from the pose straight into the crouch.

## The movements

Nobody seems to have published measured strides of foxes, nor how dogs or foxes move when they dig. We looked for free motion capture of dogs, too, and took none: that of [AI4Animation](https://github.com/sebastianstarke/AI4Animation) and [DigiDogs](https://cvssp.org/data/DigiDogs) is for non-commercial use only, [3DDogs](https://cvssp.org/data/3DDogs/) has only walk and trot, and for [DogMo](https://arxiv.org/abs/2510.24117) we found no license. So the movements are built from numbers and curves in papers. All works are in [REFERENCES.md](REFERENCES.md#the-movements-of-the-fox).

| Movement | From measurements | Adapted to this fox | Made up |
|---|---|---|---|
| **run**: 1 beat, 2 strides, goes round | Dogs in a rotary gallop (Catavitello et al., 2015): the order of the paws, when each lands and how long it stays, the way of the paws and how they tilt while they swing. That the back bends and stretches once in a stride (Schilling and Carrier, 2010) | The paws reach less far, as the legs are short: 0.78 heights of the fox for each stride. The middle of the way is moved, so that the legs reach the ground. Both legs of a pair use the curves of one | How much the back bends, the body nods and bobs; head, ears, scarf, tail |
| **jump**: 1 beat | The back: 38° up at the take-off, level after 55% of the flight, 37° down at the landing; a flight of 0.45 s (Miró et al., 2020). The forepaws leave first, then the hind paws with a stretched hock (Inkilä et al., 2025). Foxes, too, come down on the forepaws when they pounce | 30° up and 25° down, as the head is large. The body flies on a parabola, but rises only 0.3 heights of the fox: foxes pounce 50 to 60 cm high (Yuk et al., 2024), more than their own height. The game can lift it `higher` | The crouching before and after it, how the legs are drawn up |
| **stumble**: 2 beats. The first fifth is ours, then a painted pose | Only the beginning: a paw steps into nothing and is lifted out quickly (Gorassini et al., 1994), with the leg bent more than usual (Forssberg, 1979) | Both studied the hind legs of cats; ours is a forepaw. All is slower, to be seen | The rest: startled, and up again |
| **dig**: 3.5 beats, 10 strokes | Nothing. Foxes dig with the forepaws, that is all we found | | Everything else: the strokes in turn, their rate of 2 for each beat and paw, the pose |
| **cheer**: 2 beats | Nothing | | All of it: a painted pose, in two leaps |
| **yawn**: 4.4 beats | The mouth is open for 1.4 to 1.9 s in dogs of 5 to 9 kg; then it closes faster than it opened (Gallup et al., 2020) | The mouth is open for 2.4 beats: 1.8 s at 80 beats a minute | That it sits down first. The face is painted, and only stretched a little |
| **breathe**: 8 beats, goes round | Dogs at rest breathe about 19 times a minute (Rishniw et al., 2012) | One breath in 4 beats: 20 a minute at 80 beats, 12 to 30 between 50 and 120. The chest widens more than in nature, as nobody would see it at 60 pixels | The blink, the course of the breath |

"Measured" means the times and the course of a movement. This fox has other proportions than any animal, so its angles cannot be those of a dog.

**What is only as good as our reading:** the curves of the gallop are traced from printed figures. They tell how much an angle changes, but not from where; that we took from a stick figure of one dog, to several degrees.

**Two strides for each beat.** The retrievers took 2.6 strides a second, and lighter animals take quicker ones (Heglund and Taylor, 1988): by their rule, a fox of 6 kg about 3.3. With two strides, ours takes 1.7 at 50 beats a minute, 2.7 at 80 and 4 at 120. One stride would be slow motion, three a blur. Both strides are the same 12 pictures.

**What hangs on the fox** (ears, scarf, tail) follows by a damped spring, a little late. The tail does not steer: in canids, it hardly does (Rottier et al., 2022).

### In a game

* **Run:** the ground has to go by at `travel` heights of the fox for each round, 1.553 for each beat; else the paws slide. The round begins when the first forepaw lands.
* **Jump:** `jumpAt` stretches only the flight, so that the forepaws touch the ground exactly at `landing`. The fox crouches for the last 0.24 beats before `takeOff`, and needs 0.2 beats after the landing. So from quarter note to quarter note, there are 0.56 beats for the flight, and 1.56 for a half note. A long jump should also be `higher`, e.g., by 0.3.
* **Eighths, and a jump on a clap:** there is no time to crouch. Show the jump only from `takeOff` to `landing`, and the run before and after it. `fox.follow` does so with its leaps, see [GAMES.md](GAMES.md#hurdles).
* **From a jump into the run:** begin the run at the landing. Both have the first forepaw on the ground then.
* **Dig:** the moments `digging` and `rising` tell when the paws are in the earth. The earth itself is up to the game.

```ts
const { frame, lift } = jumpAt(jump.sprite, now, { takeOff, landing, higher: 0.3, secondsPerBeat, still: wantsLessMotion() });
drawFox(context, jump, frame, [x, ground - lift * height], height);
```

## The format

For each movement, there is `public/fox/NAME.json`, and one picture for each size. `src/game/sprite.ts` reads and checks it.

| Field | Meaning |
|---|---|
| `loop` | It goes round. The first picture then follows the last one |
| `beats` | How many beats one round lasts, so the paws keep to the music at any tempo |
| `still` | The picture for people who asked their device for less motion |
| `moments` | With which picture something begins: `takeOff` and `landing` of the jump, `digging` and `rising`; `held` and `leaves`, between which a pose may stay as long as one likes |
| `travel` | How far the ground goes by in one round, in heights of the standing fox. Only for the run |
| `frames[].duration` | The share of the time, compared with the other pictures |
| `frames[].paws` | Which paws touch the ground, and where, counted from the anchor to the right and down; 1 is the height of the standing fox. None: it is in the air, or it is a painted pose, of which we do not tell it |
| `frames[].shape` | Only for the painted poses: how high the picture is squashed or stretched (1: not at all; it gets wider by half as much as it gets lower), how much it is lifted, in heights of the fox, and how many degrees it is tilted around the anchor, clockwise |
| `sheets[].height` | How many pixels high the standing fox is in this picture |
| `sheets[].frames` | For each frame: x, y, width and height in the picture, and the anchor in it. A picture which is shown several times is there only once |

**The anchor** is on the ground, in the middle between the paws of the standing fox. It is the same place in all movements, so they follow each other without a jump.

```ts
const fox = await loadFox("stand", height * devicePixelRatio);
const frame = frameAt(fox.sprite, seconds, { secondsPerBeat, still: wantsLessMotion() });
drawFox(context, fox, frame, [x, ground], height);
```

### The colours of the fox

Each child chooses the fur and the scarf of its fox ([SESSIONS.md](SESSIONS.md)): 5 × 5 = 25 foxes, from `src/game/coat.ts`. They need no further files. When a picture is loaded, the orange and the blue are told from all other colours, and exchanged. The shades of the wash stay, and so do the ink, the cream, the paws, the open mouth and the magnifying glass. It works for the painted poses as for all others.

| | Lightness (CIELAB) | Sign |
|---|---|---|
| Fur: orange (as painted), gold, silver, brown, night | 62, 83, 87, 48, 37 | |
| Scarf: blue (as painted), red, yellow, green, pink | 35, 38, 84, 69, 69 | drop, heart, sun, leaf, flower |

* **For whoever sees colours differently:** we computed how the colours look without one kind of cones, with the numbers of [Machado et al. (2009)](REFERENCES.md#the-colours-of-the-fox). Any two furs, and any two scarves, are then still at least 20 apart in CIELAB, where one can just see about 2; a test checks it. The nearest are orange and gold without the green cones, 21. Violet instead of pink was too near to blue, 8.
* **Not by colour alone:** where one chooses a fox, each scarf has its sign. Without any colours, gold and silver look nearly the same, and some of the scarves, too; then the sign tells them. The first five children get five furs and five signs by themselves.
* **Looked at:** all poses and movements in silver, night, gold and brown, each with another scarf. All can be recoloured well. What is left: the rim of the magnifying glass takes on a little of the fur, and the tips of the ears keep some red-brown in the small pictures. On the night fur, closed eyes are harder to see than on the others, so we made it lighter than it was at first.
* **What it costs:** in Chrome on a busy computer (load 8), a large picture took 0.15 to 0.3 s more to load than the painted one; a small one has a quarter of the pixels. A game loads five to eight. On the Galaxy A15 it is not measured. The painted fox costs nothing more.

### Sizes

* **412 and 206 pixels** high. The game loads the one which is sharp enough: the small one up to 237 pixels of the screen, e.g., 180 CSS pixels on an ordinary computer screen or 90 on the Galaxy A15 (2.6 pixels for each CSS pixel); the large one above.
* **WebP with transparency**: Chrome, Edge, Firefox, and Safari from version 14.
* **The budget** is 3.5 MB large and 1.5 MB small. The eleven sprites take **2.1 MB large and 1.1 MB small**; a device loads only one of the two.
* In the memory, a picture takes about 0.8 MB large and 0.2 MB small, thus some 80 or 20 MB for all. So a game should load only the movements it shows.
* No side of a file is longer than 4096 pixels, as some phones cannot show more; `make.py` refuses it.

## What we checked

* **The look:** the parts put together again are off from the painting by 0.7 of 255 on average. In 0.7% of the fox, along the cuts, it is more than 25.
* **The paint keeps calm:** `tools/fox/check.py` follows places on the flank, cheek, tail and thigh through all movements, from each picture to the next. Their brightness changes by 0.8 to 2 of 255, about as much as the grain itself. What is left comes from making the pictures smaller and from WebP.
* **The movements:** `tools/fox/check_movements.py` finds no paw sliding by more than 0.01% of the height, and none below the ground. The run lands and lifts its paws as the dogs do, to 0.2% of the stride. In the dig, the wrists bend sharply, down to 34 degrees.
* **By eye:** each picture at 330 pixels, the worst ones larger. `tools/fox/preview.py DIRECTORY` makes films of all movements.
* **In the browser:** the built page in Chrome on the computer, at 60, 110 and 180 pixels. Not yet seen: the Galaxy A15, Firefox and Safari. Nobody has yet played the fox in a game, to music.

## Icons

`tools/fox/icons.py` makes them from the painting. Up to 48 pixels, they show only the head. `icon-192`, `icon-512` and `maskable-512` are ready for the web manifest, which comes with the offline use (step 2); `touch-180` is for Apple devices.
