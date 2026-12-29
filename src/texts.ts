// All texts of the page, in English. They are only
// data and nothing is put together from pieces, but for `WRONG_TONE_TEXTS`, so that they can be
// translated in step 5 of TODO.md.
//
// NOTE: What the fox says is also spoken, from files made beforehand: after a change of such a text, run
// `npm run voice` (docs/VOICE.md). A test tells which files are missing or old.
//
// NOTE: The reader is a parent, not a developer. Each text says first what is
// wrong, then what to do next. The names of the menus are those of Chrome, see
// https://support.google.com/chrome/answer/2693767 and
// https://support.google.com/chrome/answer/114662.

import type { Platform, Problem } from "./input/problems.ts";
import type { Trouble } from "./judge/doubt.ts";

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

/**
 * For the games, when we are not sure (`src/judge/doubt.ts`). They speak of what the game heard, never of what the child
 * did wrong, since we do not know it. In clapping games, say "clap" instead of "play".
 */
export const TROUBLE_TEXTS: Readonly<Record<Trouble, string>> = {
  unclear: "I heard something, but not clearly. Put me a little closer to the piano, or play a little louder.",
  "some keys": "I heard only some of the keys. Can you play them all a little louder, and at the same moment?",
  octave: "I heard this note, but higher or lower. Let us look for the place of this one.",
  "other key": "I heard a tone, but I am not sure which one. Once more, please, only this key.",
  talking: "I hear many voices. When it is quiet around us, I can hear the piano better.",
  "missed one": "I think I missed a tone. Please play this one once more, a little louder.",
  "lost sound": "This device is too busy to hear every tone. It is not your fault! An adult can close other programs and tabs.",
  "not heard": "I heard nothing here. If you played it, try it a little louder, or put me closer to the piano.",
};
/** What to do at an offer, `why: "not sure"`. */
export const TROUBLE_OFFER_TEXTS = {
  title: "My ears are not so good today. You did nothing wrong!",
  again: "Go on",
  helloPiano: "“Hello, piano!” once more",
  helloHands: "“Hello, hands!” once more",
  /** They earn no stars in reading and songs. */
  keys: "Play on the keys of the computer or on the screen",
  break: "Take a break. We go on right here.",
} as const;

/**
 * The screens "Hello, piano!" and "Hello, hands!", in `src/hello/`.
 *
 * NOTE: `says` is what the fox says to the child: whole sentences without `{…}`, to be spoken as they are, one file for each
 * (the task "Spoken instructions" of TODO.md). All of them go through `say` in `src/hello/hellopage.ts`. The other texts are for an adult.
 */
