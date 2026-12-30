// The texts of the pages for the developers, and of the one for recordings: only in English. What children and parents see in the game stands in
// `texts/`, in a file for each language: docs/LANGUAGES.md. NOTE: No module of the game may import this one.
//
// NOTE: The reader of `record.html` is a parent, not a developer.

import { fullNameOf, NOTES } from "./language/notenames.ts";

export { fill } from "./language/fill.ts";

export const DETAILS_LABEL = "Details for a bug report:";

/** The parts of the page, from the top to the bottom, in `src/testpage.ts`. */
export const PAGE_TEXTS = {
  title: "🦊 Piano Fox",
  introduction: "No game yet: try out how well it hears you.",
  prepare: "Get ready",
  tryOut: "Try it out",
} as const;

/** Turning the microphone on and off, in `src/testpage.ts`. */
export const MICROPHONE_TEXTS = {
  turnOn: "🎤 Turn on the microphone",
  turnOff: "Turn off the microphone",
  /** `{filters}` are names from `APPLIED_TEXTS`. */
  filtersOn: "⚠️ The browser did not switch off: {filters}. The page may hear less because of that.",
} as const;

/**
 * What is heard right now, in `src/live/`. `{…}` is filled in by `fill`.
 *
 * NOTE: To be read from the music stand, so the shorter the better. Good and bad must differ
 * by the words and the signs, not only by the colour.
 */
export const LIVE_TEXTS = {
  title: "What I hear",
  off: "The microphone is off.",
  /** Before the first clap. */
  readyForClaps: "Ready: clap your hands.",
  noTone: "–",
  certain: "{certainty}% sure",
  /** Of each key of a chord. */
  keyCertain: "{certainty}%",
  clap: "👏",
  claps: "Claps: {claps}",
  before: "Before:",
  otherSound: "No clap: something else ({certainty}%)",
  level: "Loudness",
  levelValue: "{level} dB",
  noLevel: "none",
  sound: {
    fine: "✅ Sound arrives",
    "too loud": "⚠️ Too loud: move away a little",
    "no sound": "❌ No sound at all",
  },
  delay: "Answer after",
  delayValue: "{seconds} s",
  usualDelay: "usually {seconds} s",
  load: "Computing",
  loadValue: "{ms} ms",
  loadOf: "of 32 ms; {percent}% of steps over {goal} ms",
  waiting: "Sound waiting",
  waitingValue: "{seconds} s",
  lost: "lost: {seconds} s",
  /** While something is off or not known yet. */
  unknown: "–",
  states: {
    starting: "⏳ Measuring …",
    "keeps up": "✅ This device keeps up",
    tight: "⚠️ This device only just keeps up",
    "too slow": "❌ Too slow: sound waits or is lost",
  },
  explain: "What do these numbers mean?",
  explanations: [
    "Sure: how sure the page is of the key or the clap. It is no exact probability.",
    "Loudness: 0 dB is the loudest which the microphone can take. While you play, the bar should move, but not reach the end.",
    "Answer after: from the strike until this page knows of it. The delay within the microphone and the device itself cannot be measured here, so the true one is a little longer. Whether a key was right or wrong takes about 0.1 s more.",
    "Computing: how long the device computes for each 32 ms of sound, on average over the last ten seconds. For the piano, at most 5 of 100 steps should take more than 20 ms. Claps need much less. A browser does not tell how busy the processor is, so this is what we can measure; other apps make it longer.",
    "Sound waiting: how far the page is behind the sound. Normally that is less than 0.1 s. If more than about 2.7 s wait, sound is lost.",
  ],
} as const;

/** What the browser says about the microphone, in `src/input/applied.ts`. */
export const APPLIED_TEXTS = {
  device: "Device",
  echoCancellation: "Echo cancellation",
  noiseSuppression: "Noise suppression",
  autoGainControl: "Automatic gain",
  sampleRate: "Sample rate",
  hertz: "{rate} Hz",
  channelCount: "Channels",
  unknown: "the browser does not say",
  filter: { off: "✅ off", on: "❌ on", unknown: "❓ the browser does not say" },
} as const;

