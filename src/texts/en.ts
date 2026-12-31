// What children and parents see in the game, in English: the original, from which all other languages are translated, each in a file beside this
// one with the same keys. How to translate, and how to add a text: docs/LANGUAGES.md. The pages for the developers have theirs in
// `../developertexts.ts`.
//
// NOTE: Only data. Which phrase the fox says when stands in `../texts.ts`, so nothing has to be repeated here. `{…}` is filled in by the page: its
// name stays as it is, its place in the sentence is free. Nothing else is put together from pieces.
//
// NOTE: Apart from `says`, the reader is a parent, or a child who can read. Each text about a problem says first what is wrong, then what to do next. The names
// of the menus are those of Chrome, see https://support.google.com/chrome/answer/2693767 and https://support.google.com/chrome/answer/114662.

import { counted } from "../language/fill.ts";

export default {
  /** Whether there are spoken files in `public/voice/` (docs/VOICE.md). Without them, `false`: the words are only shown, and there is no loudspeaker to tap. */
  hasVoice: true,

  /** The names of the twelve keys from C on, as children learn them in this language: for the tone heard last, in the corner. As short as here. */
  notes: ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"],

  /**
   * All which the fox says aloud, and nothing else is spoken. A child hears it again and again, so: about two words, never more than four; the
   * same phrase in all games; at most four in one game or on one screen (a test counts them). Before adding one, look whether a picture does it.
   *
   * NOTE: After a change in a language with a voice, run `npm run voice` (docs/VOICE.md). A test tells which files are missing or old.
   */
  says: {
    /** The fox plays, and the child only listens. */
    listen: "Listen!",
    /** Now the child plays. */
    turn: "Your turn!",
    clap: "Clap along!",
    /** The same on a digital piano, as nobody hears claps then. */
    play: "Play along!",
    sing: "Sing along!",
    /** After a mistake, or if the microphone was not sure; friendly: the same once more. */
    again: "Once more!",
    /** The child has clapped before the beat, or after it. */
    early: "Too early!",
    late: "Too late!",
    /** Where the right key is, seen from the wrong one. */
    left: "Further left!",
    right: "Further right!",
    /** The child shall play or clap louder. */
    louder: "Louder!",
    /** After a part of a game, and at its end; "Bravo!" is only for the concert. */
    well: "Well done!",
    bravo: "Bravo!",
    /** "Hide and seek": a tone sounds, and the child guesses its key. Whose voice is it? */
    who: "Who's calling?",
    /** The same, and in "Echo valley": the child has struck another key. It costs nothing. */
    empty: "Wrong tone!",
    /**
     * The one who called; in "Fox detective", the wrong tone, the wrong rhythm or the right witness. And at the end, all of them. So best without "him" or
     * "her".
     */
    found: "Found it!",
    all: "All found!",
    /**
     * On the map, in a level and in the notebook: the glowing picture, which begins a game. In "Fox detective" 4 and 5: one of several pictures, as the
     * answer.
     */
    tap: "Tap the picture!",
    /** This game, level or world is not open yet: another one comes first. In the notebook: there is nothing here yet. */
    closed: "Not yet!",
    /** The child has won one, for its level. */
    star: "A star!",
    /** Several children play on this device, and each has a fox of its own. */
    fox: "Tap your fox!",
    /** For a new fox: its fur and its scarf. */
    colours: "Pick your colours!",
    /** The child needs help: the browser asks for the microphone, or a fox is to be deleted. */
    adult: "Ask a grown-up!",
    /** After some mistakes, over three pictures: slowly, once more, or a break? In "The fox's own song": one more song, or hear one again? */
    offer: "What now?",
    /** Whether really to begin the whole game from its start, as what was won in it is lost then. */
    anew: "All again?",
    /**
     * On the map, before noon: the fox greets the child, which has just sat down, over the picture of a rising sun. A tap on it plays some phrases of earlier
     * songs.
     */
    morning: "Good morning!",
    /** On the map, after ten minutes of playing: the fox yawns, over two pictures: have a break, or go on. A friendly suggestion, no order. */
    pause: "Time for a break!",
    /** "Woodpecker": it has just knocked one of three rhythms, which hang there as notes. The child claps the one which it was. */
    which: "Which one was it?",
    /**
     * "Sleeping bear": the child has clapped in a rest, and has woken the bear. Whispered and with a smile, as one hushes a child: "Shh!" as it is written in
     * your language.
     */
    hush: "Shh!",
  },

  /**
   * The microphone does not work, `src/input/problems.ts`: for an adult, on a card over the game. First what is wrong, then the steps, in this order: for all
   * devices, or for `android`, `apple` (iPhone and iPad) and `computer`. The words in “…” are those of the menus of Chrome, Android, Windows and macOS.
   */
  problems: {
    insecure: {
      title: "This page may not use the microphone, because its address is not secure.",
      steps: [
        "Look at the address of this page: it has to start with “https://”.",
        "If it starts with “http://”, change that to “https://”. If it starts with neither, type “https://” in front of it. Then open it again.",
      ],
    },
    unsupported: {
      title: "This browser does not let the page use a microphone.",
      steps: {
        android: [
          "If you opened the page from inside another app, such as a chat or e-mail app, open it in Chrome instead.",
          "If this is already Chrome, update it in the Play Store.",
        ],
        apple: [
          "If you opened the page from inside another app, such as a chat or e-mail app, open it in Safari instead.",
          "If this is already Safari, update the iPhone or iPad.",
        ],
        computer: ["Open the page in a current version of Chrome, Edge, Firefox or Safari."],
      },
    },
    /** The question of the browser was closed without an answer. */
    dismissed: {
      title: "The browser asked for the microphone, but got no answer.",
      steps: ["Turn on the microphone once more. When the browser asks, choose to allow it."],
    },
    denied: {
      title: "The browser does not allow this page to use the microphone.",
      steps: {
        android: [
          "In Chrome, tap ⋮ at the top right, then “Site controls”, then “Permissions”. Allow the microphone.",
          "If you do not find it there: tap ⋮, then “Settings”, “Site settings”, “Microphone”. If this page is listed as blocked, tap it and choose “Allow”.",
          "If it still does not work, Chrome itself may lack the permission: open the settings of the phone or tablet, then “Apps”, “Chrome”, “Permissions”, “Microphone”, and allow it.",
          "Then load this page again and turn on the microphone.",
        ],
        apple: [
          "Open the settings of the iPhone or iPad, look for your browser among the apps, and allow the microphone.",
          "Then load this page again and turn on the microphone.",
        ],
        computer: [
          "In Chrome or Edge, click the icon just to the left of the address of this page, then “Site settings” or “Permissions for this site”. Set the microphone to “Allow”.",
          "In another browser, look in its settings for the permissions of this page.",
          "Then load this page again and turn on the microphone.",
        ],
      },
    },
    deniedBySystem: {
      title: "This device does not allow the browser to use the microphone.",
      steps: {
        android: [
          "Open the settings of the phone or tablet, then “Apps”, “Chrome”, “Permissions”, “Microphone”, and allow it.",
          "Then load this page again and turn on the microphone.",
        ],
        apple: [
          "Open the settings of the iPhone or iPad, look for your browser among the apps, and allow the microphone.",
          "Then load this page again and turn on the microphone.",
        ],
        computer: [
          "On Windows, open “Settings”, “Privacy & security”, “Microphone”. Let apps, also desktop apps, use the microphone.",
          "On a Mac, open “System Settings”, “Privacy & Security”, “Microphone”, and switch on your browser.",
          "Then close the browser completely, open this page again and turn on the microphone.",
        ],
      },
    },
    missing: {
      title: "No microphone was found.",
      steps: {
        android: [
          "If you use a headset, unplug it or turn it off, so that the built-in microphone is used.",
          "Restart the phone or tablet, open this page again and turn on the microphone.",
        ],
        apple: [
          "If you use a headset, unplug it or turn it off, so that the built-in microphone is used.",
          "Restart the iPhone or iPad, open this page again and turn on the microphone.",
        ],
        computer: [
          "Many desktop computers have no microphone of their own. Plug one in, or a headset or webcam which has one.",
          "If one is there, check in the sound settings of the computer that it is switched on.",
          "Then turn on the microphone here once more.",
        ],
      },
    },
    busy: {
      title: "The microphone does not start. Another app may be using it.",
      steps: {
        android: [
          "End any phone or video call, and close apps which record sound or listen for your voice.",
          "Turn on the microphone here once more.",
          "If it still does not start, restart the phone or tablet.",
        ],
        apple: [
          "End any phone or video call, and close apps which record sound.",
          "Turn on the microphone here once more.",
          "If it still does not start, restart the iPhone or iPad.",
        ],
        computer: [
          "Close other programs and browser tabs which may use the microphone, such as Zoom, Teams or a recorder.",
          "If the microphone has a cable, unplug it and plug it in again.",
          "Turn on the microphone here once more. If it still does not start, restart the computer.",
        ],
      },
    },
    lost: {
      title: "The microphone was turned off, so the game cannot hear you any more.",
      steps: [
        "If the microphone or headset was unplugged or ran out of battery, connect it again.",
        "Turn on the microphone here once more. If the browser asks, allow it.",
      ],
    },
    silent: {
      title: "The microphone is on, but no sound comes from it.",
      steps: {
        android: [
          "Clap your hands once. If this message goes away, all is well.",
          "End any phone or video call, and close other apps which use the microphone.",
          "Swipe down from the top of the screen. If you see a button for the microphone access, make sure that it is on.",
          "This message goes away as soon as the sound is back. If it stays, turn the microphone off and on again here.",
        ],
        apple: [
          "Clap your hands once. If this message goes away, all is well.",
          "End any phone or video call, and close other apps which use the microphone.",
          "This message goes away as soon as the sound is back. If it stays, turn the microphone off and on again here.",
        ],
        computer: [
          "Clap your hands once. If this message goes away, all is well.",
          "Look for a mute button on the microphone, the headset or the keyboard, and switch the sound on.",
          "Check in the sound settings of the computer that the microphone is not muted.",
          "This message goes away as soon as the sound is back. If it stays, turn the microphone off and on again here.",
        ],
      },
    },
    broken: {
      title: "The microphone works, but the game cannot listen to it.",
      steps: [
        "Load this page again and turn on the microphone.",
        "If it happens again, update the browser, or try another one.",
      ],
    },
    unknown: {
      title: "The microphone could not be turned on, and we do not know why.",
      steps: [
        "Load this page again and turn on the microphone.",
        "If it does not help, restart the browser, then the device.",
        "If it still happens, please report it, together with the small text below.",
      ],
    },
  },

  /**
   * For the games, when we are not sure (`src/judge/doubt.ts`), for an adult, and only shown. They speak of what may help, never of what the
   * child did wrong, since we do not know it. "Me" is the device. Most of them also come in clapping games: if you have a word which fits playing and
   * clapping, take it instead of "play".
   */
  trouble: {
    unclear: "Please move me closer to the piano.",
    "some keys": "Please play all keys together, a little louder.",
    /** The child has struck the right note in another octave. */
    octave: "The same note, but higher or lower.",
    "other key": "Only this one key, please.",
    /** Somebody speaks beside the piano. */
    talking: "I hear better when it is quiet.",
    "missed one": "A little louder, please.",
    "lost sound": "This device is too busy: please close other apps.",
    "not heard": "Please play louder, or move me closer.",
  },

  /** Two buttons on the card "What now?", if the microphone was not sure: they lead to the two screens of `hello.titles`, so with the same words. */
  troubleOffer: {
    helloPiano: "🎤 Hello, piano!",
    helloHands: "🎤 Hello, hands!",
  },

  /**
   * The screens "Hello, piano!" and "Hello, hands!", in `src/hello/`: the game gets to know the piano, and how loud the child claps. For an adult.
   */
  hello: {
    /** The names of the two screens: one greets the piano, or the hands of the child. */
    titles: { piano: "Hello, piano!", hands: "Hello, hands!" },
    /** The browser holds the sound, so nobody could hear it. */
    stopped: "Tap me!",
    leave: "Leave",
    /** Over what only an adult can do. */
    adult: "For an adult",
    /** What stands before the question of the browser. */
    before: {
      place: "Put the device on the piano or beside it, and turn the sound on.",
      placeForHands: "Put the device about a step away from the child, and turn the sound on.",
      permission: "Your browser may ask for the microphone. Please allow it: the fox needs it to hear the child.",
      privacy: "The sound is only listened to on this device. It is never saved and never sent.",
      download: "The first time, up to 45 MB are loaded, best over Wi-Fi. Clapping needs no download.",
    },
    asks: "The browser asks for the microphone. Please choose “Allow”.",
    /** Buttons. "Yes, listen!": the microphone may be turned on. */
    choices: {
      listen: "🎤 Yes, listen!",
      "go on": "▶ Go on",
      again: "↻ Once more",
      yes: "✓ Yes, these keys",
      claps: "👏 Without a piano: clap",
      keys: "⌨ Without the microphone",
    },
    /** For whoever cannot see the pictures: which key to strike. `{key}` is its name, e.g., "C4"; `{number}` is from 1 to 5. */
    key: "Key {number} of 5: {key}, near the middle of the piano",
    /** The same: so many were heard. `{claps}` is from 0 to 4. */
    claps: "{claps} of 4 claps",
    /** `{count}` is mostly between 60 and 100. “Go on” is the button `choices["go on"]`. */
    confirm: {
      flat: counted({ one: "The piano sounds about {count} hundredth of a semitone too low.", other: "The piano sounds about {count} hundredths of a semitone too low." }),
      sharp: counted({ one: "The piano sounds about {count} hundredth of a semitone too high.", other: "The piano sounds about {count} hundredths of a semitone too high." }),
      question: "Were these the right keys, the five white ones from the middle C on? If you do not know, choose “Go on”.",
    },
    failed: {
      "too few": "Too few keys were heard clearly. Is it quiet, and the device close to the piano?",
      disagree: "The keys did not fit together. You can go on anyway.",
      "other keys": "These seem to have been other keys. The first one is the middle C, near the lock of the piano.",
      nothing: "No clap was heard. Is the microphone covered?",
      few: "Not four claps in a row were heard.",
      other: "There was much else to hear. Quiet helps.",
      soft: "The claps were hard to hear. Closer is better.",
      loud: "The claps were too loud. A step back helps.",
      uneven: "The claps were very different.",
    },
    /** A sentence of its own after one of `failed`, for the hands: the game can be played all the same. */
    anyway: "It works without it, too.",
    /** Megabytes. */
    loading: {
      some: "Only the first time: loading {loaded} of {total} MB.",
      unknown: "Only the first time: loading, {loaded} MB so far.",
      program: "Only the first time: loading 15 MB more.",
      ready: "All is loaded. Just some more seconds.",
    },
    /** What came of it, at the end. */
    done: {
      inTune: "The piano is in tune.",
      /** "Flat": a little too low; "sharp": a little too high. */
      flat: counted({ one: "The piano is a little flat ({count} hundredth of a semitone). That is no problem.", other: "The piano is a little flat ({count} hundredths of a semitone). That is no problem." }),
      sharp: counted({ one: "The piano is a little sharp ({count} hundredth of a semitone). That is no problem.", other: "The piano is a little sharp ({count} hundredths of a semitone). That is no problem." }),
      kept: "You can repeat this at any time.",
      notKept: "This browser keeps it only until the page is closed.",
      soft: "The piano is very soft here. Closer is better.",
      loud: "The piano is too loud here. Further away is better.",
      softClaps: "The claps are hard to hear. Closer is better.",
      loudClaps: "The claps are too loud. Further away is better.",
    },
    /** A digital piano on a cable, where the browser can do it: docs/MIDI.md. */
    midi: {
      offer: "🎹 A digital piano with a USB cable? Connect it here",
      asks: "The browser asks for MIDI devices: that is your digital piano. Please choose “Allow”.",
      /**
       * Nothing is connected, or it was not allowed. “USB to host” stands on the piano in English. “Once more” is the button `choices.again`, here and below.
       */
      steps: [
        "Connect the socket “USB to host” of the piano with this device, and switch the piano on.",
        "We then go on by ourselves. If not, close other music programs, and tap “Once more”.",
        "If you have blocked MIDI devices, allow them in the settings beside the address of this page.",
      ],
      high: counted({ one: "All these keys came {count} semitone higher than asked for.", other: "All these keys came {count} semitones higher than asked for." }),
      low: counted({ one: "All these keys came {count} semitone lower than asked for.", other: "All these keys came {count} semitones lower than asked for." }),
      question: "Were these the right keys, the first one the middle C? Then the fox gets used to it. If you do not know, choose “Once more”.",
      /** `{name}` is that of the piano, e.g., "Digital Piano". */
      done: "The fox hears the piano over the cable ({name}). To clap, tap any key.",
    },
    network: "The piano model could not be loaded. Is there a connection? Clapping works without it.",
  },

  /** What the page is doing while one waits: tiny, below the ring that turns, and only written. See `src/game/waiting.ts`. */
  waiting: {
    /** Before all else. */
    game: "Loading the game",
    microphone: "Opening the microphone",
    model: "Loading the piano model",
    modelSoFar: "Loading the piano model, {loaded} MB so far",
    modelOf: "Loading the piano model, {loaded} of {total} MB",
    /** ONNX Runtime. */
    program: "Loading the program which runs the piano model (15 MB)",
    start: "Starting the piano model",
    tones: "Loading the sound of the piano",
    pictures: "Loading the pictures",
    song: "Loading the song",
  },

  /** Around every game, in `src/game/gamepage.ts`. "▶", "🐾" and "☕" stay. */
  game: {
    loading: "The fox is coming …",
    /** A button. */
    start: "▶ Start",
    /** The same as a title, without the sign. */
    begin: "Start",
    /** For the button which stops the game for a while. */
    pause: "Pause",
    /** The title of the pause; also the picture with a moon when the fox yawns. */
    paused: "A break",
    goOn: "▶ Go on",
    leave: "Leave the game",
    /** In the pause, below the pictures: go on; begin this game from its start; leave it. "Yes": really from its start. */
    pauses: { goOn: "Go on", again: "All again", leave: "Leave", yesAgain: "Yes" },
    /** In the pause of the concert, without the microphone: a switch which tells how it is now. */
    band: { on: "With the band", off: "Without the band" },
    /** The phone is upright, and has to lie on its side. */
    turn: "Turn the phone!",
    /** A small button below it, for an iPhone, which asks before it tells how it is held. */
    mayTurn: "It does not turn?",
    /** The device cannot keep up. */
    late: "One moment …",
    lateHint: "This device is too busy: please close other apps.",
    /** Three buttons on the card "What now?": play this slowly, try it as before, or stop for a while. */
    choices: { game: "🐾 Slowly", again: "▶ Once more", break: "☕ A break" },
    back: "Back",
    /** For an adult. `{reason}` is from the browser or the program, often in English, so it needs a colon or brackets around it. */
    noMicrophone: "I cannot hear anything: {reason}",
    withKeys: "Play without the microphone",
    /** A digital piano on a cable is switched off or unplugged. */
    noPiano: "Where is the piano?",
    noPianoHint: "Please connect it and switch it on. Then we go on by ourselves.",
    connect: "Connect it anew",
    tryAgain: "Try again",
    /** The game could not be loaded. `{reason}` as above. */
    failed: "Something is missing: {reason}",
  },

  /** The map, `src/map/`: five worlds with ten levels each. */
  map: {
    /** The names of the worlds, as the title of the map. */
    worlds: { meadow: "The meadow", burrow: "The burrow", river: "The two river banks", village: "The village in the snow", mountain: "The mountain at night" },
    /**
     * For whoever cannot see the pictures: a level, with `{title}` of its song; and a world, a game or a clue in the notebook, with its name as `{world}`.
     * `{state}` is from `level.states`, `{stars}` is `level.stars`.
     */
    stop: "Level {number}, {title}: {state}, {stars}",
    world: "{world}: {state}",
    /** The button from a level to the map. */
    back: "To the map",
    /** For an adult, after a tap on `level.adult.open`: which level shall the child begin with? */
    opening: "For an adult: tap a level, and all up to it are open.",
    /** The button which ends it. */
    openingDone: "Done",
    /** Below a picture, at the start of a session: two or three phrases of earlier songs come back. */
    morning: "The morning round",
    /** For an adult, below the map, after the last level of a world: a sentence, a button, and what puts it away. */
    won: { note: "For an adult: a whole world is won. Keep a copy of it?", how: "Back up", later: "Not now" },
  },

  /** The screen of the level, `src/level/`: its games are pictures along a path. */
  level: {
    /**
     * The names of the games, below the pictures, for whoever can read. At most as long as "Stepping stones", or they touch each other on a phone.
     * What each is: DESIGN.md, section 3, "The games". The last five are the big adventures at the end of each world.
     */
    names: {
      listen: "Listen",
      burrows: "Hide and seek",
      detective: "Fox detective",
      echo: "Echo valley",
      stones: "Stepping stones",
      climbing: "Climbing tree",
      goosechase: "Goose chase",
      snowedtracks: "Snowed tracks",
      hurdles: "Hurdles",
      woodpecker: "Woodpecker",
      bear: "Sleeping bear",
      raft: "The raft",
      mill: "The mill",
      run: "The run",
      cub: "Mother and cub",
      ownsong: "The fox's song",
      concert: "The concert",
      race: "The race",
      maze: "The maze",
      rapids: "The rapids",
      sledge: "The sledge ride",
      northernlights: "Northern lights",
    },
    /** For whoever cannot see the pictures: of a game, a level, a world, a song or a clue. So take forms which fit all of them. */
    states: { done: "done", next: "comes next", open: "open", closed: "not open yet" },
    /** `{count}` is from 0 to 3. */
    stars: "{count} of 3 stars",
    /** For the button with the globe: here one chooses the language. */
    language: "Language",
    /** Over two large pictures, for whoever cannot see them: a child chooses one. */
    choose: "Which game?",
    /** Three pictures to choose from. `now` is for whoever cannot see the button: `{way}` is one of the three, so it stands apart, after a colon. */
    way: {
      title: "How do we play?",
      piano: "At the piano",
      claps: "Only clapping",
      keys: "Without the microphone",
      now: "How we play now: {way}. Change it",
      close: "Close",
    },
    adult: {
      title: "For an adult",
      /** They lead once more to the screens of `hello.titles`: the game listens. */
      piano: "Listen to the piano again",
      hands: "Listen to the claps again",
      /** It leads to the page for the parents, behind a sum. */
      parents: "The page for parents …",
      /** For a child who can play already. */
      open: "Open levels …",
      /** A page for developers, in English. */
      test: "Test page",
      /** Below the pictures, as long as it is so. */
      notKept: "For an adult: this browser stores nothing, so all is lost when the page is closed.",
      damaged: "For an adult: some stored data is damaged, and was put aside.",
      /** Another tab has a later version of the game, which has changed what is stored. */
      outdated: "For an adult: this page is old, and keeps nothing any more. Please load it again.",
    },
    /** On an iPhone or iPad, below the pictures: a sentence, a button, and what puts it away. */
    home: { note: "For an adult: this browser may delete the stars.", how: "What helps", later: "Not now" },
    /** `{reason}` is from the browser, often in English. */
    failed: "For an adult: the song could not be loaded. Is there a connection? ({reason})",
    tryAgain: "↻ Try again",
  },

  /** The first screen for several children, and the colours of the fox, `src/who/`. For whoever can read. */
  who: {
    title: "Who is playing?",
    add: "New fox",
    /**
     * Which fox it is, for a child without a name: `{fur}` is from `foxFurs`, `{scarf}` from `foxScarves`, each in the form which fits here.
     * It then stands for `{who}` below, as the name does. So write these texts such that neither has to be bent, e.g., "Playing now: {who}".
     */
    fox: "The {fur} fox with the {scarf} scarf",
    foxFurs: { orange: "orange", gold: "golden", silver: "silver", brown: "brown", night: "dark blue" },
    foxScarves: { blue: "blue", red: "red", yellow: "yellow", green: "green", pink: "pink" },
    /** The same alone, for the buttons which choose them. */
    furs: { orange: "orange", gold: "golden", silver: "silver", brown: "brown", night: "dark blue" },
    scarves: { blue: "blue", red: "red", yellow: "yellow", green: "green", pink: "pink" },
    /** The picture on the scarf, by the colour of the scarf. */
    signs: { blue: "a drop", red: "a heart", yellow: "a sun", green: "a leaf", pink: "a flower" },
    /** When it played last. "New": the child has not played yet; without telling a boy from a girl. `{count}` is 2 or more. */
    played: { never: "new", today: "today", yesterday: "yesterday", days: counted({ one: "{count} day ago", other: "{count} days ago" }) },
    /** For the pencil: another name and other colours. `{who}` is a name, or `fox` above. */
    change: "Change {who}",
    now: "{who} is playing. Change it",
    fur: "Fur",
    scarf: "Scarf",
    /** For the button of a scarf: `{scarf}` is from `scarves`, `{sign}` from `signs`. */
    scarfWithSign: "{scarf}, with {sign}",
    /** `{what}` is one of `furs`, or `scarfWithSign`. */
    taken: "{what} (another child has this fox)",
    name: "Name, if you like",
    nameHint: "It stays on this device, and in your backups.",
    go: "Play with this fox",
    done: "Done",
    back: "Back, and change nothing",
    adult: "For an adult",
    delete: "Delete this fox …",
    deleting: {
      title: "Delete {who} for good?",
      what: "The stars and all that was won with this fox will be lost, and nobody can bring them back. The other foxes keep theirs.",
      sum: "To delete, an adult solves this: {one} × {other} =",
      keep: "Do not delete",
      delete: "Delete for good",
    },
  },

  /** For an adult: how to put the game on the home screen of an iPhone or iPad, `src/keep/homepage.ts`. */
  home: {
    title: "Put Piano Fox on the home screen",
    close: "Close",
    why: "If nobody plays here for some time, perhaps only a week, this browser may delete all stars. From the home screen, this is not expected to happen.",
    apart: "The stars do not move there by themselves: the game on the home screen begins empty. So take them along in a backup.",
    /** The words in “…” are those of iOS and Safari, but in `open`: these are `level.adult.parents` and `parents.game.backup`, so with the same words. */
    steps: {
      backup: "Save a backup of all foxes to a file.",
      share: "Tap “Share”. If you do not see it, it is in the menu beside the address.",
      add: "Scroll down, and tap “Add to Home Screen”. If it is not there, tap “View More” first.",
      app: "If you see “Open as Web App”, leave it on. Then tap “Add”.",
      open: "Open the game with its new icon. There, tap the button in the upper right corner, then “The page for parents …” and “Back up & restore …”, and choose the file.",
    },
    backup: "Back up …",
    after: "From then on, always play from the home screen: what is won in the one does not get into the other.",
    never: "Do not remind me any more",
  },

  /** Backing up and restoring, `src/backup/`. For adults, so it is not spoken. */
  backup: {
    title: "Back up & restore",
    close: "Close",
    /** Before all else, so that no child gets there by accident. */
    gate: {
      title: "This is for an adult",
      sum: "To go on, an adult solves this: {one} × {other} =",
      goOn: "Go on",
      back: "Back to the game",
    },
    save: {
      title: "Back up",
      what: "One file with all foxes of this device: their names and colours, their stars, and how far each of them is.",
      names: "The file holds the names of the children, so keep it where only you can open it.",
      nothingSent: "Nothing is sent anywhere. To move to another device, bring the file there yourself.",
      device: "The tuning of the piano is not in it: each device finds that out itself.",
      nobody: "Nobody has played on this device yet, so there is nothing to back up.",
      button: "Save the file",
      /** On an iPhone or iPad, from the home screen. “Save to Files” is from iOS. */
      share: "Save the file …",
      shareHint: "Then choose “Save to Files”.",
      /** `{name}` is that of the file, `{reason}` is from the browser, often in English. “Downloads” is the folder, as the system calls it. */
      saved: "{name} was given to the browser. It is usually in the folder “Downloads”.",
      shared: "{name} was handed over.",
      failed: "The file could not be saved. ({reason})",
    },
    restore: {
      title: "Restore",
      what: "Choose the file of a backup, such as piano-fox-2026-12-29.json. You first see what is in it, and nothing changes before you say so.",
      button: "Choose a file …",
    },
    /** Whether the browser has promised to keep the data. */
    keep: {
      title: "Does this browser keep the stars?",
      yes: "Yes: it has promised to keep them, also when it runs out of room. Only you can delete them, in its settings.",
      no: "It has not promised it. It may delete them when it runs out of room, though this is rare. A backup helps.",
      unknown: "This browser does not tell. A backup helps.",
      apple: "It has not promised it. If nobody plays here for some time, it may delete them, perhaps after a week. The home screen helps, and a backup.",
      ask: "Ask the browser to keep them",
      refused: "The answer is no for now. Perhaps it is yes later, when the game is played often.",
      home: "How to use the home screen …",
    },
    /** After each of them, `nothingChanged` follows as a sentence of its own. */
    problems: {
      foreign: "This is not a backup of Piano Fox. Its name usually begins with “piano-fox”.",
      newer: "This backup comes from a newer version of Piano Fox. Load this page anew while you are online, and try again.",
      damaged: "This backup is damaged: perhaps it was not copied to its end. Copy it once more from the other device, or take an older one.",
      empty: "There is no fox in this backup.",
      huge: "This file is far too large for a backup of Piano Fox.",
      unreadable: "This file cannot be opened. Is it still there? If it is kept in the cloud, load it onto this device first.",
      noRoom: "This browser has no room for it.",
      nothingChanged: "Nothing was changed.",
    },
    look: {
      title: "What is in the file",
      /** `{day}` is a date as your language writes it, e.g., "29 December 2026". */
      saved: "Saved on {day}",
      unknownDay: "We do not know when it was saved.",
      notWhole: "Some of this file cannot be read, and is left out. All the rest is shown here.",
      /** Over three columns: what a child has here, what in the file, and what comes of both. */
      here: "On this device",
      there: "In the file",
      both: "Here and in the file",
      after: "Together",
      /** What happens to a child, below its fox. */
      onlyHere: "Only on this device: stays as it is.",
      onlyThere: "Not on this device: will be added, also if it was deleted here.",
      added: "Will be added.",
      same: "Stays as it is.",
      merged: "Both are put together: whatever was won here or there stays won.",
      /** `{name}` is that of the child, `{fox}` is `who.fox`. */
      sameName: "Another child is called {name}, too. Both stay.",
      otherFox: "Another child has the same fox. So that both find their own, this one becomes: {fox}.",
      twice: "Did the same child begin on both devices, each time with a new fox? Then it has two now. The one which is not needed can be deleted behind its pencil.",
      nothingNew: "All of this is on this device already.",
      add: "Add to this device",
      replace: "Or replace all here …",
      cancel: "Change nothing",
      done: "Done",
    },
    replace: {
      title: "Replace all on this device?",
      what: "Then only what is in the file is here. What was won on this device since then is lost, and nobody can bring it back.",
      /** Over the foxes to which it happens. */
      lost: "Will be deleted from this device",
      back: "Will be as in the file",
      comes: "Will be added",
      keep: "Do not replace",
      save: "First save what is here",
      really: "Replace for good",
    },
    done: { title: "Done!", all: "These foxes are on this device now:", play: "To the game" },
    /** What a child has reached, side by side with " · " between. "Phrases" are those of a song. `{when}` is from `who.played`. */
    reached: { stars: "Stars: {count}", won: "Games won: {count}", phrases: "More phrases won: {count}", nothing: "Nothing won yet", played: "Played: {when}" },
    /** Written into the file, for whoever opens it. It names `level.adult.parents` and `title`, so with the same words. */
    inFile: "A backup of the game Piano Fox. To restore it, open the game, tap the button in the upper right corner, then The page for parents, and then Back up & restore.",
  },

  /**
   * The page for the parents, `src/parents/`, behind the sum of `backup.gate`. Only for adults, plain and kind: no marks, and nothing which compares
   * children. The child stands above as its fox and its name, so no text has to name it.
   */
  parents: {
    title: "For parents",
    close: "Back to the game",
    private: "All of this stays on this device. Nothing is sent.",
    /** Over the foxes, if there are several. */
    who: "Which child?",
    /** For a child which has not played yet. */
    new: "Nothing has been played yet. What helps this child will stand here later.",
    /** Which level it is: `{world}` is from `map.worlds`, `{title}` that of its song. */
    level: "{world}, level {number}: {title}",
    lately: {
      title: "Played lately",
      /** `{when}` is from `who.played`, e.g., "yesterday". */
      last: "The last time: {when}",
      days: counted({ one: "In the last seven days: on {count} day", other: "In the last seven days: on {count} days" }),
      minutes: counted({ one: "In all, about {count} minute", other: "In all, about {count} minutes" }),
    },
    won: {
      title: "Levels won",
      none: "No level is won yet.",
      /** A tap on it shows which ones. */
      count: counted({ one: "{count} level is won", other: "{count} levels are won" }),
    },
    notes: {
      title: "Reading notes",
      /** `{notes}` is a list such as "C4, D4, and E4". */
      quick: "These notes are read quickly: {notes}",
      mixed: "These are sometimes mixed up:",
      /** Below a picture of the two notes, e.g., "C4 and D4". */
      pair: "{one} and {other}",
      help: "It may help to look at both together, to name them, and to play them in turn.",
      /** The names of the notes have a number, as in C4. */
      octaves: "C4 is the C in the middle of the piano. The number tells the octave.",
    },
    hard: {
      title: "Phrases which are still hard",
      what: "The last time, these did not go well yet. It may help to play them slowly together. The game also brings them back.",
      /** Below `level`, and above its notes. */
      phrase: "Phrase {number}",
    },
    skip: {
      title: "Helping on",
      what: "If something stays too hard, it can be left out. All which was won stays. For what is left out, there is no star.",
      /** Where the child is in a game: `{game}` is from `level.names`. */
      part: "{game}, part {number} of {of}",
      skipPart: "Leave out this part",
      partSkipped: "The part is left out. The game goes on with the next one.",
      gameSkipped: "The last part is left out, so this game is over.",
      /** `{level}` is the text `level` above. */
      next: "The next level: {level}",
      skipLevel: "Leave out this level",
      levelSkipped: "The level is left out. It stays open, and can be played at any time.",
      undo: "Undo this",
    },
    /** “…” are the phrases `says.early` and `says.late`, so with the same words. Below, three to choose from: how patient the game is. */
    rhythm: {
      title: "How exact is the rhythm?",
      what: "If the fox says “Too early!” or “Too late!” very often, the game can be more patient.",
      usual: "As usual",
      more: "More patient",
      most: "Very patient",
    },
    print: {
      title: "Songs on paper",
      what: "For playing without a screen.",
      song: "Song",
      fingers: "With the numbers of the fingers",
      button: "Print …",
      /** In small print below the notes: from which book the song is, mostly in English. */
      source: "Source: {source}",
    },
    game: {
      title: "The game",
      /** Below `level.adult.piano` and `level.adult.hands`. */
      listen: "This helps when tones or claps are often not heard.",
      backup: "Back up & restore …",
    },
    /** Small, at the end of the page: whose work is in the game. A tap opens the list, which is in English. */
    credits: "Credits",
  },

  /** The help in all games, `src/game/help.ts`. */
  help: {
    /** For the button. */
    open: "Show me my hands",
    title: "Your hands",
  },

  /** The corner with the tone heard last, `src/game/heardcorner.ts`, for whoever cannot see it. It tells what was heard, never whether it was right. */
  heard: {
    listening: "Nothing heard yet",
    "not listening": "The game itself sounds, so nobody listens now",
    keys: "Heard last: {keys}",
    clap: "Heard last: a clap",
    "a sound": "Heard last: a sound, but not clearly which",
  },

  /**
   * For whoever cannot see the round button which sounds something again: in "Hide and seek" a tone, in "Echo valley" some tones, in "Fox detective" the song.
   * Somebody "calls" with it.
   */
  hide: { again: "Hear the call again" },

  /** The page with all clues and songs which the child has won, `src/notebook/`: the fox is a detective, and writes them down. */
  notebook: {
    /** Its title, and the name of its button on the map. At most about 15 letters, as it stands beside other buttons. */
    title: "Notebook",
    /** Below one of two pictures, for a song: "Listen" (`level.names.listen`), or play it as one likes, with no beat and no mistakes. At most 17 letters. */
    play: "Play freely",
    /**
     * For whoever cannot see the heart beside a song which the child has made. A song with a heart is never lost. A second tap takes it away; the screen
     * reader tells whether it is there.
     */
    heart: "Give a heart",
  },

  /**
   * The game "The fox's own song", for its buttons, which show only pictures. The songs have numbers, the oldest one the lowest. `older` is also for the
   * pictures in "Fox detective" 4 and 5: each sounds a song, or the same one in another way.
   */
  own: { finish: "My song is ready", anew: "A new song", older: "Hear song {number} again" },

  /** What belongs to the voice, `src/voice/`. */
  voice: {
    /** For the loudspeaker beside the words of the fox. */
    again: "Say it again",
    /** The very first tap: before it, the browser lets nothing sound. */
    first: "Tap here to hear me",
    /** A switch, which tells how it is now. */
    on: "The fox speaks",
    off: "The fox is silent",
  },

  /** The visible beat of all games. */
  beat: {
    /** For whoever cannot see the picture of it. */
    label: "The beat",
    /** What one says between the beats when counting aloud: "one and two and". Very short, as it stands within a small circle. */
    and: "and",
  },

  /**
   * The small stories: what the fox says once before a level, and once after it is won. A child who does not read hears them, so: short, spoken words, at
   * most six. No sentence may tell more than the games do up to its level. A language may leave them out as a whole. What is in the pictures: docs/STORIES.md.
   */
  stories: {
    "2-01": { before: "Is the goose down here?", after: "Buzz! Only bees live here." },
    "2-02": { before: "Who's quacking down here?", after: "The mouse! Not the goose." },
    "2-03": { before: "It's dark! We need a star.", after: "Now we can see!" },
    "2-04": { before: "Oh no, the bridge is broken!", after: "Hooray, it holds!" },
    "2-05": { before: "Hello? Somebody's answering!", after: "That was only our echo!" },
    "2-06": { before: "The hare comes from the farm.", after: "The goose isn't there, either!" },
    "2-07": { before: "Somebody was here before us.", after: "Too big for a fox!" },
    "2-08": { before: "Psst! The rabbit knows something.", after: "The badger has big feet!" },
    "2-09": { before: "Badger, are you asleep?", after: "He's only snoring!" },
    "2-10": { before: "Look, he's walking in his sleep!", after: "He was asleep. It wasn't him!" },
  },
};
