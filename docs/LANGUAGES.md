# The languages

The game can be shown in 14 languages. English is the original. The other 13 were translated by a program and reviewed by another one on 2026-12-30; **no native speaker has read them yet**. Nine have a voice: all but Arabic, Chinese, Hindi, Albanian and Korean ([VOICE.md](VOICE.md#which-voices-speak)).

## In short

* **A language is one file**, `src/texts/<code>.ts`, with the same keys as `en.ts`. By merely being there, it is offered. Nothing else has to be changed, so several people can translate at the same time.
* **Only what children and parents see is translated:** `index.html` and all it opens. The pages for the developers stay in English; their texts are in `src/developertexts.ts`.
* **A language without its file is not offered.** None is ever offered which then shows English.
* **The very first screen asks for the language**, and later a button with a globe on the screen of the level does.
* **From right to left, only the words turn.** The music, the keys, the hands, the way of the fox and the path of the level stay.
* **A language without a voice is only shown**, and never spoken in English.

| Code | It calls itself | For the browser | |
|---|---|---|---|
| `en` | English | `en-GB` | The original |
| `de` | Deutsch | `de` | |
| `fr` | Français | `fr` | |
| `it` | Italiano | `it` | |
| `es` | Español | `es` | |
| `ar` | العربية | `ar` | From right to left |
| `zh` | 简体中文 | `zh-Hans` | Simplified characters |
| `ko` | 한국어 | `ko` | |
| `ja` | 日本語 | `ja` | For the child in hiragana and katakana |
| `pl` | Polski | `pl` | |
| `bcs` | Bosanski / Hrvatski / Srpski | `sh-Latn` | One text for all three, in Latin letters. `sh` is the tag which stands for the three together |
| `hi` | हिन्दी | `hi` | |
| `tr` | Türkçe | `tr` | |
| `sq` | Shqip | `sq` | |

They stand in `src/language/languages.ts`.

## How to translate

Write **one** file, `src/texts/<code>.ts`, and change no other. It begins like this:

```ts
// The texts of the game in German. What each is for stands in `en.ts`, how to translate in docs/LANGUAGES.md.
// Translated by a program on 2026-12-30. NOTE: No native speaker has read it yet.

import { counted } from "../language/fill.ts";
import type { Texts } from "../language/current.ts";

export default {
  hasVoice: false,
  notes: ["C", "Cis", …],
  …
} satisfies Texts;
```

Then check it:

```
npm run typecheck                                              # is a key missing, or one too many?
npx vitest run test/languages.test.ts -t "the texts of de"     # gaps, lengths, forms of numbers
npm run build && node tools/game/languages.mjs look --language de --pictures /tmp/de
```

The last one opens each screen in Chrome on six devices, and tells what is covered, cut off or outside. **Look at the pictures**, too.

If others translate at the same time, `typecheck` also shows the faults of their unfinished files: look only at yours.

### The tone

* **Read `en.ts` with its comments first.** They tell who reads a text, and when.
* **Translate what is meant, not the words.** Better a short sentence which a parent would say to the child than a faithful one.
* **What the fox says** (`says`) is for a child of five, and is heard again and again: warm, plain, about two words, **never more than four**, and at most 26 letters (13 signs in Chinese, Japanese or Korean). No irony, no blame: "Once more!", not "Wrong". The same phrase stands in several games, so it must fit all which its comment names.
* **The child is addressed as one speaks to a child**: "du", "tu", "ty", "sen".
* **All else is for a parent.** Address them as a friendly program does in your language, and the same everywhere. If both are usual, take the informal one, as the page is for families. Never leave the form open by clumsy sentences.
* **Do not tell whether the child is a girl or a boy.** If the grammar asks for it, choose another sentence. The fox is an "it" in English; take the usual word for a fox.
* **Japanese:** what the child reads in hiragana and katakana, with spaces between the words if it is easier to read; for the parent as usual.
* **Bosnian/Croatian/Serbian:** where words differ, the one which all three understand; no mixture within a sentence.

### Musical terms

* Use the words of music lessons for beginners in your language, not those of a dictionary. "Flat" and "sharp" in `hello.done` mean *a little too low* and *too high*, not the signs ♭ and ♯. A "semitone" is the step to the next key.
* The "middle C" has a name of its own in many languages, e.g., "do central", "c¹". Take what a parent without music lessons finds, if need be with "the C in the middle".
* **`notes`** are the twelve keys from C on, as children there learn them: German C, Cis, D, …, B or Ais, H; French and Italian do, do♯, ré or re. At most five letters, or two signs and a ♯, as it stands in a corner. The setting for the names (DESIGN.md, section 10) comes later, and this is then its beginning.
* The names of the songs come from their files, and are not translated.

### What a program needs

* **`{name}`, `{count}` and the like stay as they are.** Their place in the sentence is free. Nothing else is put together from pieces.
* **Signs stay:** ▶ ↻ ✓ 🎤 and so on. Quotation marks, colons and spaces before "!" are as in your language. In Arabic, write no marks for the direction: the page sets them.
* **Numbers:** a text in `counted({ … })` has one form for each kind of number which your language tells apart. English has `one` and `other`, Polish `one`, `few`, `many` and `other`, Japanese only `other`. The test tells which are missing, with a number for it. In the forms for one number alone, `{count}` may be left out: "a day ago".
* **`level.names`** stand below the pictures: at most 17 letters, or 8 signs. On an upright phone, longer ones take two lines.
* **Menus of Chrome, Windows, Android and iOS** have to be called as they are there in your language. Look them up in the help of Google, Microsoft and Apple in that language. If you cannot find one, describe it, and say so in your report.
* **Where a text names a button or a phrase of the game** in “…”, take the very words which you gave to it. The comment tells which one it is, and the test compares them.
* **`hasVoice: false`**, until there are files in `public/voice/<code>/` ([VOICE.md](VOICE.md#another-language-or-another-voice)).

### How to review

Whoever reviews did not translate. Read each text beside the English one, and correct the file itself: the meaning, the grammar, whether a child of five understands it, the words of music lessons, the names of the menus, one form of address throughout. Then the same three checks as above, with the pictures. What remains is that a native speaker reads it; until then, the note at the top of the file stays.

## How to add a text

For whoever writes a new game or a new screen:

1. **Look whether a picture does it**, or a phrase which is there already.
2. Put it into `src/texts/en.ts`, in the group of its screen, or in a new one, with a comment if it is not plain who reads it and when. A whole sentence, never a piece of one: the order of words is another one elsewhere. Values go in as `{name}`, by `fill`.
3. With a number which changes the words, write `counted({ one: "…", other: "…" })`, and use `fillCounted(text, count)`.
4. In `src/texts.ts`, give the group to your code, e.g., `export const MY_TEXTS = texts.my;`. If the fox says something, put it together there from `SAYS`: `{ ...texts.my, right: SAYS.well }`.
5. A new phrase for the fox goes into `says`, and then `npm run voice` makes its English file, and `npm run voice -- --language <code>` that of each other language with a voice ([VOICE.md](VOICE.md#changing-a-text)).
6. If there are translations already, `typecheck` fails until each has the new text. That is meant so: otherwise a child would suddenly read English. Let it be translated and reviewed as above.

For a page for developers, put it into `src/developertexts.ts` instead. A test fails if the game uses that file, or if a text stands in the code of a screen.

NOTE: Do not set a text in capitals by CSS, put no letters into pictures, and give a box no fixed width or height which only fits English. For distances, use `margin-inline-start` and the like instead of `margin-left`, if they belong to words; for music and pictures, `left` and `right` are right.

## How it is loaded

| File | What it does | Browser? |
|---|---|---|
| `src/texts/en.ts` | The texts of the game in English. The others are beside it, and nothing else is in this folder | no |
| `src/texts.ts` | Hands the texts of the chosen language to the game, and tells which phrase the fox says when, as that is the same everywhere | no |
| `src/language/languages.ts` | Which languages there are, and in which order they are offered | no |
| `src/language/current.ts` | The language of this page | no |
| `src/language/fill.ts`, `notenames.ts` | Puts values into texts, joins sentences and lists, writes a day; the names of the keys. A language which the browser does not know, as Chrome on a computer Albanian, gets commas and numbers, never English words | no |
| `src/language/load.ts` | Which languages have texts; loads one, and tells the document its language and direction | yes |
| `src/language/keeping.ts` | Which one was chosen on this device | no |
| `src/language/languagepage.ts`, `language.css` | The choice | yes |
| `src/language/letters.css` | How words break, and what is not mirrored | yes |
| `src/main.ts`, `src/developers.ts` | Choose the language, and only then load the page | yes |

* Vite makes a file of its own from each language, and the browser fetches only the chosen one.
* **The modules of the game take their texts when they are loaded.** So the language has to be set before: `main.ts` first loads the texts, then the game. If a module reads `texts.ts` too early, it stops with "No language is chosen yet", and a test looks for it. In the tests, `test/english.ts` chooses English.
* **To change the language, the page is loaded anew.** Everything won is stored at once anyway. If the browser stores nothing, the page hands it over to itself in its history, so it is not lost here either.

## The choice

* **Before all else**, on the first opening: a globe, and a large button for each language with its own name in its own script. There is nothing else to read. The languages of the browser come first, and the first of them glows; so in most cases it is one tap.
* **It is asked once for each device**, and not for each child: `piano-fox-language` in `localStorage`. If it cannot be stored, it is asked again at the next visit.
* **Who has played before** is asked once, too, as soon as there is a second language. Nothing won is touched.
* **With only one language**, nobody is asked, there is no globe, and nothing is stored.
* **Later**, the globe is on the map, beside the button for the way to play. The language of now is marked, and the cross or Escape leads back. A child who gets there by accident finds the cross where it is on all other screens. A wrong language is undone by the globe, which looks the same in all.
* With the keyboard: Tab or the arrows, and Enter.
* **In the address**, `?language=de` shows a language without keeping it: `index.html?language=de`, `games.html?language=de`. The latter is a page for developers, so only the games in it are translated.

## From right to left

`dir` stands on the document, so words, cards and lists turn by themselves. `letters.css` keeps from left to right what is no text: the staff, the keys, the hands, the meadow, the games, the path of the level with the corners of its screen. A name in Latin letters within an Arabic sentence is kept apart by two signs which nobody sees (`fill.ts`), so "Ana!" does not become "!Ana".

The letters are those of the device: no font is downloaded. Long words may break, with hyphens where the browser knows how; Korean breaks only between words.

## How it was checked

`test/languages.test.ts` compares each file with the English one. `tools/game/languages.mjs` tries it in Chrome. For languages which have no texts yet, it makes some up in a folder outside of the project, in the letters of that language and up to 1.3 times as long, and builds the page from there.

On 2026-12-30, on the built page in Chrome, on six devices (computer, tablet and phone, lying and upright, and a phone with the bars of the browser):

* **The choice** (`choice`): all 14 names are to be seen at once on each device, also when the page is turned with the phone. By finger and by keys; asked once; the globe, the cross and Escape. All was there which was won. Only the chosen language was fetched, and no file of a voice for a language without one.
* **Nothing can be stored** (`storage`): a child which was just made was still there after changing the language, and nobody was asked again.
* **From right to left** (`mirror`): with the same Arabic letters in both directions, the path of the level, the keys, the staff, the burrows and the beat stood at the same places.
* **Room** (`look`): with made-up Arabic, German, Hindi, Japanese and Polish, nothing was covered, cut off or outside in ten scenes. On the phone with bars, some cards for an adult have to be scrolled.
* **Only English** (`one`): nobody is asked, and there is no globe.

## Not known

* **No real translation has been in the game yet.** Made-up words show whether there is room, not whether it reads well.
* **Fonts:** we saw only those of this computer. A device without letters for a language would show boxes in its button.
* Firefox, Safari, a real phone, and a screen reader.
* Whether a child who got into another language by accident finds back.
