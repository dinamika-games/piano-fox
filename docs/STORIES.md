# The stories of the levels

Before and after a level, the fox tells a piece of [the story](../DESIGN.md#the-story-who-stole-the-goose): one picture and one spoken sentence each. **World 2 has them, in English and German.** The other worlds and languages come later, and until then they simply tell nothing.

| File | What it does | Browser? |
|---|---|---|
| `stories` in `src/texts/en.ts`, `de.ts` | The sentences | no |
| `src/stories/scenes.ts` | **The pictures**: painted animals and things, the fox in one of its poses, and the rest drawn | no |
| `src/stories/stories.ts` | **When one is told** | no |
| `src/stories/storycard.ts`, `stories.css` | The card | yes |
| `src/voice/spoken.ts` | Makes a file of the voice for each, as `story-2-01-before.mp3` | no |

## When

* **Before:** when the child opens a level in which nothing was begun yet. Whoever only looks and goes hears it again the next time the page is opened, so nothing has to be stored.
* **After:** when a game has just passed the level ([WORLDS.md](WORLDS.md#what-is-open)). In level 10 it waits for the end of the big adventure, as it tells what one sees there. It comes 1.8 s after the game, so that the child first sees what it has won. Whoever is quicker, and taps on the next game or on the map, sees it then.
* **A tap on the picture, the cross or Escape goes on.** The fox finishes its sentence meanwhile.
* **Not twice:** if the page is closed within these 1.8 s, the story after is lost. Whoever changes the way of playing may hear one twice.

## The sentences

* **At most six words, and 3 s.** All else which the fox says has at most four ([VOICE.md](VOICE.md)), as it comes again and again; a story comes once. Decided by the user on 2026-12-31, together with the tone.
* **No sentence tells more than the games do** up to its level, as with [the clues](NOTEBOOK.md#the-clues).
* **For another world:** its lines in `stories` of each language which has them, its pictures in `SCENES`, then `npm run voice` for each. `test/stories.test.ts` and `test/voice.test.ts` tell what is missing.

## World 2, the burrow

| Level | | Picture | English | German |
|---|---|---|---|---|
| 2-01 Summ, summ, summ | before | Fox at the hole, with its magnifying glass | Is the goose down here? | Ist die Gans hier unten? |
| | after | Bees around the fox's nose | Buzz! Only bees live here. | Summ! Hier wohnen nur Bienen. |
| 2-02 Alle meine Entchen | before | The fox listens into the dark | Who's quacking down here? | Wer quakt denn hier? |
| | after | The mouse, very proud | The mouse! Not the goose. | Die Maus! Nicht die Gans. |
| 2-03 Twinkle, Twinkle | before | Only two eyes in the dark | It's dark! We need a star. | Dunkel! Wir brauchen einen Stern. |
| | after | The star lights the burrow | Now we can see! | Jetzt sehen wir was! |
| 2-04 London Bridge | before | A broken bridge, the hedgehog before it | Oh no, the bridge is broken! | Oje, die Brücke ist kaputt! |
| | after | The bridge is whole, the hedgehog crosses | Hooray, it holds! | Hurra, sie hält! |
| 2-05 This Old Man | before | The fox calls into a deep cave | Hello? Somebody's answering! | Hallo? Da antwortet jemand! |
| | after | The fox before its own large shadow | That was only our echo! | Das war nur unser Echo! |
| 2-06 Old MacDonald | before | The hare, out of breath | The hare comes from the farm. | Der Hase kommt vom Bauernhof. |
| | after | The hare beside an empty nest | The goose isn't there, either! | Dort ist die Gans auch nicht! |
| 2-07 Long, Long Ago | before | Magnifying glass over the sand | Somebody was here before us. | Hier war schon jemand. |
| | after | The clue from the notebook: the footprint | Too big for a fox! | Zu groß für einen Fuchs! |
| 2-08 Jolly Old Saint Nicholas | before | The rabbit whispers into the fox's ear | Psst! The rabbit knows something. | Das Kaninchen weiß etwas! |
| | after | The badger's shadow, with big feet | The badger has big feet! | Der Dachs hat große Füße! |
| 2-09 Frère Jacques | before | The fox before the badger's door | Badger, are you asleep? | Dachs, schläfst du schon? |
| | after | Zzz behind the door | He's only snoring! | Er schnarcht nur! |
| 2-10 Surprise Symphony | before | The badger in his nightcap, eyes closed, walking | Look, he's walking in his sleep! | Schau, er geht im Schlaf! |
| | after | The clue from the notebook: the badger asleep | He was asleep. It wasn't him! | Er hat geschlafen. Er war's nicht! |

## What was tried

`node tools/game/stories.mjs` on the built page in Chrome, on 2026-12-31: both stories of all ten levels on six sizes of screens, in English or German; the way into a level, out of it and back. The win was written into the storage while a game was open, not played.

**Not tried:** a child, a real phone, and a person listening to the sentences. The German ones were written by a program, and no native speaker has read them.