export const HELLO_TEXTS = {
  says: {
    piano: {
      welcome: "Hello! I am the fox. May I listen to your piano?",
      shows: "First I play. Look and listen!",
      firstKey: "Now you! Play the key with the dark dot.",
      nextKey: "Yes! And now this one.",
      /** After three tries which were not clear: we leave that key out, and do not talk about it. */
      anotherKey: "And now this one, please.",
      again: {
        soft: "That was very soft. Once more, a little louder!",
        unclear: "My ears got mixed up. Once more, only this one key.",
        disagrees: "I want to hear this one once more, please.",
        "further left": "I heard another key. This one is further to the left.",
        "further right": "I heard another key. This one is further to the right.",
      },
      nobody: "Look at the little piano: the arrow shows where the key is.",
      /** A digital piano on a cable. */
      gone: "I cannot hear your piano. Is it switched on?",
      confirm: "I want to ask an adult something.",
      failed: "My ears are not so good today. You did nothing wrong!",
      loading: "Thank you! My ears are still growing. Play something, and I will hop!",
      done: "Thank you! Now I know your piano.",
    },
    hands: {
      welcome: "Hello! I am the fox. May I listen to your hands?",
      shows: "First I clap. Look and listen!",
      clap: "Now you! Clap four times.",
      heard: "Yes! Go on!",
      again: {
        nothing: "I heard no clap. Come a little closer, and clap four times!",
        few: "Once more: clap four times, one right after the other!",
        other: "Shh, everybody! Now clap four times, without talking!",
        soft: "Come closer, or clap a little louder. Four times!",
        loud: "Oh, that was loud! Go a step back, and clap four times!",
        uneven: "Once more: clap four times, all the same!",
      },
      failed: "My ears are not so good today. You did nothing wrong! We can play anyway.",
      done: "Thank you! Now I know your hands.",
    },
    asks: "One moment! An adult has to say yes here.",
    opening: "I am pricking up my ears …",
    goOn: "Good, let us go on!",
    silent: "It is so quiet! An adult can look why.",
    nobodyForLong: "I hear nothing yet. We can also play in another way!",
    trouble: "I cannot hear you today. That does not matter: we can play anyway!",
    stopped: "Tap me, and we go on!",
  },
  leave: "Leave",
  adult: "For an adult",
  /** What stands before the question of the browser. */
  before: {
    place: "Put the device on the piano or next to it, where it will stay. Turn the sound on.",
    placeForHands: "Put the device where it will stay, about a step away from the child. Turn the sound on.",
    permission: "Your browser may now ask for the microphone. Please allow it: the fox needs it to hear the child.",
    privacy: "The sound is only listened to on this device. It is never saved and never sent.",
    download: "The first time, up to 45 MB are loaded, so best over Wi-Fi. Clapping needs no such download.",
  },
  asks: "The browser asks for the microphone, mostly at the top of the screen. Please choose “Allow”.",
  choices: {
    listen: "🎤 Yes, listen!",
    "go on": "▶ Go on",
    again: "↻ Once more",
    yes: "✓ Yes, these keys",
    claps: "👏 Without a piano: clap",
    keys: "⌨ Without the microphone",
  },
  /** For whoever cannot see the pictures. `{key}` is the name of the key. */
  key: "Key {number} of 5: {key}, near the middle of the piano",
  claps: "{claps} of 4 claps",
  confirm: {
    flat: "The piano sounds about {cents} hundredths of a semitone too low.",
    sharp: "The piano sounds about {cents} hundredths of a semitone too high.",
    question: "Some old pianos are so far off, and then the fox gets used to it. But it sounds the same if the child played the keys beside the right ones. Were these the right keys, the five white ones from the middle C on? If you do not know, “Go on” takes the piano for tuned.",
  },
  failed: {
    "too few": "Not enough keys were heard clearly. A quiet room helps, and the device close to the piano. You can go on anyway: the fox then takes the piano for tuned.",
    disagree: "The keys did not fit together. Either some were other keys, or the piano is unevenly out of tune; then some keys will be heard less well. You can go on anyway.",
    "other keys": "These seem to have been other keys. The first one is the middle C, near the lock of the piano. If they were right, the piano is too far out of tune for the fox: then clap, or play on this device.",
    nothing: "No clap was heard. Is the microphone the right one, and not covered?",
    few: "Not four claps in a row were heard.",
    other: "There was much else to hear, such as talking. It may count as claps, so quiet helps.",
    soft: "The claps were hard to hear beside the noise of the room, so some may be missed.",
    loud: "The claps were too loud for the microphone. A step back helps.",
    uneven: "The claps were very different.",
  },
  /** After "failed" for the hands. */
  anyway: "It works without it, too: then claps count however loud they are.",
  loading: {
    some: "Loading what the fox needs to hear the piano: {loaded} of {total} MB. This is only needed the first time.",
    unknown: "Loading what the fox needs to hear the piano: {loaded} MB so far. This is only needed the first time.",
    program: "The model is here. Now the program which runs it is loaded, 15 MB more. This is only needed the first time.",
    ready: "All is loaded. Getting it ready takes some more seconds.",
  },
  done: {
    inTune: "The piano is in tune.",
    flat: "The piano is a little flat ({cents} hundredths of a semitone). The fox has got used to it.",
    sharp: "The piano is a little sharp ({cents} hundredths of a semitone). The fox has got used to it.",
    kept: "You can repeat this at any time, for example with another piano.",
    notKept: "This browser does not let the page keep it, so it holds only until the page is closed.",
    soft: "But the piano is very soft here. Closer to it, the fox hears better.",
    loud: "But it is too loud for the microphone. A little further away, the fox hears better.",
    softClaps: "But the claps are hard to hear beside the noise of the room. Closer to the device, the fox hears better.",
    loudClaps: "But the claps are too loud for the microphone. A little further away, the fox hears better.",
  },
  /** A digital piano on a cable, where the browser can do it: docs/MIDI.md. */
  midi: {
    offer: "🎹 A digital piano with a USB cable? Connect it here",
    asks: "The browser asks for MIDI devices: that is your digital piano. Please choose “Allow”. Firefox calls it an add-on for this page. Then neither a microphone nor a download is needed.",
    /** Nothing is connected, or it was not allowed. */
    steps: [
      "Connect the piano with this device by a USB cable: from the socket “USB to host” of the piano, on a phone or tablet with an adapter. Switch the piano on.",
      "As soon as it is there, we go on by ourselves. If not: close other music programs, and then tap “Once more”. Firefox may have to be restarted after the piano was switched on.",
      "If MIDI devices were blocked for this page, allow them in the settings beside its address, and load the page anew.",
    ],
    high: "All these keys came {semitones} semitones higher than asked for.",
    low: "All these keys came {semitones} semitones lower than asked for.",
    question: "A digital piano can be set so, with “Octave” or “Transpose”; 12 semitones are an octave. Or the child played other keys. The first one is the middle C, near the middle of the piano. Were these the right keys? Then the fox gets used to it. If you do not know, choose “Once more”.",
    done: "The fox hears the piano over the cable ({name}), without the microphone. In the games for clapping, the child taps any key.",
  },
  network: "What the fox needs to hear a piano could not be loaded. Is the internet connection working? Clapping, and playing on this device, work without it.",
} as const;

