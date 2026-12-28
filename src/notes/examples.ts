// Made-up music with all that the fifty songs need (DESIGN.md, section 6), to look at how it is
// drawn, and for the tests. No real songs: these are in songs/, and `openMusic` gives both.

function top(number: number, hands: "RH" | "LH" | "both", meter: string, unit: string, tempo: string, key: string): string {
  const voices = { RH: ["V:RH clef=treble"], LH: ["V:LH clef=bass"], both: ["%%score {RH | LH}", "V:RH clef=treble", "V:LH clef=bass"] };
  return [
    "%abc-2.1",
    `X:${number}`,
    "T:Made up",
    "C:Trad.",
    "B:Nobody, No Songs (Nowhere, 1850), p. 1",
    "Z:abc-copyright CC0 1.0",
    `%%piano-fox:world ${Math.floor(number / 100)}`,
    `%%piano-fox:level ${number % 100}`,
    "%%piano-fox:slow-tempo 50",
    `M:${meter}`,
    `L:${unit}`,
    `Q:${tempo}`,
    ...voices[hands],
    `K:${key}`,
    "",
  ].join("\n");
}

const oneHand = (hand: "RH" | "LH", phrases: string[]): string => phrases.map((phrase) => `[V:${hand}] ${phrase}\n`).join("");
const twoHands = (phrases: [string, string][]): string => phrases.map(([right, left]) => `[V:RH] ${right}\n[V:LH] ${left}\n`).join("");

export const EXAMPLES: Readonly<Record<string, string>> = {
  "World 1: five notes and rests":
    top(101, "RH", "4/4", "1/4", "1/4=100", "C") +
    oneHand("RH", ["!3!E !2!D !1!C2 | E D C2 | C D E F | G4 |", "G z E z | z2 C2 | E D C z | C4 |]"]),
  "World 2: bass clef, 3/4, repeats":
    top(201, "LH", "3/4", "1/4", "1/4=100", "F") +
    oneHand("LH", [
      "|: !5!C, !3!E, !1!G, | F,2 D, | [!5!C,!1!G,]3 |1 A,, B,, C, :|2 !1!A,3 |",
      "!4!G,, A,, B,, | [G,,D,]2 z | z !2!^F, G, | [F,,A,,C,F,]3 |]",
    ]),
  "World 3: both staffs, upbeat, ties, dynamics":
    top(301, "both", "3/4", "1/4", "1/4=100", "G") +
    twoHands([
      ["!1!D | !p! !2!G2 !4!B/!3!A/ | [!1!G!3!B]2-[GB] | !4!^c !5!d/ z/ !4!=c | !3!B2", "z | [!5!G,,!1!D,]3 | Z | Z | z2"],
      [
        "!1!D | !f! (!2!G3/2 !3!A/) !4!B | c3/2 B/ A | !<(! d/e/ d/c/ B/A/ !<)! | G2 |]",
        "z | !1!G,3 | !2!E, !1!^F, !3!D, | [D,^F,] [D,F,] [C,D,] | !5!G,,2 |]",
      ],
    ]),
  "World 4: 6/8":
    top(408, "both", "6/8", "1/8", "3/8=60", "Am") +
    twoHands([
      ["A | c2 d e3/2^f/e | d2 B G3/2A/B | c2 A A3/2^G/A | B2 ^G E2", "z | [A,,E,]6 | G,,2 D, G,2 D, | A,,E,A, C3 | E,,B,,E, ^G,2"],
      ["A | c2 d efe | d3- d2 B | cBA ^G^FG | A3- A2 |]", "z | A,,E,C E,CE, | z3 z2 z | E,3 [E,^G,]3 | [A,,E,]3- [A,,E,]2 |]"],
    ]),
  "World 5: sixteenths, accidentals, syncopes":
    top(505, "both", "4/4", "1/8", "1/4=100", "D") +
    twoHands([
      [
        "!mf! f/g/a/g/ f/e/d/c/ (d2 A)B | !1!A,!2!C[!1!E!5!c]2 a2 ^g=g | d3/2e/ f3/2g/ a/^g/a/=g/ f2 | dB2A- A2 z2 |",
        "D,,2 D,2 A,,2 A,2 | [E,,E,]2 [F,,F,]2 [G,,G,]2 [A,,A,]2 | D,A,F,A, D,A,F,A, | G,,D,B,D, [A,,E,G,]2 z2 |",
      ],
      [
        "!p! e/^d/e/d/ e/B/=d/=c/ A2 z/ =C/E/A/ | B2 z/ E/^G/B/ =c2 z2 | z e2 e- ee z e | [Ace]2 [^GBd]2 [FAd]4 |]",
        "Z | E,,/E,/^G,/ z/ z2 A,,/E,/A,/ z/ z2 | _B,^A,=B,=C ^C,D,^D,E, | [A,,E,]2 [B,,E,]2 [D,A,]4 |]",
      ],
    ]),
  "Chords, seconds, signs":
    top(510, "both", "2/4", "1/8", "1/4=80", "Bb") +
    twoHands([
      [
        "[CEB]2 [cd]2 | [^F^GB]2 [_e=g]2 | [Bdf]4- | [Bdf]4 | [!1!C!3!E!5!G]2 .c.d | !fermata!=G4 |",
        "[G,,A,,]2 [E,F,]2 | [_D,E,_A,]2 [B,,F,]2 | [B,,F,]4- | [B,,F,]4 | (C,E,G,C) | !>!C,4 |",
      ],
      ["A/B/c/d/ e/f/g/a/ | a/g/f/e/ g/f/e/d/ | GABc | c d3/2e/ f |]", "z4 | B,,2 F,2 | E,/F,/G,/A,/ B,/A,/G,/F,/ | B,,2 z2 |]"],
    ]),
};
