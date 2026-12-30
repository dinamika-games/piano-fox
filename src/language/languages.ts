// The languages of the game, and in which order they are offered. Which of them have their texts already, `load.ts` knows. Knows no browser.
// See docs/LANGUAGES.md.

export interface Language {
  /** The name of its file in `src/texts/`, and of its folder in `public/voice/`. */
  readonly code: string;
  /** As it calls itself, in its own script, so that nobody has to read another one. */
  readonly name: string;
  /** For the browser (BCP 47): which voice reads it aloud, which form the letters have, how days and numbers are written. */
  readonly lang: string;
  readonly direction: "ltr" | "rtl";
  /** What a browser may call it, if it is not `code`. */
  readonly also?: readonly string[];
}

const to = (code: string, name: string, more: Partial<Language> = {}): Language => ({ code, name, lang: code, direction: "ltr", ...more });

export const LANGUAGES: readonly Language[] = [
  to("en", "English", { lang: "en-GB" }),
  to("de", "Deutsch"),
  to("fr", "Français"),
  to("it", "Italiano"),
  to("es", "Español"),
  to("ar", "العربية", { direction: "rtl" }),
  to("zh", "简体中文", { lang: "zh-Hans" }),
  to("ko", "한국어"),
  to("ja", "日本語"),
  to("pl", "Polski"),
  // NOTE: "sh" is the macrolanguage of "bs", "hr" and "sr" in the registry of the tags, so it is right for all three and prefers none.
  to("bcs", "Bosanski / Hrvatski / Srpski", { lang: "sh-Latn", also: ["bs", "hr", "sr", "sh", "cnr"] }),
  to("hi", "हिन्दी"),
  to("tr", "Türkçe"),
  to("sq", "Shqip"),
];

export const languageOf = (code: string | null | undefined): Language | undefined => LANGUAGES.find((one) => one.code === code);

/** Those which the browser prefers, the most wanted one first. `wanted`: as `navigator.languages`, e.g., "de-CH". */
export function preferred(offered: readonly Language[], wanted: readonly string[]): Language[] {
  const found = wanted.map((tag) => {
    const [main] = tag.toLowerCase().split("-");
    return offered.find(({ code, also = [] }) => code === main || also.includes(main));
  });
  return [...new Set(found.filter((one) => one !== undefined))];
}

/** First those of the browser, then the others, always in the same order. */
export function ordered(offered: readonly Language[], wanted: readonly string[]): Language[] {
  return [...new Set([...preferred(offered, wanted), ...offered])];
}