/** The folded part for developers, in `src/detailspanel.ts`. `{…}` is filled in by `fill`. */
export const DETAILS_TEXTS = {
  notes: "How the notes are drawn, and how they fit on this screen",
  sounds: "How the piano of the game sounds",
  beat: "The beat, and who has the turn",
  games: "The frame of the games: the notes, the meadow and the fox",
  title: "Details for developers",
  needsTitle: "What this browser offers",
  needs: {
    secure: "Secure page",
    microphone: "Microphone can be asked for",
    worklet: "AudioWorklet",
    threads: "Several threads",
  },
  met: "✅ {need}",
  notMet: "❌ {need}",
  microphoneTitle: "The microphone, as the browser says",
  microphoneOff: "The microphone is off.",
  fellBack: "The browser refused to open the microphone as we asked, so its filters are as it likes them.",
  applied: "{name}: {value}",
  networkTitle: "The network and the sound",
  threads: "{state} (Threads: {threads})",
  report: "Level {level} dB, at 16 kHz {networkLevel} dB; heard until {seconds} s, lost since the start {lost} s",
  computing: "Computing for each 32 ms: {mean} ms, at most {max} ms, of that without the network {other} ms",
  sounding: "Sounding: {keys}",
  nothing: "nothing",
  strikes: "Keys heard",
} as const;

/** What the page says about the network which hears the piano. */
export const NETWORK_TEXTS = {
  loading: "Getting ready to hear the piano. The first time, this may take a minute.",
  ready: "Ready: play a key on the piano.",
  missing:
    "This copy of the page cannot recognize the keys of a piano, as a file is missing: network/piano.onnx. Everything else works. README.md tells how to get the file.",
  broken: "The keys of the piano cannot be recognized. Everything else works. Load this page again, or try another browser.",
} as const;

/**
 * The measurement of the speed, in `src/speed/`. `{…}` is filled in by `fill`.
 *
 * NOTE: `howJudged` and `figureUsed` tell which figure decides; keep them as
 * `judge` in `src/speed/statistics.ts` does it.
 */
export const SPEED_TEXTS = {
  title: "Is this device fast enough?",
  introduction:
    "This measures how long the device needs to recognize each 32 ms of sound. It makes its own sound, so you need neither the microphone nor a piano, and you will hear nothing. It takes ten minutes, since phones slow down when they get warm. Keep this page open and leave the device alone. Nothing is sent anywhere.",
  howJudged:
    "The goal: in every minute, 95 of 100 steps take less than 20 ms. The verdict uses the 95th percentile of the slowest full minute. The measurement with 1 thread decides, as the published page will have only one.",
  startOneThread: "Measure with 1 thread (this one decides)",
  startSeveralThreads: "Measure with several threads",
  trial: "Only 1 minute, to try it out",
  noSeveralThreads: "Several threads are not possible on this page.",
  stop: "Stop, and keep what was measured",
  loading: "Loading the network. This may take a minute.",
  fullSpeed: "At full speed for some seconds, to know the best case.",
  running: "Measuring at the pace of live sound. Please keep this page open.",
  progress: "{time} of {minutes} min, threads: {threads}. {current}",
  screenMayTurnOff:
    "The browser does not keep the screen on. Touch the screen now and then, as the measurement ends when it turns off.",
  copy: "Copy the result",
  copied: " Copied. Now paste it into a message.",
  copyByHand: " The browser does not allow it. The text is selected: copy it by hand.",
  reportTitle: "Piano Fox: speed of the network",
  verdicts: {
    met: "✅ Fast enough: the goal of 20 ms is met.",
    missed: "❌ Slower than the goal of 20 ms, but no live sound would have been lost.",
    behind: "❌ Too slow: it fell so far behind that live sound would have been lost.",
    tooShort: "⚠️ No verdict: less than one full minute was measured.",
    invalid: "⚠️ Not valid: the page went to the background or the screen turned off. Please measure again.",
  },
  figureUsed:
    "Figure used: the 95th percentile of the slowest full minute, {p95} ms in minute {minute}. It has to be below {goal} ms.",
  onlyTrial:
    "Only a trial (full minutes: {minutes}, threads: {threads}). What decides is {goalMinutes} minutes with 1 thread.",
  setup:
    "Device: {browser}\nProcessor threads: {processorThreads}, used: {threads}\nNetwork: {model}, {bytes} bytes, SHA-256 {hash}…; ONNX Runtime Web {runtime}; clock in steps of {clock} ms",
  endings: {
    running: "Still running.",
    done: "Measured to the end.",
    stopped: "Stopped early.",
    hidden: "Ended, as the page went to the background or the screen turned off.",
    failed: "The measurement broke down.",
  },
  figures:
    "median {median}, 95% {p95}, 99% {p99}, max {max} ms; over 20 ms {overGoal}, over 32 ms {overStep}",
  fullSpeedResult: "Full speed, {count} steps: mean {mean}, {figures}",
  minute: "Minute {minute}: {figures}; backlog {backlog} ms",
  partOfMinute: "Minute {minute} ({seconds} s only): {figures}; backlog {backlog} ms",
} as const;

