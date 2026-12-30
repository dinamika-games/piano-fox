// What may get into this public repository, and what not (docs/RECORDINGS.md, "What may be
// published"). Needs nothing but Node.js, as the hook runs it before each commit.
//
// NOTE: The marks come from the task and from the adult, not from the sound. So nothing here can
// tell whether somebody talks in a recording; only a person who listens can.

/** On this computer; git ignores all of it. */
export const LOCAL = "recordings";
/** The only place for recordings in the repository. */
export const PUBLISHED = "test/recordings";
/** As in src/recording/label.ts, which a hook cannot load. */
export const FORMAT = "piano-fox-recording";
export const FORMAT_VERSION = 1;

/**
 * The only sounds which are no recordings of ours: those which the game plays, each with the
 * SHA-256 of its content. So no other file can take its place, and whoever changes the sound has
 * to come here on purpose. tools/sounds/make.mjs tells the number.
 */
export const GAME_SOUNDS = new Map([["public/sounds/piano.flac", "8b003082e4d8dfe3576d495ae97584583d648e267c59671edd1b3d03350eeef6"]]);

/**
 * The voice of the fox, `public/voice/<language>/<name>.mp3`, made by tools/voice/make.py: too many files to name each here. So the list
 * beside them tells the SHA-256 of each, and it has to name one of these computed voices. Whoever puts in the voice of a person has to
 * come here on purpose: it needs their consent, and may never be that of a child.
 */
export const COMPUTED_VOICES = [
  "Piper, en_GB-cori-high",
  "Piper, de_DE-kerstin-medium",
  "Piper, fr_FR-siwis-medium",
  "Piper, it_IT-paola-medium",
  "Piper, es_ES-sharvard-medium",
  "Piper, pl_PL-gosia-medium",
  "Piper, tr_TR-antalia-medium",
  "Open JTalk, tohoku-f01-neutral",
  "RHVoice, Karmela",
];
const VOICE_FILE = /^public\/voice\/([a-z-]+)\/([a-z0-9.-]+)\.mp3$/;

/** Also films, archives and the projects of Audacity, which contain the sound. */
const SOUND_OR_ARCHIVE =
  /\.(wav|wave|mp3|ogg|oga|opus|flac|m4a|aac|aiff?|caf|wma|amr|weba|webm|mp4|m4v|mov|mkv|3gp|aup|au|aup3|zip|7z|rar|tar|t?gz)$/i;
/** As the page names its files and its archive. */
const NAME_OF_THE_PAGE = /(^|\/)(20\d{6}-\d{6}-|piano-fox-recordings-)/i;
const FOLDER_OF_THE_PAGE = /(^|\/)(no-)?voices\//i;
const PUBLISHED_NAME = new RegExp(`^${PUBLISHED}/([a-z0-9-]+-[0-9a-f]{8})\\.(wav|json)$`);

/** The first bytes of sound, films, archives and Audacity's projects: [where, what]. */
const BEGINNINGS = [
  [8, "WAVE"],
  [0, "OggS"],
  [0, "fLaC"],
  [0, "ID3"],
  [4, "ftyp"],
  [0, "\x1aE\xdf\xa3"],
  [0, "PK\x03\x04"],
  [0, "SQLite format 3"],
];
const looksLikeSound = (bytes) =>
  BEGINNINGS.some(([at, what]) => bytes.subarray(at, at + what.length).toString("latin1") === what);

/** The label in these bytes, whatever the file is called, or `undefined`. */
export function labelIn(bytes) {
  try {
    const data = JSON.parse(bytes.toString("utf8"));
    return data?.format === FORMAT ? data : undefined;
  } catch {
    return undefined;
  }
}

/** The SHA-256 of a file in Git LFS, or `undefined` if these bytes are not its pointer. */
export function pointerIn(bytes) {
  if (bytes.length > 1024) return undefined;
  return /^version https:\/\/git-lfs\.github\.com\/spec\/v1\n(?:.*\n)*?oid sha256:([0-9a-f]{64})\n/.exec(bytes.toString("utf8"))?.[1];
}

/** Why this recording must not be published, whatever a person says; `undefined`: nothing against it. */
export function reasonAgainst(label) {
  if (label.version !== FORMAT_VERSION) return `its label has the version ${label.version}, which is not known here`;
  if (label.voices !== false) return "it is marked with voices";
  if (label.task?.voice !== "none") return "its task asked for counting, talking or singing";
  return undefined;
}

const DAY = 24 * 60 * 60 * 1000;
const pick = (from, ...names) => (from ? Object.fromEntries(names.filter((name) => name in from).map((name) => [name, from[name]])) : null);
const toTheDay = (stored) => stored && { ...stored, measuredAt: Math.floor(stored.measuredAt / DAY) * DAY };
/** NOTE: Android calls itself Linux, too, and an iPhone "like Mac OS X". */
const systemOf = (device) => /Android|iPhone|iPad|Windows|Mac ?OS|Chrom(e|ium) ?OS|CrOS|Linux/i.exec(device ?? "")?.[0] ?? "unknown";

/**
 * The label as it may be published. Only what is named here is kept, so a new field of the page
 * stays out until somebody adds it. Of a published label, it is the label itself.
 */
