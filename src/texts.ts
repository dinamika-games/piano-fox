// All texts of the page, in English. They are only
// data and nothing is put together from pieces, so that they can be translated
// in step 5 of TODO.md.
//
// NOTE: The reader is a parent, not a developer. Each text says first what is
// wrong, then what to do next. The names of the menus are those of Chrome, see
// https://support.google.com/chrome/answer/2693767 and
// https://support.google.com/chrome/answer/114662.

import type { Platform, Problem } from "./input/problems.ts";

export interface ProblemText {
  title: string;
  /** What to do, in this order; the same everywhere, or for each platform. */
  steps: readonly string[] | Readonly<Record<Platform, readonly string[]>>;
}

export const PROBLEM_TEXTS: Readonly<Record<Problem, ProblemText>> = {
  insecure: {
    title: "This page may not use the microphone, because its address is not secure.",
    steps: [
      "Look at the address of this page: it has to start with “https://”.",
      "If it starts with “http://”, or with neither, type “https://” in front of it and open it again.",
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
};

export const DETAILS_LABEL = "Details for a bug report:";

/** The parts of the page, from the top to the bottom, in `src/main.ts`. */
export const PAGE_TEXTS = {
  title: "🦊 Piano Fox",
  introduction: "No game yet: try out how well it hears you.",
  prepare: "Get ready",
  tryOut: "Try it out",
} as const;

/** Turning the microphone on and off, in `src/main.ts`. */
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
    "computer keys": "{key} (key of the computer)",
    screen: "{key} (on the screen)",
  },
  clap: "a clap",
  nothing: "no key",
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

/** Puts the values into the `{…}` of a text. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));
}

/** Under the page, as docs/LICENSES.md asks for; it links to the notice of the network. */
export const NETWORK_NOTICE =
  "The piano is recognized by online_amt of Dasaem Jeong, trained on the recordings of MAESTRO. For non-commercial use only; not under the license of Piano Fox.";

// NOTE: Provisional. How the notes are called becomes a setting, see section 10
// of DESIGN.md.
const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

/** The name of a key from its MIDI number: 60 is C4, the middle C. */
export function keyName(key: number): string {
  return `${NOTE_NAMES[key % 12]}${Math.floor(key / 12) - 1}`;
}