// When something was struck, on the test page.
export const ONSET_TEXTS = {
  keys: "Struck (all frequencies)",
  claps: "Struck brightly, perhaps a clap (from 2 kHz)",
  first: "{seconds} s, +{strength} dB",
  next: "{seconds} s, {gap} ms after the last one, +{strength} dB",
  sounds: {
    clap: "👏 A clap at {seconds} s, {certainty}%",
    piano: "The piano at {seconds} s (a clap: {certainty}%)",
    "something else": "Something else at {seconds} s (a clap: {certainty}%)",
  },
  features:
    "The last one, at {seconds} s: {level} dB, jump {jump} dB, early {early}%, fade {fade} dB, 1–4 kHz {middle}%, brightness {brightness} octaves, peak {peak} dB, pitch {pitch}%, before {before} dB, above 2 kHz {brightBefore} dB, after {after} dB",
  strike: "{key} at {time} s, {certainty}%",
  strikeWithoutOnset: "{key} at about {time} s (no exact time), {certainty}%",
} as const;

/** How far the piano is out of tune, in `src/tuningpanel.ts`. `{…}` is filled in by `fill`. */
export const TUNING_TEXTS = {
  title: "Is the piano in tune?",
  introduction:
    "Old pianos are often a little flat, and then the page hears fewer keys. Play five single keys, and it measures how far yours is off, and corrects that. Play each key alone, hold it for about a second, and do not use the pedal.",
  needsMicrophone: "Turn on the microphone first.",
  start: "Measure my piano",
  stop: "Stop",
  play: "Play {key} and hold it ({number} of 5).",
  again: {
    soft: "That was too soft. Once more, please: {key}, a little louder.",
    unclear: "That was not one clear tone. Once more, please: {key}, alone.",
    "other key": "That sounded like another key. Once more, please: {key}.",
    disagrees: "{key} did not fit the other keys. Once more, please: {key}.",
  },
  failed: {
    "too few": "Too few keys were heard clearly, so nothing was changed. Is the room quiet, and the microphone near the piano?",
    disagree:
      "The keys are off by different amounts, so nothing was changed. If they were the right keys, the piano needs a tuner.",
    "other keys": "These seem to have been other keys, so nothing was changed. The first key is the middle C, near the lock of the piano.",
  },
  flat: "The piano is {cents} cents flat (100 cents are a semitone). Certainty: {certainty}%.",
  sharp: "The piano is {cents} cents sharp (100 cents are a semitone). Certainty: {certainty}%.",
  inTune: "The piano is in tune, to {cents} cents. Certainty: {certainty}%.",
  confirm:
    "That is half a semitone or more. Some old pianos are so far off, but it also happens if each key was played one too low or too high. Were these the right keys: C, D, E, F and G, from the middle C on?",
  confirmed: "Yes, use this",
  refused: "No, measure again",
  used: "The page corrects this from now on.",
  notStored: "This browser does not let the page keep it, so it holds only until the page is closed.",
  stored: "Measured on {date}, and kept on this device.",
  none: "Not measured yet: the page takes the piano for tuned.",
  forget: "Forget it: take the piano for tuned",
} as const;

