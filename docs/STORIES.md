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

## Drafts: worlds 1, 3, 4 and 5

**Not in the game yet.** Written on 2026-12-31, in English and German; the user reads them first. *(new)*: something in the picture is still to be drawn; the other animals and things are already in the game.

* **The red thread:** in the meadow a feather is found and the goose is gone; at the river the farmers sing that it was the fox; in the village her tracks go up alone; on the mountain she is found. Most of the other levels are a small joke about their song.
* **The clues and the adventures decide what may be told.** That the farmers accuse the fox comes only in 3-10, and that nobody carried her only in 4-10.
* **Both voices have said all of it** on trial: the longest takes 2.8 s. *Mmh*, *Brr* and *Psst* are spelled out by them, so other words stand there. For `reads` of `de.json`: Daheim `dahˈaɪm`, Lavendel `lavˈɛndəl`, Bergkönig `bˈɛɾkkøːnɪç`, Elise `eːlˈiːzə`, Galopp `ɡalˈɔp`, Aua `ˈaʊa`, Schlafsack `ʃlˈɑːfzak`, Schnabel `ʃnˈɑːbəl`.

### World 1, the meadow

| Level | | Picture | English | German |
|---|---|---|---|---|
| 1-01 Hot Cross Buns | before | The fox, nose in the air, before a steaming window *(new)* | Yum! It smells of buns! | Lecker! Hier duftet es nach Brötchen! |
| | after | The fox and the mouse, each with a bun *(new)* | One for you, one for me! | Eins für dich, eins für mich! |
| 1-02 Au clair de la lune | before | Moonlight; the fox listens at a door *(new)* | The moon's up. Who's knocking? | Der Mond scheint. Wer klopft da? |
| | after | The woodpecker on the door frame | Only the woodpecker! Good night! | Nur der Specht! Gute Nacht! |
| 1-03 Mary Had a Little Lamb | before | The fox walks; behind a bush, two white ears *(new)* | Who's following us there? | Wer läuft uns da nach? |
| | after | The lamb beside the fox *(new)* | A lamb! It's coming with us. | Ein Lamm! Es kommt mit. |
| 1-04 Kuckuck, Kuckuck | before | The fox before a big tree, looking up | Cuckoo! Where are you hiding? | Kuckuck! Wo hast du dich versteckt? |
| | after | The cuckoo looks out of the leaves *(new)* | Up there, in the tree! | Da oben, im Baum! |
| 1-05 Go Tell Aunt Rhody | before | A farmhouse, from which somebody calls *(new)* | Aunt Rhody is calling her goose. | Tante Rhody ruft ihre Gans. |
| | after | The clue from the notebook: the white feather | Look! A white feather! | Schau! Eine weiße Feder! |
| 1-06 Hänschen klein | before | The mouse with a hat and a bundle on a stick *(new)* | The little mouse goes travelling. | Die kleine Maus geht auf Reisen. |
| | after | The mouse, back at its burrow | Back already! Home is nicer. | Schon zurück! Daheim ist es schöner. |
| 1-07 When the Saints | before | The fox listens; notes come over the hill | Listen! A parade is coming! | Hör mal! Da kommt Musik! |
| | after | All march past, with a gap in the row | Everybody's here, but no goose! | Alle sind da, außer der Gans! |
| 1-08 Jingle Bells | before | A bush which jingles | Jingle, jingle! Is that the goose? | Kling, kling! Ist das die Gans? |
| | after | The lamb with a bell at its neck *(new)* | No, the lamb has a bell! | Nein, das Lamm hat ein Glöckchen! |
| 1-09 Largo | before | Evening sky over the meadow, a low sun | The sun is going to bed. | Die Sonne geht schlafen. |
| | after | Night; hare, rabbit and mouse asleep, the fox awake | Everyone's asleep. And the goose? | Alle schlafen. Und die Gans? |
| 1-10 Ode to Joy, the race | before | The hare and the fox at the starting line | Ready, hare? Let's run! | Bereit, Hase? Wir laufen los! |
| | after | The clue from the notebook: the empty nest | The nest is empty! She's gone! | Ein leeres Nest! Sie ist weg! |

### World 3, the two river banks

