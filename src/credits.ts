// Whose work is in the game, as their licenses ask for. In English only, as these are names and titles. The whole notices are in `public/*/NOTICE.md`, and
// what we found at the sources is in docs/LICENSES.md. Knows no browser.

export interface Credit {
  /** What in the game is made with it. */
  readonly what: string;
  readonly by: string;
  readonly title: string;
  readonly link: string;
  readonly license: keyof typeof LICENSES;
  /** The folder in `public/`, with the whole notice. */
  readonly folder: string;
}

export const LICENSES = {
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
  "MIT": "https://github.com/jdasam/online_amt/blob/master/LICENSE",
  "CC BY-NC-SA 4.0": "https://creativecommons.org/licenses/by-nc-sa/4.0/",
} as const;

export const CREDITS: readonly Credit[] = [
  { what: "The fox, the animals, the things, and the landscapes", by: "Dinamika Games", title: "Piano Fox", link: "https://github.com/dinamika-games/piano-fox", license: "CC BY 4.0", folder: "fox" },
  { what: "The network which hears the piano", by: "Dasaem Jeong", title: "online_amt", link: "https://github.com/jdasam/online_amt", license: "MIT", folder: "network" },
  { what: "What this network was trained on", by: "C. Hawthorne et al., Google LLC", title: "MAESTRO v2.0.0", link: "https://magenta.tensorflow.org/datasets/maestro", license: "CC BY-NC-SA 4.0", folder: "network" },
  { what: "The voices for German, French, Italian, Spanish, and Polish", by: "E. Bakhturina, V. Lavrukhin, B. Ginsburg, and Y. Zhang", title: "Hi-Fi Multi-Speaker English TTS Dataset", link: "https://www.openslr.org/109/", license: "CC BY 4.0", folder: "voice" },
  { what: "The voice for French", by: "J. Yamagishi, P.-E. Honnet, P. Garner, and A. Lazaridis, University of Edinburgh", title: "The SIWIS French Speech Synthesis Database", link: "https://doi.org/10.7488/ds/1705", license: "CC BY 4.0", folder: "voice" },
  { what: "The voice for Spanish", by: "V. Aubanel, M. L. Garcia Lecumberri, and M. Cooke, LISTA Consortium", title: "Sharvard_IJA", link: "https://doi.org/10.7488/ds/75", license: "CC BY 3.0", folder: "voice" },
  { what: "The voice for Turkish: the recordings", by: "Antalia (Patientdesk.ai)", title: "Antalia Turkish single-speaker scripted speech", link: "https://huggingface.co/datasets/cloud0day3/antalia-voice-corpus", license: "CC BY 4.0", folder: "voice" },
  { what: "The voice for Turkish: the model", by: "ozgurguler", title: "tr_TR-antalia-medium", link: "https://huggingface.co/ozgurguler/piper-tr-antalia-medium", license: "CC BY 4.0", folder: "voice" },
  { what: "The voice for Japanese", by: "Intelligent Communication Network (Ito-Nose) Laboratory, Tohoku University", title: "HTS voice tohoku-f01", link: "https://github.com/icn-lab/htsvoice-tohoku-f01", license: "CC BY 4.0", folder: "voice" },
];

/** Below them. */
export const CREDITS_NOTE =
  "All voices are computed by programs, and are no recordings of a person. For the voices, we let them say our texts, changed their speed, cut off the silence, and made them equally loud. We rounded the network to 16 bits. None of those named endorses Piano Fox.";
export const NOTICE_LINK = "whole notice";