/** What the page is doing while one waits: tiny, below the ring that turns, and only written. See `src/game/waiting.ts`. */
export const WAITING_TEXTS = {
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
} as const;

/** Around every game, in `src/game/gamepage.ts`. */
export const GAME_TEXTS = {
  loading: "The fox is coming …",
  start: "▶ Start",
  startHint: "The first tap switches on the sound.",
  pause: "Pause",
  paused: "A little break",
  goOn: "▶ Go on",
  leave: "Leave the game",
  /** In the pause, below the pictures. */
  pauses: { goOn: "Go on", again: "From the beginning", leave: "Out of the game", yesAgain: "Yes, all anew" },
  /** Something is won already. */
  asksAgain: "Really play all of it anew?",
  turn: "Please turn the phone sideways. The notes need the room.",
  late: "One moment, my ears are catching up …",
  lateHint: "You did nothing wrong. For an adult: this device is too busy, so I hear the piano too late. Please close other programs and tabs. Then we go on by ourselves, and this phrase starts again.",
  offer: "This one is a tough nut! What shall we do?",
  choices: { game: "🐾 Look for the notes, without the beat", again: "▶ Once more", break: "☕ Take a break" },
  done: "All done! Well played.",
  back: "Back",
  noMicrophone: "I cannot hear anything: {reason}",
  withKeys: "Play on the keys of the computer",
  /** A digital piano on a cable is switched off or unplugged. The same words as in "Hello, piano!". */
  noPiano: HELLO_TEXTS.says.piano.gone,
  noPianoHint: "For an adult: the digital piano is not connected any more. As soon as it is there, we go on by ourselves, and nothing is lost.",
  connect: "Connect the piano anew, or use the microphone",
  tryAgain: "Try again",
  failed: "Something is missing: {reason}",
  ready: "Clap once, and we go on.",
  /** On a digital piano. */
  readyByKey: "Play any key, and we go on.",
} as const;