/** How loud the child claps, in `src/handspanel.ts`. `{…}` is filled in by `fill`. */
export const HANDS_TEXTS = {
  title: "Hello, hands!",
  introduction:
    "If the page knows how loud your child claps, it takes less talking for claps. The child claps four times, evenly and as in the game, and everybody else is quiet. Put the device where it will stay.",
  needsMicrophone: "Turn on the microphone first.",
  start: "Start",
  startAgain: "Clap four times again",
  stop: "Stop",
  clap: "Clap four times!",
  heard: "👏 {claps} of 4",
  again: {
    nothing: "I heard no clap. Come a little closer, and clap four times!",
    few: "Those were not four in a row. Once more: clap four times, one right after the other!",
    other: "I heard something else, too. Shh, everybody! Now clap four times, without talking!",
    soft: "That was hard to hear. Come closer or clap louder, four times!",
    loud: "Oh, that was very loud! Go a step back, and clap four times!",
    uneven: "Some were loud and some were soft. Clap four times, all the same!",
  },
  failed: {
    nothing: "I heard no clap.",
    few: "I did not hear four claps in a row.",
    other: "There was too much else to hear.",
    soft: "The claps were hard to hear next to the noise of the room, so some may be missed.",
    loud: "The claps were too loud.",
    uneven: "The claps were too different.",
  },
  goOn: "It does not matter: we go on without it, and claps count however loud they are. But keep quiet while the child claps, as talking may count, too. You can try again at any time.",
  done: "Thank you! Now I know how loud you clap.",
  but: {
    soft: "But the claps are hard to hear next to the noise of the room, so some will be missed. Closer to the device is better.",
    loud: "But the claps are too loud for the microphone. A little further away is better.",
  },
  softer: "You clap more softly now, so from now on softer claps count, too.",
  none: "Not measured: claps count however loud they are.",
  level: "The usual clap has {level} dB. What is more than {softer} dB softer hardly counts.",
  lowered: "Since then, it was lowered to {level} dB, as the claps became softer.",
  stored:
    "Measured at {time}. It holds for this child, this microphone and this place, so it is forgotten after two hours. If you move the device or another child claps, do it again.",
  notStored: "This browser does not let the page keep it, so it holds only until the page is closed.",
  forget: "Forget it: claps count however loud they are",
} as const;

/** What the page listens for. Only one of the two at a time. */
export const MODE_TEXTS = {
  title: "What do you want to play?",
  choices: { piano: "🎹 The piano", clapping: "👏 Clapping" },
  now: {
    piano: "Now the page listens for the piano. Claps do not count.",
    clapping:
      "Now the page listens for claps. The piano does not count. You may count aloud. A loud tap on the table often counts, too.",
  },
} as const;

/** Right, wrong or not sure, in `src/decisionpanel.ts`. `{…}` is filled in by `fill`. */
export const DECISION_TEXTS = {
  title: "Right, wrong or not sure?",
  introduction:
    "Choose the key which you want to play, or several to play together. Then play it, or another one, and see what the page says. It asks for the same again and again. For a real piano, turn on the microphone first; without it, the keys of the computer and those on the screen work, too, see “Without a piano”. When you clap, there is nothing to choose.",
  choice: "Expected key {number}",
  noMore: "–",
  play: "Play {keys}.",
  clapNow: "Clap once.",
  clapped: "👏 I heard your clap",
  listedClap: "A clap at {seconds} s, {certainty}%",
  listedUnclearClap: "Not sure whether it was a clap, from {seconds} s on. Heard: {heard}",
  results: { right: "✅ Right", wrong: "❌ Another key", "not sure": "🤔 Not sure: once more, please!" },
  listed: {
    right: "Right ({expected}) at {seconds} s, {certainty}%. Heard: {heard}",
    wrong: "Not {expected}, at {seconds} s, {certainty}%. Heard: {heard}",
    "not sure": "Not sure whether {expected}, from {seconds} s on. Heard: {heard}",
  },
  heard: {
    microphone: "{key} {certainty}%",
    midi: "{key} (digital piano)",
    "computer keys": "{key} (key of the computer)",
    screen: "{key} (on the screen)",
  },
  clap: "a clap",
  nothing: "no key",
} as const;

/** The page `games.html`, for the developers. */
export const GAMES_PAGE_TEXTS = {
  title: "🦊 The games",
  game: "Game",
  games: { listen: "Listen", stones: "Stepping stones", hurdles: "Hurdles", burrows: "Hide and seek", run: "The run", concert: "The concert", trial: "only the frame, very plain" },
  tones: { label: "Notes", five: "C D E F G, all of world 1", three: "C D E, as in Hot Cross Buns" },
  frame: "For the plain game, and the music of Listen, Hurdles, The run and The concert",
  hint: "Listen: the fox runs through the song while the game plays it, three times; there is nothing to do. Stepping stones: play the note on the next stone, and the fox jumps there. Hurdles: clap each note when it is due; the space bar, any other key of the piano, or a tap anywhere on the screen does it, too. Hide and seek: one tone sounds, and you guess its key, from C to the next C; the fox runs to its burrow. The round button, or the space bar, sounds the tone again. The run: play the notes of the song with the beat; the flower tells that the note was right, the paw print below that it came in time. The concert: the whole song at its own tempo; after a mistake it goes on from the same phrase, and when all is played, the band plays it once more. The plain game only tries out the frame: the fox stands on the note to be played, and jumps on. On the keys of the computer, A S D F G are C D E F G, in the other games the space bar is a clap, and Escape is the pause.",
  rules: {
    label: "Rules",
    song: "in time: phrase by phrase",
    concert: "in time: the concert",
    reading: "waiting: each note until it is right",
    clapping: "in time, clapped",
    woodpecker: "echo, clapped",
    listen: "only listening",
    ear: "echo: find the tones, without notes",
    free: "free: nothing is judged",
  },
  song: "Music",
  player: { label: "Who plays", you: "you", right: "the computer, all right", mistakes: "the computer, with mistakes" },
  microphone: "Microphone",
  fingers: "Fingers",
  stuck: "As after five mistakes: with the help",
  open: "Open the game",
  hello: { piano: "Hello, piano!", hands: "Hello, hands!" },
  back: "← To the test page",
} as const;

