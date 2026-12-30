# Piano Fox: Design

**Piano Fox is a collection of small fox games for children who start to play the piano. The staff is the landscape, and the real piano and the child's own clapping hands are the controller.**
A little fox runs, jumps over hurdles, sneaks past a sleeping bear, digs, climbs, rafts and dances. It does so because the child reads a note and plays it on the piano at home, or claps a rhythm; the computer, tablet or phone listens through its microphone. Everything runs in the browser.
There are five worlds with ten levels each, and every level is a different old, famous song. The right hand starts, then the left, then the two take turns, and finally they play together.

**Status:** step 1 (section 13) is built, but no child has played it yet. The first level can be played from beginning to end ([docs/LEVEL.md](docs/LEVEL.md)), and a robot does so in the tests. It has the first four games, *Stepping stones*, *Hurdles*, *Hide and seek* and *The run*, and the first and the last sublevel, *Listen* and *The concert* (2026-12-29). What others did, and the evidence behind the decisions, is in [docs/SURVEY.md](docs/SURVEY.md); the works we build on are listed in [docs/REFERENCES.md](docs/REFERENCES.md). The decisions we need from you are in section 14.

# Game design

## 1. Pillars

1. **The piano and the hands are the controller.** The fox moves because the child plays or claps, never because of the mouse. As in *Mario Teaches Typing*, playing the game *is* the skill.
2. **Read the staff.** The cue is always a normal staff. There are no falling notes, no coloured notes and no letters in the note heads. A picture of the keyboard is a help which comes when needed and goes away again. (Deja et al., 2022: a falling-note display may teach a song, but not necessarily reading.)
3. **The music never runs away.** On a missed or wrong tone the song stops. The phrase is repeated until it is right. The game never drags a child through a song they cannot play.
4. **Never "wrong" when we are not sure.** A false "wrong" destroys the trust of a child. If the computer has not heard clearly, it says so and asks again.
5. **Small steps, always a way on.** Each level brings one new thing. Whoever is stuck gets a slower beat, a shorter piece and more help, never a "game over".
6. **Many games, one skill at a time.** The games change, so that practising stays fresh; the rules for right, wrong and repeating stay the same in all of them.
7. **The song is the reward.** At the end of each level the child can play a real song, away from the computer too.

## 2. Who it is for

We assume children of about **five to ten** without previous knowledge, with an adult near for the first set-up.