/** The screen of the level, `src/level/`. What the fox says there stands in `says`, whole sentences without gaps, to be spoken later. */
export const LEVEL_TEXTS = {
  says: {
    /** The next step, when it comes for the first time. */
    next: {
      listen: "Hello! Tap the rabbit, and we listen to the song.",
      ear: "Who calls there? Tap the burrow, and we look!",
      eye: "Now over the river! Tap the stones.",
      beat: "Now we clap and jump! Tap the hurdle.",
      phrases: "Now you play the song, bit by bit. Tap the running fox!",
      concert: "All my friends are waiting for your concert. Tap them!",
    },
    goOn: "We are not done here yet. Tap the big picture, and we go on!",
    closed: "First comes the big picture. I am standing on it!",
    notes: "Your first star! You can play the notes.",
    beat: "Two stars! You played the whole song.",
    heart: "Three stars! Now you know this song by heart.",
    byFinger: "Well played! At a real piano, you can win stars, too.",
    forTheStar: "Now play the concert at the piano, and win the stars!",
    anotherDay: "A new day! Play the concert once more, all by yourself, and win the third star.",
    tomorrow: "The third star is still asleep. Come back another day! Or tap what you like best.",
    allDone: "You can do all of it! Tap what you like best.",
    needsPiano: "Everything for clapping is done. For the others, we need a piano: tap up there!",
    noSong: "I cannot find the song!",
  },
  /** Below the pictures, for whoever can read. */
  names: { listen: "Listen", ear: "Hide and seek", eye: "Stepping stones", beat: "Hurdles", phrases: "The run", concert: "The concert" },
  /** For whoever cannot see the pictures. */
  states: { done: "done", next: "comes next", open: "open", closed: "not open yet" },
  stars: "{count} of 3 stars",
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
    piano: "Listen to the piano again",
    hands: "Listen to the claps again",
    backup: "Back up & restore …",
    test: "Test page",
    /** Below the pictures, as long as it is so. */
    notKept: "For an adult: this browser stores nothing, so all is lost when the page is closed. A private window, or no room?",
    damaged: "For an adult: some stored data is damaged. It was put aside, not deleted, and the game goes on with the rest.",
  },
  /** On an iPhone or iPad, below the pictures. */
  home: { note: "For an adult: this browser may delete the stars.", how: "What helps", later: "Not now" },
  failed: "For an adult: the song could not be loaded. Is there a connection? ({reason})",
  tryAgain: "↻ Try again",
} as const;

/** The first screen for several children, and the colours of the fox, `src/who/`. `says` is spoken, all else is for whoever can read. */
export const WHO_TEXTS = {
  says: {
    who: "Who is playing? Tap your fox!",
    new: "This is your new fox! Tap the colours you like, and then the arrow.",
    change: "Tap the colours you like, and then the tick.",
    delete: "Stop! Please fetch a grown-up.",
  },
  title: "Who is playing?",
  add: "New fox",
  /** For whoever has no name: which fox it is. */
  fox: "The {fur} fox with the {scarf} scarf",
  furs: { orange: "orange", gold: "golden", silver: "silver", brown: "brown", night: "dark blue" },
  scarves: { blue: "blue", red: "red", yellow: "yellow", green: "green", pink: "pink" },
  signs: { blue: "a drop", red: "a heart", yellow: "a sun", green: "a leaf", pink: "a flower" },
  /** When it played last. */
  played: { never: "new", today: "today", yesterday: "yesterday", days: "{count} days ago" },
  change: "Change {who}",
  now: "{who} is playing. Change it",
  fur: "Fur",
  scarf: "Scarf",
  scarfWithSign: "{scarf}, with {sign}",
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
} as const;

/** For an adult: how to put the game on the home screen of an iPhone or iPad, `src/keep/homepage.ts`. */
export const HOME_TEXTS = {
  title: "Put Piano Fox on the home screen",
  close: "Close",
  why: "If nobody plays here for some time, perhaps only a week, this browser may delete all stars. From the home screen, this is not expected to happen.",
  apart: "The stars do not move there by themselves: the game on the home screen begins empty. So take them along in a backup.",
  steps: {
    backup: "Save a backup of all foxes to a file.",
    share: "Tap “Share”. If you do not see it, it is in the menu beside the address.",
    add: "Scroll down, and tap “Add to Home Screen”. If it is not there, tap “View More” first.",
    app: "If you see “Open as Web App”, leave it on. Then tap “Add”.",
    open: "Open the game with its new icon. There, tap the button in the upper right corner, “Back up & restore …”, and choose the file.",
  },
  backup: "Back up …",
  after: "From then on, always play from the home screen: what is won in the one does not get into the other.",
  never: "Do not remind me any more",
} as const;