/** The keys of the computer and of the screen, in `src/keyspanel.ts`. `{…}` is filled in by `fill`. */
export const KEYS_TEXTS = {
  title: "Without a piano",
  introduction:
    "To try it out, play with the letters of the computer: the middle row has the white keys, beginning with A, and the row above has the black ones. The arrows to the left and to the right move by an octave, and the space bar is a clap. Or tap here, also with several fingers.",
  lower: "◀ Lower",
  higher: "Higher ▶",
  range: "{from} to {to}",
  clap: "👏 Clap here",
} as const;

/** The page which shows how notes are drawn, `notes.html`. For developers. */
export const NOTES_TEXTS = {
  example: "Music",
  phrase: "Phrase",
  size: "Distance of the lines",
  bars: "Bars in a line",
  fingers: "Fingers",
  all: "all",
  hint: "Touch a note: it changes its colour, then hides, then moves up, then is as before. Turn the device: it stays so.",
  tooWide: "This does not fit into the width: choose fewer bars, or a smaller size.",
  touched: "Key {key}, {start} beats after the start of its phrase.",
  back: "To the test page",
  /** The whole screen, as a game will share it out. */
  stage: {
    open: "Show it as in the game",
    close: "✕ Close",
    next: "Next note ▶",
    again: "↺ Phrase again",
    play: "Go on by itself",
    rhythm: "Only the rhythm",
    turn: "Please turn the phone: the notes need more width.",
    turnIcon: "📱↻",
    hands: "Here will be the two hands, with the finger to use.",
    details: "{device}, {width} × {height}: lines {size} pixels apart, {lines} lines of music, {slots} seen at once",
    devices: { wide: "Computer or tablet", tall: "Tablet upright", phone: "Phone" },
    blind: "the next line is not seen in time",
    noFingers: "no room for the fingers",
    tooLarge: "it does not fit",
  },
} as const;

/** The page to listen to the piano of the game, `sounds.html`. For developers. */
export const SOUNDS_TEXTS = {
  title: "🦊 The piano of the game",
  hint: "Each button plays at once, and stops what sounded before. Listen on the loudspeaker of the phone, and with headphones.",
  states: {
    waiting: "Nothing was loaded yet.",
    loading: "Loading the tones …",
    sounding: "🔊 It sounds.",
    quiet: "🤫 All is quiet.",
    stopped: "🤫 Stopped, and quiet after {ms} ms.",
  },
  problem: "The recorded tones could not be loaded, so these are computed: {reason}",
  stop: "■ Stop",
  play: "▶ Play",
  examples: {
    title: "Examples",
    all: "All keys, from the lowest to the highest",
    far: "Low and high in turn",
    chords: "Chords, for one hand and for two",
    again: "The same key again and again",
    long: "One long, low tone",
  },
  key: { title: "One key", label: "Key" },
  phrase: { title: "A phrase", music: "Music", phrase: "Phrase", tempo: "Beats a minute" },
  setting: {
    title: "Setting",
    tuning: "Off by {cents} hundredths of a semitone",
    measured: "As your piano was measured",
    inTune: "In tune",
    computed: "Computed tones, as if the file could not be loaded",
  },
  back: "To the test page",
} as const;