* All instructions are spoken and shown, so that a child who does not read yet can play: phrases of about two words, at most four in a game, each said to its end before anything goes on ([docs/VOICE.md](docs/VOICE.md)).
* A session is three or four sublevels, about ten minutes. Then the fox yawns and suggests a break, between two sublevels; one tap goes on ([docs/SESSIONS.md](docs/SESSIONS.md#the-end-of-a-session)).
* Several children can play on one device, each in a session of their own (section 11).

It does not replace a teacher: it cannot see the posture, the hands or the fingers.

## 3. How a level works

A level is one song, cut into **phrases** of two to four bars.
It has six **sublevels**, each about two to four minutes long. Each can be repeated at any time, also after it was won. The first time, they open one after the other; who only claps or has no microphone gets what works so ([docs/LEVEL.md](docs/LEVEL.md#what-is-open-and-what-comes-next)).

| | Sublevel | Trains | Played with | Games to choose from |
|---|---|---|---|---|
| 1 | **Listen** | The tune | Clapping along, singing | The fox runs through the song |
| 2 | **Ear** | Tone recognition | Piano | Hide and seek, Echo valley, **Fox detective** |
| 3 | **Eye** | Staff reading | Piano | Stepping stones, Climbing tree, Snowed tracks, Goose chase |
| 4 | **Beat** | Tempo and rhythm | **Clapping**, or any one key | Hurdles, Sleeping bear, Woodpecker, Raft, The mill |
| 5 | **Phrase by phrase** | All together | Piano | The run, Mother and cub |
| 6 | **The concert** | All together | Piano | The band; in level 10, the big adventure of the world |

* **The ear comes before the eye.** The child knows how the song sounds before reading it. Training the ear was among the few things which improved sight-reading in the meta-analysis of Mishra (2014; survey, section 3).
* In the sublevels 2 to 4 the child **chooses between two games**, as soon as it knows two. Both use the same notes of the song, so either is fine.
* The first level starts with the four simplest games. After that, a level introduces at most **one new game**, and never together with a difficult new note.

* **Listen** plays the whole song three times: slowly, once more to clap along, and at its own tempo with a band. It judges nothing, and the microphone is off ([docs/GAMES.md](docs/GAMES.md#listen)).
* **In the concert, a friend from the meadow comes for each finished phrase.** With the microphone, the band is silent while the child plays; without it, it plays along softly. When the song is won, it plays it once more as a reward (section 8, and [docs/GAMES.md](docs/GAMES.md#the-concert)). Until the animals of the solved cases are there, the band are the mouse, the hedgehog, the rabbit and the hare.

### The rules under the games

Every game is one of four kinds, so that the child and the software need only four sets of rules:

| Kind | Rule |
|---|---|
| **Waiting** | No beat. The fox waits for the right tone |
| **In time** | There is a beat. The right moment counts, and in songs the right tone too |
| **Echo** | The game sounds first, then the child answers |
| **Free** | Nothing is judged |

What happens after a mistake is always the same (section 4). The fox may stumble, get wet or land in the snow, always funny and never hurt.

### The games

**Beat: clapping** (or any one key, for a change)

| Game | What happens | What it teaches |
|---|---|---|
| **Hurdles** (in time) | The fox runs by itself, at the speed of the beat. The rhythm is written on a line, and over each note stands a hurdle. **Clap, and the fox jumps.** A half note is a long jump over a brook; two eighths are two little hurdles. As a clap is heard about a quarter of a second late, the fox leaves the ground by itself, on the beat; whether the clap was right, one sees right after it ([docs/GAMES.md](docs/GAMES.md#hurdles)) | Reading and playing a rhythm |
| **Sleeping bear** (in time) | The fox sneaks through the bear's cave. It takes a step with each clap, but **at the rests it must be quite still**, or the bear grunts and turns over | Rests. Silence is played too |
| **Woodpecker** (echo) | The woodpecker knocks a rhythm on the tree, the child claps it back. Then three written rhythms hang on the tree: which one was it? The child claps the right one | Rhythm by ear, and from the ear to the notation |
| **Raft** (in time) | Each clap on the beat is a stroke of the paddle. Even strokes keep the raft straight. Then **fog comes up and the beat falls silent**, and the child keeps it going alone | A steady beat, also without help |
| **The mill** (in time) | Notes are played on the piano, and **the rests are clapped**. Or two play: a child at the piano, and a parent or a sibling claps | Rests and notes together; playing with others |

**Ear: piano**

| Game | What happens | What it teaches |
|---|---|---|
| **Hide and seek** (echo) | Eight burrows, one for each white key from middle C to the C above it. One tone sounds, and nothing tells where it comes from. The child guesses a key, and the fox runs to its burrow: there is an animal, or nobody. An arrow comes only if the key was too low or too high for the octave. When all eight animals are out, it is won. The user asked for it to be this simple (2026-12-29): [docs/GAMES.md](docs/GAMES.md#hide-and-seek) | Recognizing tones |
| **Echo valley** (echo) | The fox calls two to five tones of the song over the valley, and the child is the echo. The staff appears when the answer is right ([docs/GAMES.md](docs/GAMES.md#echo-valley)) | Remembering a motif; from the ear to the staff |

**Ear and eye together: piano, or clapping**

| Game | What happens | What it teaches |
|---|---|---|
| **Fox detective** (echo) | Somebody has tampered with the song! The staff shows how it should be, but what sounds has **one wrong tone**. The fox follows the notes with a magnifying glass, and the child listens. Heard the culprit? Play the **right** tone from the staff, and the thief is caught | Comparing what one hears with what is written: the skill with which one later finds one's own mistakes |

The cases grow with the child:

1. **The false tone.** One tone of a bar is clearly wrong, then only by one step.
2. **The missing tone.** There is a hole in the song: what was stolen? Play it.
3. **The false rhythm.** The tones are right, but one is too long or too short. **Clap** how it should be.
4. **The swapped bars.** Three witnesses play three versions. Which one tells the truth? The child plays that one.
5. **The unknown song.** Only the notes are there. Which song is it? The child has to play it to find out.

A wrong suspicion costs nothing: the fox shakes its head, and the witness repeats the bar, slower.

**Eye: piano**

| Game | What happens | What it teaches |
|---|---|---|
| **Stepping stones** (waiting) | The note heads are stones in the river. The right tone, and the fox jumps to the next one | Reading single notes |
| **Climbing tree** (waiting) | The staff is a trellis on a tree. The fox climbs from the note where it stands: a step, a skip, or the same again | Reading by distance, not by name |
| **Snowed tracks** (waiting) | It snows. The note which was just played, and later the one to be played now, disappears under the snow | Looking ahead, as good readers do |
| **Goose chase** (waiting) | The goose runs ahead over mixed notes, and the fox follows. The goose stops and waits; it is only faster or slower than *yesterday's* goose | Reading fluently |

**All together: piano**

| Game | What happens | What it teaches |
|---|---|---|
| **The run** (in time) | The fox runs over the staff and jumps from note to note: a phrase of the song. A flower opens at each right tone, and a paw print below the staff tells that it came in time ([docs/GAMES.md](docs/GAMES.md#the-run)) | Tone and rhythm |
| **Mother and cub** (in time) | Two foxes on the two staffs: the mother with the left hand, the cub with the right. From taking turns to running side by side | Both hands |
| **The fox's own song** (free) | The child invents: the fox asks with two bars, the child answers with two of its own, on any tones. What was played appears on the staff, is kept in the session, and the fox dances to it | Inventing, and seeing one's own music written |

**The big adventures,** at the end of each world, mix its games within one song: a race against the hare (meadow), the badger's maze (burrow), the rapids (river), a sledge ride (village) and the concert under the northern lights (mountain).

### The story: who stole the goose?

"Fuchs, du hast die Gans gestohlen", sing the farmers: *fox, you have stolen the goose*. But our fox did not do it! So it becomes a detective, to prove its innocence.

* **Each level is a small case.** An animal has lost its song, and the fox gets it back, phrase by phrase. The won song is the solved case.
* **Each solved case brings a clue** (a feather, a footprint, a strange tune) into the detective's notebook, which is also the list of the songs one can play ([docs/NOTEBOOK.md](docs/NOTEBOOK.md)).
* **Each world ends with a discovery.** In the meadow the goose is gone; in the burrow the badger has an alibi; at the river, in level 10, the farmers sing the song of the accusation, and the fox answers it by playing it. In the village the tracks lead up the mountain; and there the goose is found: nobody stole her. She has gone up to hear the northern lights sing, and she conducts the last concert.
* The story takes seconds, not minutes: one short spoken phrase and a picture before and after a level. It can be skipped, and no child has to understand it to play.

### Which game when

| World | New games | Fits because |
|---|---|---|
| 1. Meadow | Stepping stones, Hurdles, Hide and seek, The run; then Woodpecker, Fox detective (the false tone), Sleeping bear, The fox's own song | The basics of eye, beat and ear; the first rests |
| 2. Burrow | Climbing tree, Echo valley; the missing tone | The bass clef is read by distance from known notes |
| 3. River | Raft, Mother and cub (taking turns), Goose chase; the false rhythm | Two banks, two hands; eighths need a steady beat |
| 4. Village | Snowed tracks, The mill, Mother and cub (together); the swapped bars | Reading ahead is needed for two hands |
| 5. Mountain | No new game: all of them, faster and mixed; the unknown song | The songs are hard enough |

The exact level of each game: [docs/WORLDS.md](docs/WORLDS.md#which-game-comes-when).

**Everything with clapping also works without a piano**, on the sofa or in the train, and needs no large download. The beat games of the songs already open can therefore be played anywhere.

**Free play.** Songs already won can be played at any time, and the fox dances to them. Nothing is judged.

## 4. When a tone is missed

This is the heart of the game. It follows what the best pianists did in the study of Duke, Simmons and Cash (2009): find the exact place, slow down, and repeat until the mistake is gone.

**In reading and ear games (no beat):** the fox waits. A wrong tone makes it wobble, and the game says what it heard, by showing that note on the staff next to the right one: an arrow points the way, and in *Stepping stones* the fox says "Further left!" or "Further right!". In ear games there is no staff: the fox says that the tone was wrong, and after a pause the right one sounds once. In *Hide and seek*, a wrong key costs nothing, what was found stays found, and after eight wrong keys the animal comes out by itself ([docs/REPETITION.md](docs/REPETITION.md#calls-drawn-by-lot)). In the others, the child tries again until it is right. The phrase then counts as *helped*, and comes again later in the same sublevel. It is won when it is played without a mistake.

**In rhythm games (clapping):** a missing clap, one too many or one far off the beat makes the fox stumble. The game shows whether it was too early or too late, counts in, and repeats the same two to four bars. After two failures the woodpecker shows the rhythm first, and the child counts along: "1, 2-and, 3, 4".
**One wrong clap in a phrase of eight must be forgiven.** Now and then, the microphone misses a clap or takes a "t" for one: even within the goals of section 9, that happens in about one phrase of five. So a single clap missing or too many does not make the fox stumble: the phrase is asked for again kindly, without counting a mistake. If the same clap is wrong again, as in a rest, it is a mistake. A phrase with a flaw is never won: computed, three of four children who always clap in the rest would pass otherwise ([docs/REPETITION.md](docs/REPETITION.md#forgiving-one-clap)).

**In songs (with a beat):** the music stops at once. Then:

1. The fox jumps back to the start of the phrase. The missed note glows.
2. The child plays the missed note and the one before it, without the beat.
3. The fox counts in, and the **same phrase** starts again.

| Try of the phrase | What changes |
|---|---|
| 1–2 | Same tempo |
| 3–4 | The tempo drops to 80%, then to 65% |
| 5 | Only half of the phrase, then the other half, then both |
| 6 | The keyboard picture shows the keys; the fox plays the phrase first |
| 7 and more | The fox suggests a short game of stepping stones with just these notes, or a break. The phrase waits for another day |

* When a phrase is won with help, the help is taken away again step by step. A mistake on this way takes back only one step, and not all of the help ([docs/REPETITION.md](docs/REPETITION.md#a-mistake-while-the-help-is-taken-away)). To win a phrase, it must be played **once without mistakes, without the picture of the keys and at the tempo of the level's first star**.
* In the **concert**, the finished phrases are checkpoints: after a mistake the song goes on from the start of the current phrase, not from the beginning of the song.
* **The game never moves on by itself after failures.** Only an adult can skip, on the page for the parents.
* **If the computer was not sure** (section 9), nothing counts. If something sounded in time and nothing tells against the child, the music goes on, and the phrase comes again at its end; then only the tones which were not clear have to be so. If another key seems to have sounded, the music stops, and all of the phrase comes again.
* **If nothing was heard at a note**, the child may have left it out or played it too softly. The music stops and the note is asked for without the beat, but it is no mistake the first time. It is one if the same note is not heard again, or after three such tries in a row, once the game has told what may help.
* So "once without mistakes" means: **each tone was clearly right in the beat**, in tries in which the music never had to stop. A tone which was not clear is never taken for played.
* **After three tries in a row which were not clear**, the game tells what may help: closer, a little louder, quiet around the piano, "Hello, piano!" once more, or the keys of the computer. It offers a break, and keeps the place. No word, picture or counter may make it look like a mistake of the child. With two hands, a key left out sounds like one which we did not hear, so by the microphone, whoever leaves out another one each time may still win. Whoever always leaves it out at the same note does not. We looked for a stricter rule and found none which does not also hold up those who play right ([docs/REPETITION.md](docs/REPETITION.md#two-hands)). So each hand first plays its phrase alone, and a digital piano, which misses no key, counts a missing one as a mistake. How often a wrong tone slips through: [docs/REPETITION.md](docs/REPETITION.md#when-we-are-not-sure).
* **A right tone after one which we missed is not called wrong.** Without a beat, only the key tells which note was meant. So if we miss a tone and the child plays on, each right tone after it looks like a wrong one. When what we heard is one of the next notes, as if the child had gone on, we say that we were not sure, and ask again for the note which is open. In the same way, the key which was right just before is ignored once if it is heard again, as a ringing tone can seem to be struck anew. **It never moves on by itself:** the missed tone must still be clearly heard. The price: whoever really leaves a note out, or strikes the key of the next note by mistake, is told so only the second time, and may win the phrase with it. We chose this side on purpose, as a false "wrong" does more harm than a mistake which is told late. How often each happens, and which other rules we compared: [docs/REPETITION.md](docs/REPETITION.md#a-tone-which-we-missed).
* **If the device is too slow,** and sound is lost or heard more than a second late, nothing counts: the game shows that it waits, tells an adult what helps, and begins the phrase again by itself.
* **Hesitating is allowed on the first tries** of a phrase: a tone which is right but late makes the fox balance on its note, and the beat waits. Two of the three best pianists in Duke et al. (2009) slowed down before a hard spot, too. To win the phrase, it must be in time. The first tries are two; the beat waits up to 4 seconds and goes on from the late tone; such a try is no mistake, but after two of them the tempo drops ([docs/REPETITION.md](docs/REPETITION.md#hesitating)).
* **Slower is not always easier for children.** In Kertész and Honbolygó (2023), third graders were further from the beat at 80 beats a minute than at 120 or 150. Below about 80 beats a minute the game counts the eighths as well ("1-and-2-and"), and in 6/8 to six.
* There are no lives, no points taken away, and no angry sounds.

## 5. Stars and progress

Each level has three stars:

* ★ **the notes**: every phrase won at a slow tempo. This opens the next level. Who has no piano goes on without it ([docs/WORLDS.md](docs/WORLDS.md#what-is-open)).
* ★★ **the beat**: the concert at the tempo of the song.
* ★★★ **by heart or by surprise**: the concert on another day, without any help.

Only the real piano earns stars. On the keys of the computer or the screen, all can be played and opens the next sublevel, but without a star (decided by the user on 2026-12-29).

The third star needs another day on purpose: what counts is what stays. What "help" is, and all else which this leaves open: [docs/GAMES.md](docs/GAMES.md#the-stars).

* **The morning round.** A session starts with two or three short phrases from earlier levels, chosen by how long ago and how shaky they were. That mixes old and new: beginners on the clarinet who practised in mixed order played faster at a later test (Stambaugh, 2011). One tap leaves it out, it brings no star, and a phrase which goes wrong comes back another day: [docs/SESSIONS.md](docs/SESSIONS.md#the-morning-round).
* **What the fox collects:** each song won brings a clue for the notebook, and its animal into the band of the world. At the end of the world, the band plays the ten songs with the child.
* **No** coins, shop, daily streaks, leaderboards or advertising.

## 6. The five worlds

| World | Hands | New for the reader | Range |
|---|---|---|---|
| **1. The meadow** | Right | Treble clef, C D E F G; quarter, half and whole notes, rests; 4/4 and 3/4 | C4–G4 |
| **2. The burrow** | Left | Bass clef, C D E F G, then A, and down to G; moving the hand; repeat signs | G2–A3 |
| **3. The two river banks** | Taking turns | The grand staff; eighth notes, upbeats, dotted quarters; the first black keys (F♯, B♭) | G2–D5 |
| **4. The village in the snow** | Together, one of them simple | Two notes at a time: held notes, fifths, simple chords; 6/8; ties | G2–D5 |
| **5. The mountain at night** | Together, each on its own | Accidentals, sixteenths, syncopes, dynamics (shown, not judged) | E2–A5 |

What the table leaves open, such as 2/4 from world 3 on, only one key at a time up to world 3, the tempos of worlds 4 and 5, and how far a child reaches, is decided in [songs/README.md](songs/README.md#what-is-checked). A song may break a rule only by an exception with its reason.

The worlds have their own look, music and band. The left hand lives under the ground because it plays the low notes; the river has two banks for two hands.

### The songs

The melodies are old enough to be free, and **we write all the arrangements ourselves** and publish them as CC0.
They are simplified and transposed to fit the range.
The list was written from memory: before a song goes in, its melody is compared with an old edition, its rights are checked (section 12), and a test checks its range.

**World 1: right hand**

| | Song | Source | New |
|---|---|---|---|
| 1 | Hot Cross Buns | English, traditional | C D E; quarters and halves, the half rest |
| 2 | Au clair de la lune (first part) | French, 18th century | Whole notes |
| 3 | Mary Had a Little Lamb | American, 19th century | G; the first skip |
| 4 | Kuckuck, Kuckuck, ruft's aus dem Wald | Austrian, traditional | F; 3/4 |
| 5 | Go Tell Aunt Rhody | American, traditional | All five notes |
| 6 | Hänschen klein (Lightly Row) | German, traditional | Skips up and down |
| 7 | When the Saints Go Marching In | American, traditional | Other rests, starting after the beat |
| 8 | Jingle Bells (chorus) | J. Pierpont, 1857 | Repeated notes, larger jumps |
| 9 | Largo from the New World | A. Dvořák, 1893 | Slow and long notes |
| 10 | Ode to Joy | L. van Beethoven, 1824 | The first long song |

**World 2: left hand**

| | Song | Source | New |
|---|---|---|---|
| 1 | Summ, summ, summ | Bohemian, traditional | Bass clef, C to G, two notes at a time |
| 2 | Alle meine Entchen | German, traditional | A: the hand stretches |
| 3 | Twinkle, Twinkle, Little Star | French, 18th century | The jump of a fifth |
| 4 | London Bridge | English, traditional | Changing direction |
| 5 | This Old Man | English, traditional | Repeated notes |
| 6 | Old MacDonald | American, traditional | F as the home note |
| 7 | Long, Long Ago | T. H. Bayly, 19th century | Longer phrases |
| 8 | Jolly Old Saint Nicholas | American, 19th century | The hand moves down to G |
| 9 | Frère Jacques | French, 18th century | Moving within a song |
| 10 | The Surprise Symphony | J. Haydn, 1791 | Soft, soft, soft, LOUD |

**World 3: the hands take turns**

| | Song | Source | New |
|---|---|---|---|
| 1 | Row, Row, Row Your Boat | American, 19th century | The grand staff |
| 2 | Alouette | French-Canadian, traditional | Eighth notes |
| 3 | Sur le pont d'Avignon | French, traditional | Quick changes of the hand |
| 4 | Yankee Doodle | American, 18th century | Even eighths |
| 5 | Skip to My Lou | American, traditional | Question and answer |
| 6 | Lullaby | J. Brahms, 1868 | Upbeat |
| 7 | Drunken Sailor | Sea shanty | Minor |
| 8 | O Tannenbaum | German, traditional | Dotted quarter; B♭ |
| 9 | Happy Birthday | M. and P. Hill, 1893 | Useful all year |
| 10 | Fuchs, du hast die Gans gestohlen | German; words by E. Anschütz, 1824 | The fox's own song, up to C5 |

**World 4: hands together, one simple**

| | Song | Source | New |
|---|---|---|---|
| 1 | Lavender's Blue | English, traditional | One held note below |
| 2 | Good King Wenceslas | Melody of 1582 | Both hands start together |
| 3 | Amazing Grace | American, 1829 | Fifths |
| 4 | Silent Night | F. X. Gruber, 1818 | Changing fifths |
| 5 | Scarborough Fair | English, traditional | A drone, an old scale |
| 6 | Auld Lang Syne | Scottish, traditional | A moving bass |
| 7 | Deck the Halls | Welsh, 18th century or older | A bass note on each beat |
| 8 | Greensleeves | English, 16th century | 6/8; G♯ |
| 9 | Swan Lake | P. I. Tchaikovsky, 1876 | Broken chords |
| 10 | The Can-Can | J. Offenbach, 1858 | Fast |

**World 5: hands together, independent**

| | Song | Source | New |
|---|---|---|---|
| 1 | Spring | A. Vivaldi, 1725 | Chords below a melody |
| 2 | Canon in D | J. Pachelbel, 17th century | A bass that repeats |
| 3 | Eine kleine Nachtmusik | W. A. Mozart, 1787 | Both hands in unison, then apart |
| 4 | Morning Mood | E. Grieg, 1875 | A melody passed from hand to hand |
| 5 | Für Elise (first part) | L. van Beethoven, 1810 | Accidentals, sixteenths |
| 6 | In the Hall of the Mountain King | E. Grieg, 1875 | Getting faster and faster |
| 7 | Musette in D | Notebook for A. M. Bach | Octaves in the bass |
| 8 | William Tell | G. Rossini, 1829 | Galloping |
| 9 | Minuet in G | C. Petzold | Two melodies at once |
| 10 | The Entertainer | S. Joplin, 1902 | Syncopes |

## 7. What it looks like

* The staff fills the width of the screen. The device stands on the music stand, about 60 cm from the eyes.
* **Three sizes, one game:**

  | Device | On the screen |
  |---|---|
  | Computer, tablet sideways | Two lines of music, or one grand staff, with the landscape. If a grand staff cannot show all, two short ones next to each other |
  | Tablet upright | Up to four lines, as on paper |
  | Phone sideways | One phrase at a time, two bars at once if need be; less landscape, the hands hidden behind a button |
  | Phone upright | The menus, the ear games and the clapping games; for the staff, the game asks to turn the phone. Only *The run* can also be played upright, with one staff: the phrase then takes several lines, and all of them are to be seen |

* **The page follows the phone** also if its automatic rotation is off ([docs/LEVEL.md](docs/LEVEL.md#turning-the-phone)).
* **The lines of the staff are at least 12 CSS pixels apart**, about 2.2 mm on the Galaxy A15, to be legible from 60 cm. If the music does not fit, there are fewer bars, never smaller notes ([docs/ENGRAVING.md](docs/ENGRAVING.md#on-each-screen)).
* **No line of music ever moves.** When the child has left a line, the next one to come takes its place, so one can always look ahead. For both hands on a phone there is often room for one line only: there, the music has to wait at the end of the line.

* The screen stays on during a level (Screen Wake Lock), until nobody has played or tapped for five minutes: then the battery counts. All buttons are large enough for a child's finger; after the first tap, which the browser needs to start the sound, a level runs without touching the screen.
* **The notes stay correctly engraved.** The landscape grows around them: grass on the lines, lanterns, snow. The fox lands *on* the note heads. If decoration and legibility conflict, legibility wins.
* The two hands are at the bottom of the screen, with the finger to use (as in *Mario Teaches Typing*). They fade out as the level goes on.
* The note heard last is always shown small in a corner, but in *Hide and seek*, where the fox runs to it. So the child sees that the computer listens, and the adult sees why something was not accepted.
* The style is our own: a fox and calm landscapes as if drawn in ink and painted in watercolour. No characters, graphics or music from Mario.
* **The look of the fox is `dev/fox.png`**, chosen on 2026-12-28: seen from the side and facing right, a brown outline of uneven width, washes on grainy paper, a blue and white scarf. All other pictures should match it. It is also the icon. Things, animals and more poses of the same look came on the same day ([docs/PICTURES.md](docs/PICTURES.md)).
* **Nothing is rendered in 3D in the game.** It shows sprites, pictures painted beforehand. The parts of the painting are moved by a skeleton, as it is hard to draw a movement truthfully in 2D. The movements follow measurements of animals where there are any ([docs/FOX.md](docs/FOX.md#the-movements)).
* The movements follow real ones, from motion capture or as reported in the literature; where one is adapted or invented, as a cheer, we say so.
* For people who asked their device for less motion, the fox does not move in its place.
* It works without telling red from green: right and wrong also differ by shape and movement.

## 8. Sound: the game and the piano share the air

What the loudspeaker plays, the microphone hears. Therefore:

* **The game and the child take turns.** While the fox plays, the computer does not listen. What counts is when something was struck, not when we recognize it, so a child who begins right afterwards is heard ([docs/BEAT.md](docs/BEAT.md)). In ear games, a key of the computer or the screen counts already while the last tone sounds, as it cannot be mistaken for the game; and if the microphone has noticed a strike during the call, the call soon comes again. **The voice is the exception:** the child may answer while the fox speaks, and the fox finishes all the same. The microphone needs a very clear strike then, and only the right key counts; another one is no mistake, as it may have been the voice ([docs/VOICE.md](docs/VOICE.md)).
* While the child plays and the microphone listens, there is **no accompaniment**, only a visible beat and a soft tick. Neither does the band answer in the rests of the concert: a piano is heard surely only about 0.6 s after the end of a tone of the game, and the rests of the first song last 1.1 s. It plays when the song is over.
* A tick and a clap are both short. The tick is therefore a soft, low tone (below 1 kHz), but above A5, the highest key of the songs, as the network takes it for a key (about 960 Hz; [docs/DECISION.md](docs/DECISION.md)). And claps are looked for well above it (from 2 kHz).
* **Without the microphone, the band plays along** in the concert and in the big adventures: over a MIDI cable, on the keys of the computer, and on the screen. It is soft, falls silent at a mistake, and can be switched off in the pause ([docs/GAMES.md](docs/GAMES.md#the-band-plays-along)). With the microphone it stays silent, also with headphones: how much of it leaks out of them, nobody has measured.
* The tones of the game are tuned to the child's piano, since old pianos are often a little flat. They are recorded piano tones, made so that low keys can also be heard on a phone ([docs/SOUNDS.md](docs/SOUNDS.md)).
* After its last note, the game is not silent at once: the dampers take 0.34 to 0.6 s. But what rings on is not taken for a new strike. So the microphone counts again 0.1 s after the last key was let go, as the microphone hears it. How late that is, the game learns from its own ticks, as browsers tell only a part of it.

# Hearing the piano

## 9. Recognition

### The ways in

| Input | For | Notes |
|---|---|---|
| **Microphone** | Any piano | The main case |
| **MIDI** (USB) | Digital pianos | Exact and immediate, without a microphone or a download; once an adult has connected it in "Hello, piano!", it is used instead of the microphone, and rhythms are played on any key. In Chrome, Edge and desktop Firefox, also in Chrome on Android; not on an iPhone or iPad: [docs/MIDI.md](docs/MIDI.md) |
| **Clapping**, through the microphone | The rhythm games | Any device, no piano needed |
| **Keys of the computer, or touch** | Trying it out, testing, and the rhythm games if clapping is not heard | Not for the stars of reading and songs |

All of them give the same event, `{ key or clap, time, certainty, source }`, so the games treat them alike. Only the stars look at the source: a finger on the screen earns none in reading and songs.
All times are on one clock, that of the sound (or of the page while the microphone is off), and mean the moment of the strike, not of its handling. A clap over the microphone still comes later than a tap at the same moment, by the constant delay of the device (see "Timing").

### The method: a neural network which knows pianos, and the score

We use **[online_amt](https://github.com/jdasam/online_amt)**, a neural network by Jeong (2020) after the model of Kwon, Jeong and Nam (2020), trained on many piano recordings (MAESTRO; Hawthorne et al., 2019), which hears all 88 keys at once and works live.
It has been [ported to the browser](https://github.com/claudeberg/piano-listener) with ONNX Runtime, which *Learn by Boxing* uses already.
On top of it, our own code compares what it hears with what the score expects.

| | online_amt (chosen) | Templates of the own piano (as Cheng et al., 2008) | Onsets and Velocities (Fernandez, 2023) | Plain FFT |
|---|---|---|---|---|
| Several keys at once | Yes | Yes | Yes | Poorly |
| Works without preparation | Yes | No: each key must be played first | Yes | Yes |
| Answer after | About 0.2 s | About 0.2 s | Seconds | Quick |
| Download | 28 MB, once (25 MB compressed), and 15 MB for ONNX Runtime | Nothing | 12 MB | Nothing |
| License | Code MIT; weights MIT, but trained on non-commercial recordings, see below | Our own | GPL-3.0, does not fit | – |

**The rights are not fully clear** ([docs/LICENSES.md](docs/LICENSES.md)). The weights were trained on MAESTRO, whose license is non-commercial, and the port has no LICENSE file. So the weights are in the repository apart from our MIT license, with [their own notice](public/network/NOTICE.md), the game stays free of charge and without advertising, and no code is copied from the port.

The network runs in the browser and answers as the original does: on half a minute of recorded piano tones, no probability differs by more than 0.001. Each answer tells about the moment 160 ms before the end of the sound which it needs. It hears clearly less when the sound is soft: of 183 single recorded tones, it found 175, but 141 with 20 dB less and 90 with 40 dB less. So the sound of a soft piano is made louder before the network, which brings back a part of it ([docs/TUNING.md](docs/TUNING.md)).

**Whether it is fast enough is open.** The port reports 6–8 ms of computing for each 32 ms of sound, on two processor cores. We could only measure on a laptop with 12 threads: while other programs kept it busy (load of about 20), a step took about 30 to 60 ms, which is too slow for live sound, and the file of the port was as slow; when it was quieter (load of 5 to 3), about 17 ms; and alone on it (load of about 1), 13 ms one step after the other and 15 ms at the pace of live sound, 95% of the steps below 20 ms. Most of the time goes into two convolutions, the large dense layer and the two LSTMs. Computing with weights of 8 bits is even slower there in the runtime of the browser, so the file only got smaller, not quicker ([docs/NETWORK-SIZE.md](docs/NETWORK-SIZE.md)). The phone is still to be measured, and nobody has played a real piano to it yet (section 13).
The page can measure it, for ten minutes, on a generated sound at the pace of live sound. The goal is met if the 95th percentile of the time for a step stays below 20 ms in each minute, with one thread, as GitHub Pages allows no more. A single late step does no harm, since the sound waits for it.
This is the network alone. While it listens, the page shows the time for everything: resampling and finding the onsets took about 5 ms more for each 32 ms on the same busy laptop.

### From the sound to the tone

1. **Microphone**, with echo cancellation, noise suppression and automatic gain switched off. The game checks what the browser really did, and falls back to what it offers.
2. **Tuning and loudness.** If the piano is flat or sharp, the sound for the network is resampled by that amount, since the network expects a tuned piano: at 20 cents off, it already missed a fifth of the keys which it hears otherwise, and a piano a semitone flat is silently taken for its neighbouring keys. If the piano is soft, the sound for the network is made louder by a fixed amount. Both come from "Hello, piano!" ([docs/TUNING.md](docs/TUNING.md)).
3. **Network**, in a web worker: every 32 ms, for each key, how likely it was just struck and how likely it still sounds.
4. **Onset.** An own detector finds the exact moment of the strike, for the rhythm. It needs no network, and tells of a strike about 60 ms after it. First a spectrum every 5 ms shows that there was a strike (after Böck, Krebs and Schedl, 2012), then the sound itself shows when (as Maeda, 1985, for earthquakes): [docs/ONSETS.md](docs/ONSETS.md). A strike which the network hears takes the time of the closest onset within 50 ms; keys struck together share one.
5. **Decision.** The game knows which tone it expects, and compares:

| Result | When | What happens |
|---|---|---|
| **Right** | The expected keys were struck, and no other clearly was | The fox jumps |
| **Wrong** | Another key was *clearly* struck | Section 4 |
| **Not sure** | Anything else: noise, talking, an octave which could be either | "Once more, please!", never counted as a mistake (section 4) |

An expected key needs less evidence than an unexpected one, as with the two thresholds of Benetos et al. (2012): 20% against 90%, and 70% for a key too many. [docs/DECISION.md](docs/DECISION.md) tells how they were chosen.
The answer comes about 0.3 s after the strike, as we wait 0.1 s to see whether the key rings on; a voice often does not. For the rhythm that does not matter, since the onset is measured separately.
"Not sure" leaves the question open, and comes only when nothing clearer follows. An octave is never "wrong", but the game knows what was heard and can say "the same note, but higher".

### Clapping

A clap is easier to recognize than a tone: it is short and sudden, and has no pitch, while a piano tone has clear partials and rings on. How bright it is depends on the hands, so that alone does not tell it.
**It needs no network**, only the onset detector which we have anyway, and a small decision on top.

1. The onset detector finds a sudden rise in the high frequencies and its exact moment, apart from what happens below. So the tick at the same time does not shift it, and does not count itself.
2. Some numbers are measured: how suddenly it starts, where its frequencies lie and how noise-like it is, what was there before, and whether it goes on until 110 ms after it, as a word does.
3. From these it is a **clap**, a **piano tone** or **something else**. A small classifier decides, a logistic regression, so far trained on public recordings of claps, voices and other sounds: [docs/CLAPS.md](docs/CLAPS.md). It has to be checked, and perhaps trained again, on our own (the idea is from the hobby project [esp32-clap-detection](https://huggingface.co/MartynU/esp32-clap-detection)).
4. After a clap, nothing is accepted for about 90 ms, so that the echo of the room does not count. The fastest rhythm for clapping, sixteenths at 120, leaves 125 ms.

The page listens either for the piano or for claps, and says for which. A clap is told about 0.15 s after it.
How loud the child claps ("Hello, hands!"), and when the game expects a clap, can help the decision, but it works without them.

| Situation | What we do |
|---|---|
| The child **counts aloud** or sings while clapping | Wanted! A vowel starts softly and has a pitch, so it is not a clap. Consonants are the difficulty: a "t" is sudden and has no pitch. While the child claps, few of them count, but while it only counts, as in the rests, about 2 or 3 a minute do, unless we know that its claps are much louder than its voice |
| Tapping on the table or the knees | The table is accepted, if loud enough, but not each time: of recorded taps and knocks, about 6 in 10. The knees are too soft |
| Somebody else claps | Cannot be told apart. In games for two, the two take turns, or one claps and one plays |
| Clap and piano at the same time | Not used in any game. *The mill* has them one after the other: at a rest, any sharp sound which is no tone is the clap |
| A quiet clap, a small child | "Hello, hands!": at the start the child claps four times, which sets the level. If the claps get softer later, the level follows |
| **Noise suppression** of a phone or tablet | It may remove the claps as noise. Switched off where possible, and tested in step 0; otherwise one taps on the screen |

The rhythm is judged in the same way for claps, keys and taps.

### Hello, hands!

The child claps **four times**. Their median level tells how loud this child claps here, and what is more than 12 dB softer hardly counts: mostly somebody who talks. It helps, but is not needed.

* **We ask again** when nothing or only one or two claps came (three are enough, as the detector may miss one), when something else was nearly as loud, when the claps hardly stand out from the noise, differ too much, or are too loud for the microphone. After three tries of about ten seconds the game goes on without a level, and says so.
* **It is kept for one sitting**: for one child and one microphone, for two hours. The level depends on the child, on the distance and on the room, and a tablet is moved from day to day. An old level could hide the claps, while four new ones take only some seconds. A piano, however, stays the same, so its tuning is kept for longer.
* **Softer claps are not ignored for ever.** When four sounds within 20 s would be claps but are too soft, and they are at least a quarter of all which was about as loud meanwhile, the level falls to theirs, and the game says so. The phrase in which this happens must not count as a mistake. The level never rises by itself: at worst, the game hears as if it knew none.
* **An adult who claps cannot be told from the child**, so everybody else has to be quiet meanwhile.

### Hello, piano!

Before the first game, the child plays **five keys**, led by the fox. This takes half a minute, and tells the game how loud the piano is, how far it is out of tune, and whether the microphone works.
They are C, D, E, F and G from the middle C on. An unclear or wrong key is asked for again. If the keys disagree, the game takes the piano for tuned, and if they say half a semitone or more, an adult has to confirm it.
One value corrects the whole piano. A key which is far from the others stays harder to hear.
It is kept for the device, not for the child, and is offered again when the recognition gets unsure (another room, another piano).
In both screens the game first shows what to do, with a sound. From this it learns how late the device hears itself, and keeps that for this microphone as a start for the games, which measure it again.
Without a piano or without a microphone there is always another way: clapping, or the keys of the computer and the screen ([docs/GAMES.md](docs/GAMES.md#hello-piano-and-hello-hands)).

### What the microphone cannot do

* **How long a key is held** is not judged, as the end of a piano tone is hard to hear. The game shows the length; only the starts count. With MIDI it can be judged later.
* **Which finger or hand** played cannot be heard.
* **The pedal** blurs the tones. The game asks not to use it.
* **A TV or a sibling singing** next to the piano will lead to many "not sure", and now and then to a wrong verdict: while somebody talked, 1 in 40 right tones was called wrong in our trial.

### Timing

A tone or a clap is on time **within a quarter of a beat**, and never stricter than ±120 ms.
In a study with 37 children (Kertész and Honbolygó, 2023), first graders were on average 13–16% of a beat away from a metronome, with large differences between the children (survey, section 3). A quarter of a beat lets most of them pass. The tolerance shrinks slowly for whoever plays steadily, and an adult can widen it. In the first level, claps have half as much again, and it does not shrink.
The constant delay of the device and of the child is estimated from the last notes and taken out, for claps, the piano, the keys of the computer and the screen each on its own. It changes only between two tries, and a tempo which runs away does not count as a delay.
With made-up children, as unsteady as those of the study, a delay of 150 ms is learned after one to three phrases. The very first phrase is often judged unfairly, so it must not count as a mistake. An average first grader is then still told "off" in about 7 of 100 right phrases of eight notes, an unsteady one in about 25, unless an adult widens the tolerance. Swapped long and short notes never pass, but uneven eighths do in every second phrase: [docs/TIMING.md](docs/TIMING.md).
The songs of the first worlds have 80 to 120 beats a minute, where the children of the same study were steadier than at 150.
Two notes of a chord count as together within 150 ms, more at the start of world 4: 250 ms in its first three levels, a number of ours.

### How good it has to be

We measure it on recordings of the real piano, with the played keys written down ([docs/RECORDINGS.md](docs/RECORDINGS.md)):

| Measure | Goal |
|---|---|
| A right tone called wrong | below 1 in 200 |
| A right tone answered with "not sure" | below 1 in 30 |
| A wrong tone accepted (single notes) | below 1 in 30 |
| A wrong tone accepted (two hands) | below 1 in 10 |
| Error of the onset | below 30 ms for 95% |
| A clap not heard | below 1 in 50 |
| Something else taken for a clap, while the child counts aloud | below 1 a minute |

These goals are our guesses of what feels fair, not values from the literature. To show "1 in 200", at least 765 tones without a single error are needed, so some goals take many recordings. For two hands, the published results (Ewert et al., 2016; Wang et al., 2017) suggest that wrong extra notes will be the weakest point; so in worlds 4 and 5 a missing expected note always stops the song, but an extra one only when it is clearly heard.

**So far, on made-up answers from recorded tones** of two pianos which were held out ([docs/DECISION.md](docs/DECISION.md)): no right single tone was called wrong in 2240, as long as nobody talked; wrong ones were accepted in 1 of 116. But 1 of 12 right tones got "not sure", mostly the softest. With two hands, right answers got it in almost every second case, and a key too many was accepted in every third. The real piano is still to be measured.

**For claps, on recordings of people who were held out** ([docs/CLAPS.md](docs/CLAPS.md)): 5 of 480 were missed while nobody talked, and 8 of 480 while somebody counted 14 dB softer than the claps, but 31 of 480 at 8 dB softer. While clapping and counting, there were 6 false claps in 18 minutes; while only counting, 2.6 a minute, or 0.6 if the level of the claps is known and the voice is 12 dB softer. With the level from four claps instead of the true one, it is the same. No children and no phone were in these recordings. Even within the goals, about one phrase of eight claps in five has an error, so a game has to forgive a single one.

**Plan B:** if the network confuses neighbouring keys on your piano, the child plays each key of the world once, and the game also compares with these recorded sounds, as Cheng et al. (2008) did (survey, section 4). The rest of the game does not notice the difference.

# Software

## 10. Technical outline

A static web page, as *Learn by Boxing*: TypeScript, Vite, Vitest, no server, published on GitHub Pages.
It runs in the browser of a **computer, a tablet or a phone**, without an installation. It can also be put on the home screen. After the first complete visit, it works offline: [docs/OFFLINE.md](docs/OFFLINE.md).
We chose the web over Godot because one page serves all these devices, and because audio input, MIDI and music engraving are readily available there.

| | Computer | Android tablet, phone | iPad, iPhone |
|---|---|---|---|
| Browser | Chrome, Edge, Firefox, Safari | Chrome | Safari |
| Microphone | Yes | Yes | Yes, but see below |
| MIDI | Yes, not in Safari | Yes in Chrome | No |

**The risk is the iPhone and the iPad.** A report of December 2026 suggests that Safari may process the microphone for speech even when told not to. The game takes turns with the child instead of playing along (section 8), which should soften this, but only a test on a real device can tell. We have none for now, so Apple devices count as untested.

**The slowest device we test is a Samsung Galaxy A15**, an inexpensive phone. The network must handle 32 ms of sound in clearly less than 32 ms there. The figure of 6–8 ms was measured on a computer, so this is the first thing to measure in step 0. If it is too slow, phones use a smaller network or plan B; clapping needs no network and is not affected.

The network is downloaded once, during "Hello, piano!", or when the first game with a piano and the microphone starts, with a progress bar; afterwards it comes from the cache. With MIDI, and for clapping, it is never needed.

| Part | Contents | Built with |
|---|---|---|
| `src/hearing/` | The network, onsets, claps, tuning, decision; the decision is testable without a browser | AudioWorklet, ONNX Runtime Web in a web worker |
| `src/map/` | The main screen with the map of the five worlds, and how each looks ([docs/WORLDS.md](docs/WORLDS.md)) | Plain DOM and SVG |
| `src/main.ts`, `src/level/` | What a child opens: the screen of the level with its six sublevels ([docs/LEVEL.md](docs/LEVEL.md)) | The pictures of the games |
| `src/testpage.ts` | The page `test.html`, the test page of step 0: connects the microphone and the recognition with the parts of the page | |
| `src/live/` | What is heard right now, how loud, how late, and whether the device keeps up; readable from the music stand | Plain TypeScript, drawn with the pictures of the screen |
| `src/detailspanel.ts` | All numbers of the recognition, folded away, for developers | |
| `src/decisionpanel.ts` | Tries out the decision: choose the expected keys, and see the verdict | The same recognition |
| `src/keyspanel.ts` | Tries out the keys of the computer and of the screen, and the place to clap | Pointer events |
| `src/tuningpanel.ts` | Tries out the measurement of the tuning, with its numbers | The same recognition |
| `src/handspanel.ts` | Tries out the measurement of the claps, with its numbers | The same onset detector and classifier |
| `src/speed/` | Measures whether a device is fast enough for the network | The same network in a web worker of its own |
| `src/record.ts`, `src/recording/` | The page `record.html`, where an adult records what the page asks for, to measure the goals of section 9 | The same capture, a web worker of its own, the private files of the browser |
| `tools/evaluate/` | `npm run evaluate`: the goals of section 9 on the recordings, with the recognition of the game ([docs/RECORDINGS.md](docs/RECORDINGS.md#the-evaluation)) | Node.js, the same network |
| `src/input/` | Microphone, MIDI, keys: the same events | Web Audio, Web MIDI |
| `src/music/` | Songs: from the text to phrases with keys, hands, fingers, beats and tempo; testable without a browser | A small, strict parser of our own |
| `src/music/songs.ts` | Which songs there are, by the names of the files in `songs/`, and loads each one only when it is asked for | `import.meta.glob` of Vite |
| `src/music/notation.ts`, `staff.ts` | Draws phrases on the staff, and tells where each note, line and bar line is; colours, hides and moves single notes | [abcjs](https://github.com/paulrosen/abcjs) (MIT), chosen over VexFlow: [docs/ENGRAVING.md](docs/ENGRAVING.md) |
| `src/music/layout.ts`, `sheet.ts` | How large the notes are on each screen, which bars stand where, and how the lines turn over; the first without a browser | Plain TypeScript |
| `src/sound/` | The piano of the game: plays keys and phrases at exact times, tuned to the child's piano, and tells when all is quiet; recorded tones, or computed ones if the file cannot be had ([docs/SOUNDS.md](docs/SOUNDS.md)) | Web Audio |
| `src/sound/air.ts` | Who has the turn: when the microphone does not count, the ticks, and how late the game hears itself, which it learns from its own ticks ([docs/BEAT.md](docs/BEAT.md)) | Plain TypeScript |
| `src/game/frame.ts`, `rules.ts`, `game.ts` | The frame of all games: joins the rules, the judge, the beat, the sound and the hearing, and tells a game what there is to draw; without a browser ([docs/GAMES.md](docs/GAMES.md)) | Plain TypeScript |
| `src/game/stage.ts`, `stageplan.ts`, `foxactor.ts`, `foxview.ts`, `meadow.ts`, `landscapes.ts` | What all games show: the landscape, the staff, the fox; the shares of the screen and the way of the fox without a browser | SVG, a small 2D canvas, layers moved by CSS |
| `src/turning.ts` | Turns the page with the phone if its automatic rotation is off; how it is held is told without a browser ([docs/LEVEL.md](docs/LEVEL.md#turning-the-phone)) | Device Orientation, CSS |
| `src/game/waiting.ts` | What the page is doing while one waits: a ring that turns, and tiny words ([docs/GAMES.md](docs/GAMES.md#while-it-loads)) | CSS |
| `src/game/help.ts`, `helpsteps.ts`, `helpplan.ts`, `pianopicture.ts`, `hands.ts` | The help: how much of it, where it stands, the picture of the keys, the two hands; the second and third without a browser ([docs/GAMES.md](docs/GAMES.md#the-help)) | SVG, drawn in code |
| `src/game/heardcorner.ts`, `lastheard.ts` | The tone heard last; the second without a browser | SVG |
| `src/game/listening.ts`, `stars.ts` | The game plays and nobody is judged; which stars a sublevel brings; without a browser | Plain TypeScript |
| `src/music/band.ts` | What a band plays to any tune, and along with the child | Plain TypeScript |
| `src/game/gamepage.ts`, `sound.ts` | Opens a game: the sound, the microphone, the start, the pause, the questions | The same |
| `src/hello/` | "Hello, piano!" and "Hello, hands!": the scenes and the ways on, where things stand, both without a browser; the microphone; the page ([docs/GAMES.md](docs/GAMES.md#hello-piano-and-hello-hands)) | As the games |
| `src/gamespage.ts`, `src/games/trial.ts` | The page `games.html`, for developers, with a very plain game | The same |
| `src/game/beatpicture.ts`, `beatview.ts` | The visible beat: a ball which hops around a ring; the first without a browser | SVG |
| `src/beat.ts` | The page `beat.html`, for developers, to try out all of this | The same |
| `src/sounds.ts` | The page `sounds.html`, for developers, to listen to it | The same |
| `src/notes.ts`, `src/notes/` | The page `notes.html`, for developers: the songs and made-up music in all sizes, and on the whole screen as in a game, to look at the drawing | The same |
| `src/judge/` | Compares the events with the score, by the four kinds of rules of section 3 ([docs/JUDGE.md](docs/JUDGE.md)); the rules of section 4 as a state machine ([docs/REPETITION.md](docs/REPETITION.md)) | Plain TypeScript |
| `src/games/` | One small module per game: only how it looks and moves. It gets the notes and the verdicts, and never judges by itself | As below |
| `src/game/` | Fox, worlds, screens | SVG for the staff, a 2D canvas around it; no WebGL |
| `src/game/sprite.ts`, `coat.ts`, `foxpictures.ts` | The fox: which picture when, tied to the beat; the colours of its fur and scarf; loading and drawing. The first two without a browser ([docs/FOX.md](docs/FOX.md)) | Sprites in WebP, with a JSON file for each movement |
| `src/fox.ts` | The page `fox.html`, for developers, to look at the fox | The same |
| `tools/meadow/`, `public/meadow/`, `public/burrow/`, `public/river/`, `public/village/`, `public/mountain/` | Makes the layers of the five landscapes from the painted ones | Python |
| `src/game/things.ts`, `tools/things/`, `public/things/` | The things and animals: how large they are beside the fox, where they stand, loading; made from the paintings in `dev/pictures/` ([docs/PICTURES.md](docs/PICTURES.md)) | Plain TypeScript; Python |
| `tools/fox/`, `dev/` | Makes the sprites and the icons from the painting and the movements; for development only, never in the built page | Python; Blender only to try out actions of the 3D model |
| `src/who/` | Who is playing: the foxes of all children, a new one, its colours and name, deleting ([docs/SESSIONS.md](docs/SESSIONS.md)) | As the games |
| `src/parents/` | The page for the parents: what helps the child, what an adult can set, songs on paper ([docs/PARENTS.md](docs/PARENTS.md)) | `window.print` |
| `src/progress/` | The children of this device, what each has won, what is open and what comes next; how well each phrase went, and the morning round; how long a child has played | localStorage, as *Learn by Boxing* |
| `tools/songs/` | `npm run song`: whether a song fits its world, can be played by a child, has its rights, and fits on a phone; also in the tests ([songs/README.md](songs/README.md#what-is-checked)) | Plain TypeScript, Node.js |
| `songs/` | One text file per song, with phrases, fingers, source and rights ([how to write one](songs/README.md)) | ABC notation |
| `src/texts/`, `src/texts.ts` | The texts which children and parents read, one file for each language; which of them the fox says when ([docs/LANGUAGES.md](docs/LANGUAGES.md)) | Plain data |
| `src/language/` | Which languages there are, the choice, and loading only the chosen one | `import.meta.glob` of Vite |
| `src/developertexts.ts`, `src/developers.ts` | The texts of the pages for developers, only in English; opens these pages | Plain data |

* **The songs are data.** ABC notation is plain text which one can read, compare and correct, so a new song needs no programming.
* **Privacy.** The sound is processed in memory; it is never saved or sent. The only exception is the page for the test recordings: an adult starts it, reads first what is saved, and saves the files; it sends nothing either ([docs/RECORDINGS.md](docs/RECORDINGS.md)). As the repository is public, no recording with voices gets into it: a check runs before each commit.
* **Languages.** Fourteen, chosen at the very beginning and later by the button with the globe; English is the original ([docs/LANGUAGES.md](docs/LANGUAGES.md)). The **names of the notes** are a setting of their own: C D E F G A B; C D E F G A **H** (with B for B♭); or do re mi.

### Tests

* The recognition against recordings: `npm run evaluate` prints the table of section 9. In the tests, made-up recordings, and the published ones, which must not get worse than noted.
* The rules of repetition with made-up events: "a missed tone never moves on" is a test.
* Each song in `songs/`, by merely being there: what its world allows, complete bars, playable fingers, a source and a right, two bars at once on a phone.
* A robot which plays all fifty levels from the scores, in every game, with and without mistakes. So far, it plays the first one as many kinds of children, without a browser at each push, and by hand in Chrome ([docs/LEVEL.md](docs/LEVEL.md#the-robot)).

## 11. Sessions, and the page for the parents

### Sessions

As in *Learn by Boxing*, every child has a **session** of their own, chosen on the first screen. Only the language is asked before, once for each device. There are no accounts and no passwords.

* A new session lets the child choose the colours of their fox, so that who cannot read finds their own, and a name can be typed. The very first child is asked nothing, and plays at once with the painted fox. How it is built, and what belongs to the child and what to the device: [docs/SESSIONS.md](docs/SESSIONS.md).
* A session keeps: the child's own songs, the open levels and sublevels, the stars and their dates, for each phrase how well it went and when, for each note how quickly it is read, the names of the notes, and the tolerance of the rhythm.
* Every won phrase is saved at once. Whoever is called to dinner continues at the same phrase, with the same help: [docs/SESSIONS.md](docs/SESSIONS.md#nothing-which-was-won-gets-lost).
* Everything stays in the browser of this device. **"Back up & restore"** saves all sessions to a file, and merges such a file on another device: that is how a child moves from the tablet to the computer. How it merges, and what is in the file: [docs/BACKUP.md](docs/BACKUP.md). There is no automatic synchronization, since there is no server.
* **Safari may delete the data of a page which nobody has used for some time:** after seven days of use of the browser, says Apple; after 30, says its present code, and even that may end. On an iPhone or iPad, the game therefore explains how to put it on the home screen, where this is not expected to happen. The data does not move there by itself, but in a backup. On every device it asks the browser to keep the data, once something is won; in Firefox, only an adult can ask, as it shows a question. After each world, it reminds the parents of the backup. The rules of each browser: [docs/KEEPING.md](docs/KEEPING.md).

### The page for the parents

A page behind a small sum shows, for each child, how much it played lately, which levels are won, which notes are read quickly, which are mixed up, and which phrases are hard: in plain sentences, without marks, and nothing where too little is known.
There one can skip a part or a level, set the tolerance of the rhythm, repeat "Hello, piano!", back up, and print the songs to play without the computer. How it is built, and by which rules it tells: [docs/PARENTS.md](docs/PARENTS.md).

## 12. Rights

* **Songs:** each file names the composer with the year of death, or an old printed source, and is CC0 for our arrangement. A song is free for us if its authors died over 70 years ago. The old edition must be older than 95 years, as the page can also be opened in the USA. The tests check the years; whether they are true, a person has to check. To be looked at with special care: *Happy Birthday*, *When the Saints* and *Scarborough Fair*, which have well-known later versions.
* **Piano sounds, pictures and voices:** our own, or CC0. For the painting and the 3D model of the fox, see [docs/LICENSES.md](docs/LICENSES.md#the-fox); [the landscapes](docs/LICENSES.md#the-landscapes) have the same license.
* **Code:** MIT, as the repository.
* **The network:** the weights are not ours, and our MIT license must not seem to cover them. It has its own notice in `public/network/`; what we found is in [docs/LICENSES.md](docs/LICENSES.md).

## 13. The way there

The biggest risk comes first, and each step ends with something to try at the piano.

| Step | What | Done when |
|---|---|---|
| **0. The ears** | A bare page with online_amt and the clap detector: play or clap, and see what was heard. Tried with your acoustic piano on the computer and on the Galaxy A15; you record right and wrong tones | The goals of section 9 for single notes and claps are met on each of them, and we know how two hands do. Otherwise plan B |
| **1. One real level** | *Hot Cross Buns*, with all six sublevels, the repetition, and four games: Stepping stones, Hurdles, Hide and seek, The run | Your children play it, and want to play it again |
| **2. World 1** | Ten songs, Woodpecker, Fox detective, Sleeping bear, The fox's own song, the story of the meadow, stars, sessions with backup, the morning round; layouts for computer, tablet and phone | A child gets through the world without the help of an adult |
| **3. Worlds 2 and 3** | Bass clef, grand staff, black keys; their games | |
| **4. Worlds 4 and 5** | Two hands; the accompaniment with headphones or MIDI | The goals for two hands are met |
| **5. Release** | Languages, voices, the page for the parents, other pianos and devices | |

After step 1 we stop and look: what the children do there decides more than this document.

## 14. Open questions

Our assumption is in the last column; it holds unless you say otherwise.

| | Question | Why it matters | Assumed |
|---|---|---|---|
| 1 | How old are the children, and can they read? | Voices, tempo, the size of the steps | 5–10, not all can read |
| 2 | Is the piano acoustic or digital? | Digital with USB: MIDI makes the recognition nearly trivial | **Decided: acoustic**, with the microphone |
| 3 | Which phone and tablet do you have to test with? | Safari and Chrome treat the microphone differently | **Decided: Samsung Galaxy A15**, and the computer; no Apple device for now |
| 4 | Which names of the notes do they learn: B, H, or do re mi? | It is spoken in every level | H, as in German and Croatian |
| 5 | Do they have a teacher or a method book? | We could follow the same order | No |
| 6 | Must a whole phrase be repeated after one mistake, or from the missed note on? | Strictness against frustration | The whole phrase, 2–4 bars |
| 7 | Which of the games do your children like best, from the descriptions alone? | We build those first | The four of step 1 |
| 8 | Is the detective the story of the whole game, or only one of the games? | Pictures, texts and voices for 50 levels | The whole story, told briefly |
| 9 | Are the songs the ones your children know? | Knowing the tune helps the ear | The list of section 6 |