/** Backing up and restoring, `src/backup/`. For adults, so it is not spoken. */
export const BACKUP_TEXTS = {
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
    /** On an iPhone or iPad, from the home screen. */
    share: "Save the file …",
    shareHint: "Then choose “Save to Files”.",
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
    saved: "Saved on {day}",
    unknownDay: "We do not know when it was saved.",
    notWhole: "Some of this file cannot be read, and is left out. All the rest is shown here.",
    here: "On this device",
    there: "In the file",
    both: "Here and in the file",
    after: "Together",
    onlyHere: "Only on this device: stays as it is.",
    onlyThere: "Not on this device: will be added, also if it was deleted here.",
    added: "Will be added.",
    same: "Stays as it is.",
    merged: "Both are put together: whatever was won here or there stays won.",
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
    lost: "Will be deleted from this device",
    back: "Will be as in the file",
    comes: "Will be added",
    keep: "Do not replace",
    save: "First save what is here",
    really: "Replace for good",
  },
  done: { title: "Done!", all: "These foxes are on this device now:", play: "To the game" },
  /** What a child has reached. */
  reached: { stars: "Stars: {count}", won: "Games won: {count}", phrases: "More phrases won: {count}", nothing: "Nothing won yet", played: "Played: {when}" },
  /** Written into the file, for whoever opens it. */
  inFile: "A backup of the game Piano Fox. To restore it, open the game, tap the button in the upper right corner, and then Back up & restore.",
} as const;

/** The help in all games, `src/game/help.ts`. */
export const HELP_TEXTS = {
  /** For the button. */
  open: "Show me my hands",
  title: "So your hands lie on the keys",
  showKeys: "Look below: these are the keys.",
  /** On a phone with two staffs, only the whole piano has room, very small. */
  showButton: "Look below: there are the keys. The hand up there shows them large.",
} as const;

/** The corner with the tone heard last, `src/game/heardcorner.ts`, for whoever cannot see it. It tells what was heard, never whether it was right. */
export const HEARD_TEXTS = {
  listening: "Nothing heard yet",
  "not listening": "The game itself sounds, so nobody listens now",
  keys: "Heard last: {keys}",
  clap: "Heard last: a clap",
  "a sound": "Heard last: a sound, but not clearly which",
} as const;

/** The game "Stepping stones", `src/games/steppingstones.ts`. */
export const STONES_TEXTS = {
  begin: "Help the fox across! Play the note on the first stone.",
  back: "There you are again! Let us start from the bank.",
  waits: "Take your time! If you have played, I did not hear it.",
  /** Never any blame: it was our ears. */
  unsure: "My ears were not quick enough. Once more, please!",
  won: "Across, with dry paws!",
  helped: "Across! Another river like this one comes later.",
  lessHelp: "Across! Later once more, without the picture of the keys.",
  allWon: "All rivers crossed! The water lilies are in bloom.",
} as const;

/** The game "Hurdles", `src/games/hurdles.ts`. Nothing is said while the child claps. */
export const HURDLES_TEXTS = {
  begin: "Read and clap each note!",
  /** On a digital piano, as nobody hears claps then. */
  beginByKey: "Read each note, and play it on any key you like!",
  watch: "Listen, and look at the notes. This is how it goes.",
  countAlong: "Now you! Count along!",
  /** The first mistake of a try, then `again`. */
  mistakes: {
    "too early": "Oops, that clap was a little too early.",
    "too late": "Oops, that clap was a little too late.",
    missing: "Oops, one note had no clap.",
    "too many": "Oops, there was a clap where no note is.",
  },
  again: "Once more!",
  /** Never any blame: it was our ears. */
  unsure: "My ears missed something. Once more, please!",
  gettingToKnow: "Now I know how your claps sound here. Once more, please!",
  won: "Hop, hop, hooray! That was the right rhythm.",
  lessHelp: "Well done! Now with less help.",
  otherHalf: "Well done! Now the other half.",
  allWon: "All hurdles taken! What a rhythm!",
} as const;