/** The page to try out the tick, the visible beat and the turns, `beat.html`. For developers. */
export const BEAT_TRIAL_TEXTS = {
  title: "🦊 The beat, and who has the turn",
  hint: "Choose what to play, then start. After the count-in, play or clap along. Without the microphone, the keys of the computer do as well: A to K are white keys, and the space bar is a clap.",
  what: {
    label: "Play",
    nothing: "Nothing: only the beat",
    song: "The first phrase of Hot Cross Buns: E D C",
    claps: "Eight claps, one on each beat",
  },
  tempo: "Beats a minute",
  ticks: "The tick sounds",
  first: "The fox plays it first",
  still: "Hold still, as for people who asked their device for less motion",
  microphone: "Listen with the microphone",
  start: "▶ Start",
  stop: "■ Stop",
  pause: "❚❚ Pause",
  states: {
    idle: "Ready.",
    loading: "Loading …",
    fox: "🦊 The fox plays, and nobody listens.",
    child: "🎹 Your turn.",
    waits: "🎹 The beat waits for you.",
    ended: "Over: {right} right, {mistakes} not right.",
    paused: "Stopped, as the page was left or paused. Start again.",
    failed: "It did not work: {reason}",
  },
  delays: "The loudspeaker is {output} ms late, says the browser. The microphone hears the tick {measured}.",
  measured: "{delay} ms after it was planned",
  notMeasured: "– not known yet, or it does not hear it",
  counts: "Heard while the fox played, and not counted: {ignored}. Counted on your turn: {counted}. Unclear: {unclear}.",
  sizes: "In the sizes of a phone and of a computer:",
  back: "To the test page",
} as const;

/** The page `fox.html`, for the developers. */
export const FOX_TEXTS = {
  title: "🦊 The fox",
  hint: "The fox in the sizes of the game, as a sprite: a picture painted beforehand. The line is the ground.",
  loading: "Loading the fox …",
  loaded: "Pictures in {file}: {frames}, drawn {pixels} pixels high.",
  problem: "The fox could not be loaded: {reason}",
  sizes: { phone: "Phone, {height} pixels", computer: "Computer, {height} pixels" },
  grounds: { meadow: "On the meadow", white: "On white" },
  setting: {
    title: "Setting",
    sprite: "Movement",
    tempo: "Beats a minute",
    fur: "Colour of the fur",
    scarf: "Colour of the scarf",
    still: "Hold still, as for people who asked their device for less motion",
  },
  back: "To the test page",
} as const;

