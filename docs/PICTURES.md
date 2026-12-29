# The painted things and animals

The owner of Piano Fox gave these pictures on 2026-12-28: 13 things, 7 animals, 12 poses of the fox and a sheet of it. This tells what lies where, and how a game shows a thing. The poses are in [FOX.md](FOX.md#the-painted-poses).

* **The originals** are in `dev/pictures/`, unchanged, 19 MB in Git LFS. They are not in the built page, and CI does not fetch them.
* **For the game**, `tools/things/make.py` cleans the edges, cuts away the empty border, makes them smaller, and writes `public/things/` and `src/game/things.json`. All of them together take **313 kB large or 211 kB small**; a device loads one of the two, and only the things of the open game.

## In a game

```ts
export const hurdles: GameKind = {
  rules: "clapping",
  things: ["hurdle", "hurdle-small-1"],      // loaded before the game begins
  make: (stage) => ({
    placed() {
      const point = stage.pointOf(note);     // where the paws of the fox would be
      stage.behind.replaceChildren(createThing("hurdle", point, stage.foxSize, "my-class"));
    },
  }),
};
```

* `createThing` and `placeThing` are in `src/game/things.ts`. The last measure is the height of the standing fox in CSS pixels: with `stage.foxSize`, the thing has its size beside the fox; give more or less to change it.
* **The anchor** is the place of the thing which comes to the given point: where it stands on the ground. CSS `transform` also holds it there, so `scaleX(-1)` turns an animal around, and `scale(1, 0.9)` squashes it.
* All animals look to the right, as the fox does.

| Name | Height, in heights of the fox | Anchor, if it is not the middle of the lowest edge |
|---|---|---|
| `hurdle` | 0.5 | |
| `hurdle-small` | 0.55 | Both of a pair, one behind the other |
| `hurdle-small-1`, `-2` | 0.32 | Each of the two by itself, e.g., for two eighths |
| `brook` | 0.32 | The middle of the water |
| `burrow` | 1 | The threshold of the hole. `THINGS.burrow.opening` is the hole itself: left, top, right, bottom from the anchor |
| `mouse`, `hedgehog`, `rabbit` | 0.42, 0.48, 0.7 | |
| `goose`, `hare`, `woodpecker` | 1, 1, 0.95 | The woodpecker with its trunk |
| `badger`, `bear-asleep`, `bear-grunt`, `fox-mother` | 1.25, 1.2, 1.35, 1.4 | |
| `grass` | 0.45 | |
| `splash` | 0.62 | The middle of the rings |
| `star`, `star-outline`, `paw-print` | 0.4, 0.4, 0.25 | The middle, as they are signs |
| `stone-pale` | 0.6 | See below |

The heights are our proposal, so that the animals fit together. They are in `THINGS` of `tools/things/make.py`, and nobody has judged them in a game yet.

**Behind notes, everything must be pale.** So the stone is a paler copy: its ink is a thin wash, and its grey has a little less red, as it looked pink beside the water. `pale` in `tools/things/make.py` does it, and can do it for other things. To check: `node tools/game/check.mjs contrast`.

## To make them again

```shell
~/fox-venv/bin/python tools/things/make.py      # needs tools/fox/requirements.txt, takes 15 seconds
```

The originals of the things are small: painted 80 to 390 pixels high. We never enlarge them, so the burrow has only one real size, and the bears nearly so. Beside a fox of more than about 200 pixels of the screen, they are a little softer than the fox. On the Galaxy A15, the fox has about 210.

## Left out

* The three sketches of a fox which was not chosen (`fox-a`, `fox-b`, `fox-c`).
* The meadow: the same files as in `dev/meadow/`, bit by bit.
* The new `fox.png`: the same picture as `dev/fox.png`, only its colours differ by 1 of 255 on average.