/** The game "The run", `src/games/therun.ts`. Nothing is said while the child plays. */
export const RUN_TEXTS = {
  begin: "Play the notes with the beat, and the fox runs along!",
  listen: "Listen, and look at the notes. This is how it goes.",
  now: "Now you!",
  /** After a mistake: the missed note and the one before it. */
  find: "First only these notes, without the beat.",
  toThePhrase: "Found! Now from the start, with the beat.",
  /** A wrong tone has its words in `wrongToneText`. */
  mistakes: {
    "too early": "The right note, but a little too early.",
    "too late": "The right note, but a little too late.",
    missing: "I heard nothing at this note.",
  },
  /** Never any blame: it was our ears. */
  unsure: "My ears missed something. Once more, please!",
  gettingToKnow: "Now I know how your piano sounds here. Once more, please!",
  hesitated: "All the right notes! Once more, together with the beat!",
  won: "What a run! That was right, all of it.",
  lessHelp: "Well done! Now with less help.",
  otherHalf: "Well done! Now the other half.",
  allWon: "All the way to the end! You can play the song.",
} as const;

/** "Listen", `src/games/listen.ts`: nobody has to do anything. */
export const LISTEN_TEXTS = {
  ...RUN_TEXTS,
  hear: ["Listen! The fox runs through your new song.", "Once more! Clap along, if you like.", "And now with the whole band! Sing along!"],
  heard: "",
  allWon: "Now you know how it goes!",
} as const;

/** "The concert", `src/games/concert.ts`. */
export const CONCERT_TEXTS = {
  ...RUN_TEXTS,
  begin: "Your concert! Play the song for your friends.",
  toThePhrase: "Found! Now on with the concert, from here.",
  won: "Well done! On with the concert!",
  allWon: "Bravo! The whole song!",
  hear: ["And now the band plays your song for you!"],
  heard: "Bravo! What a concert!",
} as const;

/** The game "Hide and seek", `src/games/hideandseek.ts`. The fox says each of them once in a game, and no more. */
export const HIDE_TEXTS = {
  listen: "Who's calling?",
  empty: "Not here!",
  won: "Found it!",
  allWon: "All found!",
  /** For the button. */
  again: "Hear the call again",
} as const;

/**
 * What was heard instead of the right tone: `wrongToneText` in `src/games/wrongtone.ts` chooses. A step goes from a line to the next space.
 *
 * NOTE: `|` divides it into pieces which are spoken one after the other, each from a file of its own (`src/voice/sentences.ts`). So put it
 * where a speaker would pause, with at most one `{…}` in each piece. The order is free, and other languages may need another one.
 */
export const WRONG_TONE_TEXTS = {
  oneUp: "That was {heard}. | We need {wanted}, | one step up.",
  oneDown: "That was {heard}. | We need {wanted}, | one step down.",
  up: "That was {heard}. | We need {wanted}, | {count} steps up.",
  down: "That was {heard}. | We need {wanted}, | {count} steps down.",
  /** More than an octave. */
  farUp: "That was {heard}. | We need {wanted}, | much further up.",
  farDown: "That was {heard}. | We need {wanted}, | much further down.",
  nextUp: "That was {heard}. | We need {wanted}, | the very next key up.",
  nextDown: "That was {heard}. | We need {wanted}, | the very next key down.",
  octaveUp: "That was another {heard}. | We need the higher one.",
  octaveDown: "That was another {heard}. | We need the lower one.",
} as const;

/** What belongs to the voice, `src/voice/`. */
export const VOICE_TEXTS = {
  again: "Say it again",
  /** The very first tap: before it, the browser lets nothing sound. */
  first: "Tap here, and I tell you what to do",
  on: "The fox speaks",
  off: "The fox is silent",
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

/** The visible beat of all games. */
export const BEAT_TEXTS = {
  label: "The beat",
  and: "and",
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

/** Puts the values into the `{…}` of a text. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));
}

/** Under the page, as docs/LICENSES.md asks for; it links to the notice of the network. */
export const NETWORK_NOTICE =
  "The piano is recognized by online_amt of Dasaem Jeong, trained on the recordings of MAESTRO. For non-commercial use only; not under the license of Piano Fox.";

// NOTE: Provisional. How the notes are called becomes a setting, see section 10
// of DESIGN.md. They are also spoken: `src/voice/sentences.ts`.
export const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

/** The name of a key from its MIDI number: 60 is C4, the middle C. */
export function keyName(key: number): string {
  return `${noteName(key)}${Math.floor(key / 12) - 1}`;
}

/** Without the number of the octave: 60 is C. */
export function noteName(key: number): string {
  return NOTE_NAMES[key % 12];
}