/** The page for recording at the real piano, `record.html`. For an adult who reads little music. */
export const RECORDING_TEXTS = {
  /** On the test page, with the way to the other one. */
  link: {
    title: "Record at your piano",
    introduction:
      "For adults: a page which asks you to play and clap, and saves the sound on this device. With it, we measure how well the game hears your piano. Nothing is recorded before you start it there.",
    open: "Open the page for recording",
  },
  title: "🦊 Recording at your piano",
  back: "To the test page",
  consent: {
    title: "For adults: please read this first",
    points: [
      "What: you play and clap what this page shows, and it saves the sound of the microphone, together with what you were asked to do. Every sound in the room is on it, also voices.",
      "When: only from “Record” until the red bar at the top goes away, mostly less than a minute at a time. In between, the microphone is on, but nothing is saved.",
      "Where: in this browser, on this device. This page sends nothing to anybody. It has no server for that.",
      "Then: you save all of it as one file in your downloads, and decide who gets it. You can delete single recordings, or all of them, at any time.",
      "Along with the sound: the date, the kind of device and browser, the name of the microphone and its settings, and what this page knows about the tuning of your piano. No names of people, unless you write them into a note.",
      "The parts where somebody speaks are marked, and go into a folder of their own. They are not meant for the public. Whoever can be heard should agree.",
    ],
    accept: "I am an adult, I have read this, and I agree.",
    start: "🎤 Turn on the microphone and begin",
  },
  parts: {
    keys: { title: "Each key", about: "The most important part: silence, the keys for the tuning, then each key once, and soft and loud." },
    claps: { title: "Clapping and counting", about: "Clapping alone, with counting aloud, and counting without clapping." },
    tunes: { title: "Short tunes", about: "Three tunes, each once right and once with mistakes which the page asks for." },
    child: { title: "With a child", about: "A child claps, counts aloud and plays. It shows how much louder its claps are than its voice." },
    sounds: { title: "Talking and noise", about: "Playing while somebody talks or makes noise, and the same without playing." },
    hands: { title: "Two hands", about: "Two and three keys at once, right and with mistakes which the page asks for." },
    moreTones: { title: "More tones", about: "Only if there is time: so many tones that rare errors would show." },
    moreClaps: { title: "More clapping", about: "Only if there is time: so many claps that rare errors would show." },
  },
  part: "{number}. {title}",
  /** `{minutes}` with the pauses. */
  minutes: "about {minutes} min",
  progress: "{done} of {all} done",
  finished: "✅ done",
  startPart: "Start",
  continuePart: "Go on",
  allTime:
    "All parts take about {minutes} minutes. Do them on different days if you like, from the top to the bottom. Each part is worth something by itself.",
  setup:
    "Put the device where it will be when a child plays, such as on the music stand, and leave it there. Take a thick cover off. Close the windows, and take the foot off the pedal.",
  tasks: "Single tasks and recordings",
  recorded: "recorded",
  notRecorded: "–",
  skipped: "skipped",
  open: "Open",
  unchecked: "Not checked: how did it go?",
  task: "{part}, {number} of {all}",
  seconds: "{seconds} s",
  record: "⏺ Record",
  recordAgain: "⏺ Record another one",
  already: "You have already recorded this. Another one is kept beside it, so more helps.",
  skip: "Skip",
  overview: "Overview",
  who: { title: "Who does it?", adult: "an adult", child: "a child" },
  slower: "Slower, please",
  /** The bar at the top. */
  bar: {
    off: "The microphone is off. Nothing is being saved.",
    on: "The microphone is on. Nothing is being saved.",
    recording: "⏺ RECORDING",
    left: "{seconds} s left",
  },
  stop: "⏹ Stop",
  getReady: "Get ready: {seconds}",
  middleC: "middle C",
  picture: "Orange: play now. Striped: comes next.",
  nothingToDo: "👂",
  rest: "–",
  clap: "👏",
  knock: "✊",
  level: "How loud",
  tooLoud: "⚠️ Too loud for the microphone. Move the device a little further away.",
  noSound: "⚠️ No sound comes from the microphone. Clap once.",
  review: {
    title: "Did it go as asked?",
    all: "What counts is that you played what lit up. Being a little early or late does no harm.",
    allClaps: "What counts is that you clapped each time, and not more. Being a little early or late does no harm.",
    allSounds: "What counts is that it was as described, and that nobody played or clapped otherwise.",
    yes: "✅ Yes, next",
    again: "🔁 No, delete it and do it again",
    different: "Keep it, but it was not as asked",
    differentHint: "Good for mistakes by children. If you know, write what was different, such as “F instead of E, the third tone”. No names, please.",
    note: "Note",
    listen: "Listen to it",
    voices: "Somebody can be heard speaking or singing",
    lost: "⚠️ {seconds} s of sound were lost. Better do it again.",
    tooLoud: "⚠️ It was too loud for the microphone in places. Better do it again, with the device further away.",
    silent: "⚠️ Hardly anything can be heard. Check the microphone, and do it again.",
    ends: {
      complete: "",
      stopped: "It was stopped early.",
      "broken off": "⚠️ It broke off, as the page was closed or left, or the microphone went away. Better do it again.",
    },
  },
  partDone: {
    title: "“{title}” is done. Thank you!",
    text: "Go on, or do the rest another day. The recordings stay in this browser, but only a saved file is safe: a browser may delete what it keeps.",
    next: "Go on: {title}, about {minutes} min",
    allDone: "That was the last part.",
  },
  files: {
    title: "Your recordings",
    none: "There are no recordings on this device yet.",
    count: "{count} recordings, {megabytes} MB, {voices} of them with voices.",
    save: "💾 Save them all as one file",
    preparing: "Preparing the file: {percent}%",
    saved:
      "The browser now puts “{name}” into your downloads. Look there for it, and that it has about {megabytes} MB, before you delete anything here. Then copy it to the computer, e.g., with a USB cable.",
    unchecked: "{count} not checked yet: open them and tell how it went.",
    deleteAll: "🗑 Delete them all",
    reallyDeleteAll: "Really delete all recordings here? A file which you saved stays.",
    yesDelete: "Yes, delete",
    no: "No, keep them",
    delete: "Delete",
    /** The name of the archive, and of its text for people. */
    archive: "piano-fox-recordings-{time}",
    readme:
      "Recordings for Piano Fox, made on {time} with {device}.\n\nEach recording is a pair: the sound (.wav) and what was asked (.json).\nThe format is described in docs/RECORDINGS.md of Piano Fox.\n\nvoices/     somebody speaks, sings or counts: do not publish these\nno-voices/  nobody was meant to speak; listen before you publish them\n",
  },
  off: "Turn off the microphone",
  on: "🎤 Turn on the microphone",
  problems: {
    storage: "This browser cannot keep recordings on this device. Use a current Chrome, and not a private window.",
    full: "There is no space left. Save the recordings, delete them here, and go on.",
    little: "Only {megabytes} MB are free for this page. All parts together need about {needed} MB.",
    failed: "Something went wrong. Load this page again; finished recordings are kept.",
  },
} as const;