export function publicLabel(label, sha256) {
  return {
    ...pick(label, "format", "version"),
    // Not the time, which the page puts into the name.
    id: `${label.task.id}-${sha256.slice(0, 8)}`,
    recordedAt: label.recordedAt.slice(0, 10),
    app: pick(label.app, "version", "commit"),
    task: pick(label.task, "id", "part", "mode", "touch", "voice", "noise", "title", "text", "beatSeconds"),
    by: label.by,
    asked: label.asked.map((asked) => pick(asked, "seconds", "play", "expected")),
    ...pick(label, "ending", "asAsked", "voices"),
    // Somebody may be named there.
    note: "",
    sound: pick(label.sound, "sampleRate", "frames", "startFrame", "gaps", "level", "clipped"),
    microphone: {
      // Not the name of the device: a headset may be called after its owner.
      applied: pick(label.microphone.applied, "echoCancellation", "noiseSuppression", "autoGainControl", "sampleRate", "channelCount"),
      settings: {},
      fellBack: label.microphone.fellBack,
    },
    audio: pick(label.audio, "sampleRate", "baseLatency"),
    device: systemOf(label.device),
    piano: toTheDay(pick(label.piano, "cents", "certainty", "level", "measuredAt")),
    clapLevel: toTheDay(pick(label.clapLevel, "level", "measuredAt")),
    published: { listened: true, sha256 },
  };
}

export const writeLabel = (label) => `${JSON.stringify(label, null, 2)}\n`;

/**
 * What is wrong with the files which git has or is about to get, one line each.
 *
 * `bytes` is what git stores: for a file in Git LFS, the pointer. `beginning` has the first bytes
 * of the file itself, if they are on this computer.
 */
export function problemsOf(files) {
  const all = new Map(files.map((file) => [file.path, file]));
  return files.flatMap((file) => {
    const problem = file.path.startsWith(`${PUBLISHED}/`)
      ? problemOfPublished(file, all)
      : GAME_SOUNDS.has(file.path)
        ? problemOfGameSound(file)
        : VOICE_FILE.test(file.path)
          ? problemOfVoice(file, all)
          : problemElsewhere(file);
    return problem === undefined ? [] : [`${file.path}: ${problem}`];
  });
}

function problemOfGameSound({ path, bytes }) {
  const sha256 = pointerIn(bytes);
  if (sha256 === undefined) return "is not in Git LFS";
  return sha256 === GAME_SOUNDS.get(path) ? undefined : "is not the sound of the game which tools/recordings/rules.mjs knows";
}

function problemOfVoice({ path, bytes }, all) {
  const [, language, name] = VOICE_FILE.exec(path);
  const sha256 = pointerIn(bytes);
  if (sha256 === undefined) return "is not in Git LFS";
  let list;
  try {
    list = JSON.parse(all.get(`public/voice/${language}/index.json`).bytes.toString("utf8"));
  } catch {
    return "has no index.json beside it which could be read";
  }
  if (!COMPUTED_VOICES.includes(list.voice)) return "is of a voice which tools/recordings/rules.mjs does not know";
  return Object.hasOwn(list.sentences ?? {}, name) && list.sentences[name].sha256 === sha256 ? undefined : "is not the file which tools/voice/make.py made";
}

function problemElsewhere({ path, bytes, beginning }) {
  if (path === LOCAL || path.startsWith(`${LOCAL}/`)) return `${LOCAL}/ is only for this computer`;
  if (NAME_OF_THE_PAGE.test(path) || FOLDER_OF_THE_PAGE.test(path)) return "is called like a recording, and lies in the wrong place";
  if (SOUND_OR_ARCHIVE.test(path)) return `sound, films and archives may only lie in ${PUBLISHED}/`;
  if (labelIn(bytes)) return "is the label of a recording, and lies in the wrong place";
  if (looksLikeSound(beginning ?? bytes)) return "contains sound, a film or an archive, whatever its name says";
  return undefined;
}

function problemOfPublished({ path, bytes }, all) {
  const [, id, ending] = PUBLISHED_NAME.exec(path) ?? [];
  if (id === undefined) return "does not come from `npm run recordings:publish`";
  const sound = all.get(`${PUBLISHED}/${id}.wav`);
  const labelFile = all.get(`${PUBLISHED}/${id}.json`);
  if (ending === "wav") {
    if (pointerIn(bytes) === undefined) return "is not in Git LFS";
    return labelFile ? undefined : "has no label";
  }
  if (!sound) return "is a label without its sound";
  const label = labelIn(bytes);
  if (label === undefined) return "is not a label of a recording";
  const reason = reasonAgainst(label);
  if (reason !== undefined) return reason;
  const sha256 = label.published?.sha256;
  if (label.published?.listened !== true || typeof sha256 !== "string") return "nobody said that they listened to it";
  if (sha256 !== pointerIn(sound.bytes)) return "the sound is not the one which somebody listened to";
  let expected;
  try {
    expected = publicLabel(label, sha256);
  } catch {
    return "its label is not complete";
  }
  if (expected.id !== id || writeLabel(expected) !== bytes.toString("utf8")) return "its label tells more than it may, or was changed";
  return undefined;
}