| Level | | Picture | English | German |
|---|---|---|---|---|
| 3-01 Row, Row, Row Your Boat | before | The hedgehog on his raft, the fox on the bank | Hedgehog, may we come along? | Igel, nimmst du uns mit? |
| | after | Both on the raft, in the waves | We're off! Hold on tight! | Los geht's! Halt dich gut fest! |
| 3-02 Alouette | before | A lark high above the fox *(new)* | A lark! What did she see? | Eine Lerche! Was hat sie gesehen? |
| | after | Far away on the bank, a white spot | Something white, by the river! | Etwas Weißes, unten am Fluss! |
| 3-03 Sur le pont d'Avignon | before | A bridge with dancing animals | Everybody's dancing on the bridge! | Auf der Brücke tanzen ja alle! |
| | after | The fox and the hare sit, worn out | Phew! Dancing makes you hungry! | Puh! Tanzen macht hungrig! |
| 3-04 Yankee Doodle | before | The rabbit rides on the hare, a feather in its hat *(new)* | Who's riding there with a feather? | Wer reitet da mit einer Feder? |
| | after | The feather under the magnifying glass: it is brown | That feather is from a hen! | Die Feder ist von einem Huhn! |
| 3-05 Skip to My Lou | before | The fox before stones in the water | Hop to the other bank! | Hopp, ans andere Ufer! |
| | after | The fox in the water up to its knees | Splash! Now our paws are wet! | Platsch! Jetzt sind die Pfoten nass! |
| 3-06 Lullaby | before | The mother and the little fox in the moonlight | Mummy sings us to sleep. | Mama singt uns in den Schlaf. |
| | after | The bear asleep, in the same moonlight | Quiet! The bear's asleep, too. | Leise! Der Bär schläft auch. |
| 3-07 Drunken Sailor | before | Morning; Zzz from under a sail *(new)* | Good morning! Who's still snoring? | Guten Morgen! Wer schnarcht da noch? |
| | after | The hedgehog looks out, with a sailor's cap *(new)* | The hedgehog! Rise and shine! | Der Igel! Raus aus den Federn! |
| 3-08 O Tannenbaum | before | The fox before a fir tree, looking up *(new)* | What's hanging in the fir tree? | Was hängt denn da im Tannenbaum? |
| | after | A fir cone on the fox's head *(new)* | Only fir cones! Ouch! | Nur Tannenzapfen! Aua! |
| 3-09 Happy Birthday | before | A cake with candles | Whose birthday is it today? | Wer hat denn heute Geburtstag? |
| | after | The clue from the notebook: the strange tune | But what's that strange tune? | Aber was ist das für Musik? |
| 3-10 Fuchs, du hast die Gans gestohlen, the rapids | before | The farmers' board: the goose and a fox's paw | They're singing that I stole her! | Sie singen, ich hätte sie gestohlen! |
| | after | The clue from the notebook: feathers, up to the mountain | The feathers prove it wasn't me! | Die Federn zeigen: Ich war's nicht! |

### World 4, the village in the snow

| Level | | Picture | English | German |
|---|---|---|---|---|
| 4-01 Lavender's Blue | before | The fox shivers in the snow | Oh! Everything's white here! | Oh! Hier ist alles weiß! |
| | after | Dried lavender in a window *(new)* | But it smells of lavender! | Aber es duftet nach Lavendel! |
| 4-02 Good King Wenceslas | before | The hedgehog pulls firewood through the snow *(new)* | The hedgehog's carrying wood. We'll help! | Der Igel schleppt Holz. Wir helfen! |
| | after | The hedgehog before a glowing stove *(new)* | Now it's nice and warm! | Jetzt ist es schön warm! |
| 4-03 Amazing Grace | before | The fox, very small, in a snowstorm | I'm lost in the snow! | Ich hab mich im Schnee verlaufen! |
| | after | The mother with a lantern, the fox beside her | Mummy found me! | Mama hat mich gefunden! |
| 4-04 Silent Night | before | Snow falls on the roofs | Hush! It's snowing so quietly. | Still! Es schneit ganz leise. |
| | after | All windows dark, the moon with open eyes | Only the moon's still awake. | Nur der Mond ist noch wach. |
| 4-05 Scarborough Fair | before | A market stall in the snow *(new)* | Market day! Who's seen the goose? | Markt! Wer hat die Gans gesehen? |
| | after | The rabbit behind the stall, with bunches of herbs | Herbs, yes. But no goose! | Kräuter ja, aber keine Gans! |
| 4-06 Auld Lang Syne | before | Hare, rabbit and woodpecker with scarves *(new)* | Look, all our old friends! | Schau, unsere alten Freunde! |
| | after | The clue from the notebook: the tracks in the snow | Tracks in the snow! Goose feet! | Spuren im Schnee! Von der Gans! |
| 4-07 Deck the Halls | before | The hare on a ladder, with a garland *(new)* | We're decorating! Hold the ladder! | Wir schmücken! Halt die Leiter fest! |
| | after | The hare, wrapped in the garland | Oops! We've decorated the hare! | Hoppla! Jetzt ist der Hase geschmückt! |
| 4-08 Greensleeves | before | A long green sleeve in the snow *(new)* | Somebody lost a green sleeve! | Da liegt ein grüner Ärmel! |
| | after | The mouse looks out of it | It's the mouse's sleeping bag! | Das ist der Schlafsack der Maus! |
| 4-09 Swan Lake | before | A white neck behind the reeds *(new)* | White, with a beak! The goose? | Weiß, mit Schnabel! Die Gans? |
| | after | The swan on the lake *(new)* | A swan! How beautiful! | Ein Schwan! Wie schön! |
| 4-10 The Can-Can, the sledge ride | before | The mother and the fox at the sledge | Quick, Mummy, onto the sledge! | Schnell, Mama, auf den Schlitten! |
| | after | The clue from the notebook: the tracks alone, up to the top | Only her tracks! She walked alone! | Nur ihre Spuren! Sie ging allein! |