/** What to do in each task of `src/recording/plan.ts`, under its `text`. */
export const TASK_TEXTS: Readonly<Record<string, { title: string; text: string }>> = {
  silence: { title: "Silence", text: "Be as quiet as you can, and let the room be as it is. This is to know its noise." },
  "five-keys": {
    title: "Five keys for the tuning",
    text: "Play each key when it turns orange, alone, and let it ring until the next one. Begin with the middle C, the C closest to the middle of the piano.",
  },
  "keys-high": {
    title: "Each key, from the middle C upwards",
    text: "All keys one after the other, also the black ones, from the middle C to the right. Play each one when it turns orange.",
  },
  "keys-low": {
    title: "Each key, up to the middle C",
    text: "All keys one after the other, also the black ones. Begin at the E far on the left: it is the second E to the left of the middle C. Play each one when it turns orange.",
  },
  "keys-soft": {
    title: "White keys, very softly",
    text: "Only the white keys, from the E far on the left to the right, as softly as you can while they still sound. If one stays mute, just go on.",
  },
  "keys-loud": { title: "White keys, loudly", text: "The same white keys once more, now loudly, as a child does it with fun." },
  "four-claps": { title: "Four claps", text: "Clap once at each light, as you usually clap." },
  claps: { title: "Clapping evenly", text: "Clap at each light. Say nothing." },
  "claps-counting": { title: "Clapping and counting", text: "Clap at each light, and count aloud with it: one, two, three, four, one, two … In your own language." },
  counting: { title: "Counting without clapping", text: "Do not clap. Count aloud with the lights: one, two, three, four, one, two … In your own language." },
  "claps-rhythm": { title: "Clapping a rhythm", text: "The same rhythm six times: long, long, short, short, long. Clap at each light. Say nothing." },
  "claps-rhythm-counting": {
    title: "Clapping a rhythm and counting",
    text: "The same rhythm: long, long, short, short, long. Clap at each light, and count aloud with it: one, two, three-and, four.",
  },
  knocking: { title: "Knocking on the table", text: "Knock on a table with your knuckles or your palm at each light, about as loud as you clap." },
  tune: { title: "A short tune", text: "Play each key when it turns orange. Say nothing." },
  mistakes: {
    title: "The same tune with mistakes",
    text: "The page makes the mistakes: just play what turns orange, also if it sounds wrong, and nothing at “–”. Do not correct it.",
  },
  "tune-talking": {
    title: "A tune while somebody talks",
    text: "Play each key when it turns orange. Meanwhile somebody talks next to you all the time. If you are alone, talk yourself.",
  },
  talking: { title: "Only talking", text: "Do not play. Read something aloud, or talk with each other, next to the piano, in the language of your children." },
  singing: { title: "Only singing", text: "Do not play. Sing any song next to the piano." },
  "tune-noise": {
    title: "A tune with noise in the room",
    text: "Play each key when it turns orange. Meanwhile somebody walks around, moves a chair or puts dishes away, without talking. If you are alone, tap with your foot.",
  },
  noise: { title: "Only noise", text: "Do not play, and do not talk. Walk around, move a chair, open a door, put dishes away." },
  pairs: { title: "Two keys at once", text: "One key with each hand, both at the same time. The left hand lies from C to G below the middle C, the right hand from the middle C to G." },
  "pairs-mistakes": {
    title: "Two hands with mistakes",
    text: "The hands lie as before. The page makes the mistakes: just play all keys which turn orange, sometimes one, sometimes three.",
  },
  "three-keys": { title: "Three keys at once", text: "Play all three keys at the same time. The hands lie as before." },
  "up-and-down": { title: "Up and down", text: "Five white keys up and down, again and again, one finger for each. It is faster: once your hand has it, do not look at each light." },
};

/** Under the page, as docs/LICENSES.md asks for; it links to the notice of the network. */
export const NETWORK_NOTICE =
  "The piano is recognized by online_amt of Dasaem Jeong, trained on the recordings of MAESTRO. For non-commercial use only; not under the license of Piano Fox.";

/** The name of a key from its MIDI number: 60 is C4, the middle C. */
export const keyName = (key: number): string => fullNameOf(key, NOTES);

/** Without the number of the octave: 60 is C. */
export const noteName = (key: number): string => NOTES[key % 12];
