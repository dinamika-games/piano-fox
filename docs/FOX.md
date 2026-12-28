# The fox

How the fox of the game is made, and how a game shows it. To look at it: `npm run dev`, then `fox.html`.

* **The look** is `dev/fox.png`, chosen on 2026-12-28.
* **The game shows sprites**: pictures painted beforehand, drawn on a 2D canvas. It renders nothing in 3D.
* **The 3D model** `dev/piano-fox-rigged.blend` is a tool of development. Only its skeleton is used.
* Nothing in `dev/` gets into the built page; a test checks it.

## From the painting to the sprite

The model has plain colours, balls for paws and other proportions than the painting. A filter which paints it over in watercolour would give another, plainer fox, and would have to invent each brush stroke anew for every picture. So we go the other way round, and **move the painting itself**:

1. `tools/fox/clean.py` takes the stray red and yellow pixels away from the edge.
2. `tools/fox/layers.py` cuts the painting into 11 parts (tail, body, head, two pairs of legs, …). What was hidden behind another part is painted: the colour spreads from what is visible beside it, with the grain of the same paper, and the outline goes on in ink of uneven width.
3. `tools/fox/poses.py` runs in Blender and reads for each picture how the bones turn, seen from the side.
4. `tools/fox/puppet.py` bends the parts with these turns. The legs are bent so that the paws go where those of the model go. The tail takes over 0.6 of the turns, as the painted one is thicker and would fold.
5. `tools/fox/make.py` packs the pictures, and writes what the game needs to know.

The ideas behind step 4 are by Magnenat-Thalmann et al. (1988) and Gleicher (1998), see [REFERENCES.md](REFERENCES.md#the-movements-of-the-fox).

### How to run it

Python with the packages of `tools/fox/requirements.txt`, and Blender 4.3 or newer; we used the portable [4.5.18 LTS](https://download.blender.org/release/Blender4.5/), which needs no installation and no screen. The files in `dev/` are in Git LFS.

```shell
python -m venv ~/fox-venv && ~/fox-venv/bin/pip install -r tools/fox/requirements.txt

# The standing fox, and the icons: without Blender.
~/fox-venv/bin/python tools/fox/make.py stand
~/fox-venv/bin/python tools/fox/icons.py

# A trial of a movement, which git ignores; every second picture of the action.
~/fox-venv/bin/python tools/fox/make.py walk --action Walk --every 2 --loop --beats 2 \
    --blender ~/blender-portable/blender --out tools/fox/trials
```

Another model with the same bones can be given with `--model`. Without `--out`, the sprite goes to `public/fox/`, and thus into the game. Each version of it stays in the storage of Git LFS for good, so try out elsewhere first. `fox.html?sprite=walk` shows any sprite in `public/fox/`.

### What a movement has to keep to

* The names of the bones stay as they are. Only turns in the plane of the picture count, as seen from the side: a head turned towards us, or a leg spread sideways, does not show.
* The fox stays in its place: a movement of `Root` ahead is taken away, as the game moves the fox. Up and down stays, also in a jump.
* A leg which would have to be longer than the painted one is stretched as far as it goes. The legs have three bones: down to the hock or wrist, down to the paw, and the paw.
* The face does not move yet. Closed eyes and an open mouth have to be painted, as parts of their own.

## The format

For each movement, there is `public/fox/NAME.json`, and one picture for each size. `src/game/sprite.ts` reads and checks it.

| Field | Meaning |
|---|---|
| `loop` | It goes round. The first picture then follows the last one |
| `beats` | How many beats one round lasts, so the paws keep to the music at any tempo |
| `still` | The picture for people who asked their device for less motion |
| `frames[].duration` | The share of the time, compared with the other pictures |
| `frames[].paws` | Which paws touch the ground, and where, counted from the anchor to the right and down; 1 is the height of the standing fox. None: it is in the air |
| `sheets[].height` | How many pixels high the standing fox is in this picture |
| `sheets[].frames` | For each frame: x, y, width and height in the picture, and the anchor in it |

**The anchor** is on the ground, in the middle between the paws of the standing fox. It is the same place in all movements, so they follow each other without a jump.

```ts
const fox = await loadFox("stand", height * devicePixelRatio);
const frame = frameAt(fox.sprite, seconds, { secondsPerBeat, still: wantsLessMotion() });
drawFox(context, fox, frame, [x, ground], height);
```

**Other colours of the fur** (`src/game/coat.ts`) need no further files: when loading, the orange is told from the ink, the cream, the paws and the scarf by its colour, and exchanged.

### Sizes

* **412 and 206 pixels** high. The game loads the one which is sharp enough: the small one up to 237 pixels of the screen, e.g., 180 CSS pixels on an ordinary computer screen or 90 on the Galaxy A15 (2.6 pixels for each CSS pixel); the large one above.
* **WebP with transparency**: Chrome, Edge, Firefox, and Safari from version 14.
* **The budget**: 15 pictures of the trial took 429 kB large and 179 kB small, thus 29 and 12 kB each. For all eight movements, we reckon with 110 pictures: about 14 on average, more for the yawn, fewer for the run. That is **3.2 MB large and 1.3 MB small, 4.5 MB in the repository**; a device loads only one of the two. It should stay below 3.5 and 1.5 MB.
* In the memory, a picture takes about 0.8 MB large and 0.2 MB small, thus 85 or 22 MB for all. So a game should load only the movements it shows.
* No side of a file is longer than 4096 pixels, as some phones cannot show more; `make.py` refuses it.

## What we checked

* **The look:** the parts put together again are off from the painting by 0.7 of 255 on average. In 0.65% of the fox, along the cuts, it is more than 25.
* **The paint keeps calm:** `tools/fox/check.py` follows places on the flank, cheek, tail and thigh through the finished trial, from each picture to the next. Their brightness changes by 0.8 to 1.5 of 255. If the grain were fixed to the screen instead, with the fox moving below it, it would be 1.5 to 3.8. What is left comes from making the pictures smaller and from WebP.
* **In the browser:** the built page in a sub-directory, in Chrome on the computer, with the Content Security Policy: sprites, icon, colours, and the setting for less motion. Not yet seen: the Galaxy A15, Firefox and Safari.

## Icons

`tools/fox/icons.py` makes them from the painting. Up to 48 pixels, they show only the head. `icon-192`, `icon-512` and `maskable-512` are ready for the web manifest, which comes with the offline use (step 2); `touch-180` is for Apple devices.