### World 5, the mountain at night

| Level | | Picture | English | German |
|---|---|---|---|---|
| 5-01 Spring | before | Icicles drip, the fox listens | Listen! The snow is melting! | Hör mal! Der Schnee schmilzt! |
| | after | A crocus in the snow *(new)* | The first flower! Up we go! | Die erste Blume! Weiter nach oben! |
| 5-02 Canon in D | before | The fox leads hare, rabbit and mouse | Everybody in line, behind me! | Alle hintereinander, mir nach! |
| | after | All in a ring, the fox behind the last one | Oh! We're walking in a circle! | Oje, wir laufen ja im Kreis! |
| 5-03 Eine kleine Nachtmusik | before | Notes from behind a dark rock | Who's making music at night? | Wer macht nachts noch Musik? |
| | after | The clue from the notebook: the two masks | The thieves were only tones! | Die Diebe waren nur Töne! |
| 5-04 Morning Mood | before | The first light behind the peaks | Wake up! The sun's coming! | Aufwachen! Die Sonne kommt! |
| | after | Meadow, river and village, far below | You can see everything from here! | Von hier sieht man alles! |
| 5-05 Für Elise | before | The fox with a letter *(new)* | A letter! It's for Elise. | Ein Brief! Er ist für Elise. |
| | after | The mouse takes the letter | The mouse is called Elise! | Die Maus heißt ja Elise! |
| 5-06 Hall of the Mountain King | before | A huge dark shape in a cave | Tiptoe! The mountain king's asleep! | Leise! Hier schläft der Bergkönig! |
| | after | The same cave, with light: the bear | Phew! It's only the bear! | Puh! Das ist nur der Bär! |
| 5-07 Musette in D | before | Thick mist, a shadow in it | What's humming in the mist? | Was brummt denn da im Nebel? |
| | after | The badger with bagpipes *(new)* | The badger plays the bagpipes! | Der Dachs spielt Dudelsack! |
| 5-08 William Tell | before | The fox rides on the hare | Giddy-up, hare! To the top! | Hopp, Hase! Im Galopp hinauf! |
| | after | Both eat an apple *(new)* | Whoa! First, an apple! | Halt! Erst mal ein Apfel! |
| 5-09 Minuet in G | before | Two dancing shadows on the snow | Two shadows! Who's dancing there? | Zwei Schatten! Wer tanzt denn da? |
| | after | The hare and the rabbit, a green shine in the sky | Our friends! Look, green light! | Unsere Freunde! Schau, grünes Licht! |
| 5-10 The Entertainer, the northern lights | before | All look up at the sky | The sky is singing! Come on! | Der Himmel singt! Kommt schnell! |
| | after | The clue from the notebook: the goose below the lights | Nobody stole her. She was listening! | Niemand hat sie gestohlen. Sie lauschte! |

## What was tried

`node tools/game/stories.mjs` on the built page in Chrome, on 2026-12-31: both stories of all ten levels on six sizes of screens, in English or German; the way into a level, out of it and back. The win was written into the storage while a game was open, not played.

**Not tried:** a child, a real phone, and a person listening to the sentences. The German ones were written by a program, and no native speaker has read them.
