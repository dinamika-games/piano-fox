// The texts of the game in Bosnian, Croatian and Serbian: one text for all three, in Latin letters. What each is for stands in `en.ts`, how to translate in
// docs/LANGUAGES.md.
// Translated by a program on 2026-12-30. NOTE: No native speaker has read it yet.
//
// NOTE: The forms are ijekavian throughout ("lijevo", "dijete"). Where the three differ, a word was sought which all of them use, and the sentence turned if need be:
// "sedam dana" instead of "sedmica", "tjedan" or "nedelja"; no "tko" or "ko", no "šta" as a question, and "će" always before its verb. Where there is none: "preglednik",
// "datoteka", "rezervna kopija", "nivo", "ekran", "tipka", "kabl". The parent is addressed with "ti", as the child is, but never in the past tense, as this would tell a
// woman from a man. "Svirati" is to play the piano, "igrati" to play the game. A phrase of a song is an "odlomak", a part of a game a "dio".
//
// NOTE: The menus are called otherwise in each of the three languages. They stand side by side with "/" between, and once each
// if they are the same. iOS and macOS speak Croatian, but neither Bosnian nor Serbian, so the English name stands in brackets after the Croatian one.

import { counted } from "../language/fill.ts";
import type { Texts } from "../language/current.ts";

export default {
  hasVoice: true,

  // "B" is the black key below "H", as in music schools there.
  notes: ["C", "Cis", "D", "Dis", "E", "F", "Fis", "G", "Gis", "A", "B", "H"],

  says: {
    listen: "Slušaj!",
    turn: "Sada ti!",
    clap: "Pljeskaj sa mnom!",
    play: "Sviraj sa mnom!",
    sing: "Pjevaj sa mnom!",
    again: "Još jednom!",
    early: "Prerano!",
    late: "Prekasno!",
    // Not "više", as this is also "higher".
    left: "Još ulijevo!",
    right: "Još udesno!",
    louder: "Glasnije!",
    well: "Odlično!",
    bravo: "Bravo!",
    who: "Čiji je to glas?",
    empty: "Nije taj ton!",
    found: "To je to!",
    all: "Sve je tu!",
    tap: "Dodirni sliku!",
    closed: "Još ne!",
    star: "Zvjezdica!",
    fox: "Dodirni svoju lisicu!",
    colours: "Izaberi boje!",
    adult: "Pozovi odrasle!",
    offer: "Kako dalje?",
    anew: "Sve ispočetka?",
    morning: "Dobro jutro!",
    pause: "Da se odmorimo?",
    // "Ritam".
    which: "Koji je to bio?",
    hush: "Ššš!",
  },

  problems: {
    insecure: {
      title: "Ova stranica ne smije koristiti mikrofon jer njena adresa nije sigurna.",
      steps: [
        "Pogledaj adresu ove stranice: mora početi sa „https://”.",
        "Ako počinje sa „http://”, zamijeni to sa „https://”. Ako nema ni jedno ni drugo, upiši „https://” ispred nje. Zatim je otvori ponovo.",
      ],
    },
    unsupported: {
      title: "Ovaj preglednik ne dozvoljava stranici da koristi mikrofon.",
      steps: {
        android: [
          "Ako je stranica otvorena iz druge aplikacije, na primjer iz poruke ili e-maila, otvori je u Chromeu.",
          "Ako je ovo već Chrome, ažuriraj ga u Trgovini Play (Play Store).",
        ],
        apple: [
          "Ako je stranica otvorena iz druge aplikacije, na primjer iz poruke ili e-maila, otvori je u Safariju.",
          "Ako je ovo već Safari, ažuriraj iPhone ili iPad.",
        ],
        computer: ["Otvori stranicu u novijoj verziji preglednika Chrome, Edge, Firefox ili Safari."],
      },
    },
    dismissed: {
      title: "Preglednik je pitao za mikrofon, ali nije dobio odgovor.",
      steps: ["Uključi mikrofon još jednom. Kad preglednik pita, dozvoli mu mikrofon."],
    },
    denied: {
      title: "Preglednik ne dozvoljava ovoj stranici da koristi mikrofon.",
      steps: {
        android: [
          "U Chromeu dodirni ⋮ gore desno, zatim „Kontrole web-lokacije / Kontrole sajta”, pa „Dozvole / Dopuštenja / Odobrenja”. Dozvoli mikrofon.",
          "Ako to ne nađeš: dodirni ⋮, zatim „Postavke / Podešavanja”, „Postavke web-lokacije / Podešavanja sajta”, „Mikrofon”. Ako je ova stranica među blokiranima, dodirni je i izaberi „Dozvoli / Dopusti”.",
          "Ako i dalje ne radi, možda sam Chrome nema dozvolu: otvori postavke telefona ili tableta, zatim „Aplikacije”, „Chrome”, „Dozvole / Dopuštenja / Odobrenja”, „Mikrofon”, i dozvoli ga.",
          "Zatim ponovo učitaj ovu stranicu i uključi mikrofon.",
        ],
        apple: [
          "Otvori postavke iPhonea ili iPada, nađi svoj preglednik među aplikacijama i dozvoli mikrofon.",
          "Zatim ponovo učitaj ovu stranicu i uključi mikrofon.",
        ],
        computer: [
          "U Chromeu ili Edgeu klikni ikonu odmah lijevo od adrese ove stranice, zatim „Postavke web-lokacije / Podešavanja sajta” ili dozvole za ovu stranicu. Za mikrofon izaberi „Dozvoli / Dopusti”.",
          "U drugom pregledniku potraži dozvole za ovu stranicu u njegovim postavkama.",
          "Zatim ponovo učitaj ovu stranicu i uključi mikrofon.",
        ],
      },
    },
    deniedBySystem: {
      title: "Ovaj uređaj ne dozvoljava pregledniku da koristi mikrofon.",
      steps: {
        android: [
          "Otvori postavke telefona ili tableta, zatim „Aplikacije”, „Chrome”, „Dozvole / Dopuštenja / Odobrenja”, „Mikrofon”, i dozvoli ga.",
          "Zatim ponovo učitaj ovu stranicu i uključi mikrofon.",
        ],
        apple: [
          "Otvori postavke iPhonea ili iPada, nađi svoj preglednik među aplikacijama i dozvoli mikrofon.",
          "Zatim ponovo učitaj ovu stranicu i uključi mikrofon.",
        ],
        computer: [
          "U Windowsu otvori „Postavke / Podešavanja”, „Privatnost i sigurnost / Privatnost i bezbednost”, „Mikrofon”. Dozvoli aplikacijama, i onima za radnu površinu, da koriste mikrofon.",
          "Na Macu otvori „Postavke sustava” („System Settings”), „Privatnost i sigurnost” („Privacy & Security”), „Mikrofon” („Microphone”), i uključi svoj preglednik.",
          "Zatim potpuno zatvori preglednik, ponovo otvori ovu stranicu i uključi mikrofon.",
        ],
      },
    },
    missing: {
      title: "Mikrofon nije pronađen.",
      steps: {
        android: [
          "Ako koristiš slušalice, iskopčaj ih ili isključi, da bi radio ugrađeni mikrofon.",
          "Ponovo pokreni telefon ili tablet, otvori ovu stranicu i uključi mikrofon.",
        ],
        apple: [
          "Ako koristiš slušalice, iskopčaj ih ili isključi, da bi radio ugrađeni mikrofon.",
          "Ponovo pokreni iPhone ili iPad, otvori ovu stranicu i uključi mikrofon.",
        ],
        computer: [
          "Mnogi stolni kompjuteri nemaju svoj mikrofon. Priključi mikrofon, ili slušalice ili web-kameru koje ga imaju.",
          "Ako je mikrofon priključen, provjeri u postavkama zvuka na kompjuteru da li je uključen.",
          "Zatim ovdje još jednom uključi mikrofon.",
        ],
      },
    },
    busy: {
      title: "Mikrofon se ne uključuje. Možda ga koristi druga aplikacija.",
      steps: {
        android: [
          "Završi sve telefonske i video pozive i zatvori aplikacije koje snimaju zvuk ili slušaju tvoj glas.",
          "Ovdje još jednom uključi mikrofon.",
          "Ako se i dalje ne uključuje, ponovo pokreni telefon ili tablet.",
        ],
        apple: [
          "Završi sve telefonske i video pozive i zatvori aplikacije koje snimaju zvuk.",
          "Ovdje još jednom uključi mikrofon.",
          "Ako se i dalje ne uključuje, ponovo pokreni iPhone ili iPad.",
        ],
        computer: [
          "Zatvori druge programe i kartice preglednika koji možda koriste mikrofon, na primjer Zoom, Teams ili program za snimanje.",
          "Ako je mikrofon spojen kablom, iskopčaj ga i ponovo ukopčaj.",
          "Ovdje još jednom uključi mikrofon. Ako se i dalje ne uključuje, ponovo pokreni kompjuter.",
        ],
      },
    },
    lost: {
      title: "Mikrofon se isključio, pa te igra više ne čuje.",
      steps: [
        "Ako su mikrofon ili slušalice iskopčani ili im je prazna baterija, ponovo ih poveži.",
        "Ovdje još jednom uključi mikrofon. Ako preglednik pita, dozvoli mu.",
      ],
    },
    silent: {
      title: "Mikrofon je uključen, ali iz njega ne dolazi zvuk.",
      steps: {
        android: [
          "Pljesni jednom rukama. Ako ova poruka nestane, sve je u redu.",
          "Završi sve telefonske i video pozive i zatvori druge aplikacije koje koriste mikrofon.",
          "Prevuci prstom od vrha ekrana prema dolje. Ako vidiš dugme za pristup mikrofonu, provjeri da li je uključeno.",
          "Ova poruka nestaje čim se zvuk vrati. Ako ostane, ovdje isključi mikrofon i ponovo ga uključi.",
        ],
        apple: [
          "Pljesni jednom rukama. Ako ova poruka nestane, sve je u redu.",
          "Završi sve telefonske i video pozive i zatvori druge aplikacije koje koriste mikrofon.",
          "Ova poruka nestaje čim se zvuk vrati. Ako ostane, ovdje isključi mikrofon i ponovo ga uključi.",
        ],
        computer: [
          "Pljesni jednom rukama. Ako ova poruka nestane, sve je u redu.",
          "Potraži dugme za isključivanje zvuka na mikrofonu, slušalicama ili tastaturi, i uključi zvuk.",
          "Provjeri u postavkama zvuka na kompjuteru da mikrofon nije utišan.",
          "Ova poruka nestaje čim se zvuk vrati. Ako ostane, ovdje isključi mikrofon i ponovo ga uključi.",
        ],
      },
    },
    broken: {
      title: "Mikrofon radi, ali ga igra ne može slušati.",
      steps: [
        "Ponovo učitaj ovu stranicu i uključi mikrofon.",
        "Ako se to ponovi, ažuriraj preglednik ili probaj neki drugi.",
      ],
    },
    unknown: {
      title: "Mikrofon se nije uključio, a ne znamo zašto.",
      steps: [
        "Ponovo učitaj ovu stranicu i uključi mikrofon.",
        "Ako to ne pomogne, ponovo pokreni preglednik, a zatim uređaj.",
        "Ako se i dalje događa, javi nam to, zajedno s malim tekstom ispod.",
      ],
    },
  },

  trouble: {
    unclear: "Primakni me bliže klaviru.",
    "some keys": "Pritisni sve tipke zajedno, malo jače.",
    octave: "Isti ton, ali više ili niže.",
    "other key": "Samo ovu jednu tipku.",
    talking: "Bolje čujem kad je tiho.",
    "missed one": "Malo glasnije, molim.",
    "lost sound": "Uređaj ima previše posla: zatvori druge aplikacije.",
    "not heard": "Malo glasnije, ili me primakni bliže.",
  },

  troubleOffer: {
    helloPiano: "🎤 Zdravo, klavire!",
    helloHands: "🎤 Zdravo, ruke!",
  },

  hello: {
    titles: { piano: "Zdravo, klavire!", hands: "Zdravo, ruke!" },
    stopped: "Dodirni me!",
    leave: "Izađi",
    adult: "Za odrasle",
    before: {
      place: "Stavi uređaj na klavir ili pored njega i uključi zvuk.",
      placeForHands: "Stavi uređaj otprilike jedan korak od djeteta i uključi zvuk.",
      permission: "Preglednik će možda pitati za mikrofon. Dozvoli mu: lisica pomoću mikrofona čuje dijete.",
      privacy: "Zvuk se sluša samo na ovom uređaju. Nikad se ne snima i nikad se ne šalje.",
      download: "Prvi put se učitava do 45 MB, najbolje preko Wi-Fi mreže. Za pljeskanje ne treba ništa učitati.",
    },
    asks: "Preglednik pita za mikrofon. Izaberi „Dozvoli / Dopusti”.",
    choices: {
      listen: "🎤 Da, slušaj!",
      "go on": "▶ Dalje",
      again: "↻ Još jednom",
      yes: "✓ Da, ove tipke",
      claps: "👏 Bez klavira: pljeskanje",
      keys: "⌨ Bez mikrofona",
    },
    key: "Tipka {number} od 5: {key}, blizu sredine klavira",
    claps: "Pljesak: {claps} od 4",
    confirm: {
      flat: counted({
        one: "Klavir zvuči za oko {count} stotinku polutona prenisko.",
        few: "Klavir zvuči za oko {count} stotinke polutona prenisko.",
        other: "Klavir zvuči za oko {count} stotinki polutona prenisko.",
      }),
      sharp: counted({
        one: "Klavir zvuči za oko {count} stotinku polutona previsoko.",
        few: "Klavir zvuči za oko {count} stotinke polutona previsoko.",
        other: "Klavir zvuči za oko {count} stotinki polutona previsoko.",
      }),
      question: "Jesu li to bile prave tipke, pet bijelih od srednjeg C nadesno? Ako ne znaš, izaberi „Dalje”.",
    },
    failed: {
      "too few": "Jasno se čulo premalo tipki. Je li tiho, i je li uređaj blizu klavira?",
      disagree: "Tonovi se ne slažu međusobno. Ipak možeš nastaviti.",
      "other keys": "Izgleda da su to bile druge tipke. Prva je srednji C, blizu brave klavira.",
      nothing: "Pljesak se nije čuo. Je li mikrofon pokriven?",
      few: "Nisu se čula četiri pljeska zaredom.",
      other: "Čulo se i mnogo drugih zvukova. Tišina pomaže.",
      soft: "Pljesak se slabo čuo. Bliže je bolje.",
      loud: "Pljesak je bio preglasan. Pomaže jedan korak unazad.",
      uneven: "Pljeskovi su bili jako različiti.",
    },
    anyway: "Može i bez toga.",
    loading: {
      some: "Samo prvi put: učitano {loaded} od {total} MB.",
      unknown: "Samo prvi put: učitava se, zasad {loaded} MB.",
      program: "Samo prvi put: učitava se još 15 MB.",
      ready: "Sve je učitano. Još samo nekoliko sekundi.",
    },
    done: {
      inTune: "Klavir je naštiman.",
      flat: counted({
        one: "Klavir zvuči malo prenisko ({count} stotinka polutona). To ne smeta.",
        few: "Klavir zvuči malo prenisko ({count} stotinke polutona). To ne smeta.",
        other: "Klavir zvuči malo prenisko ({count} stotinki polutona). To ne smeta.",
      }),
      sharp: counted({
        one: "Klavir zvuči malo previsoko ({count} stotinka polutona). To ne smeta.",
        few: "Klavir zvuči malo previsoko ({count} stotinke polutona). To ne smeta.",
        other: "Klavir zvuči malo previsoko ({count} stotinki polutona). To ne smeta.",
      }),
      kept: "Ovo možeš ponoviti kad god želiš.",
      notKept: "Ovaj preglednik to pamti samo dok se stranica ne zatvori.",
      soft: "Klavir se ovdje jako slabo čuje. Bliže je bolje.",
      loud: "Klavir je ovdje preglasan. Dalje je bolje.",
      softClaps: "Pljesak se slabo čuje. Bliže je bolje.",
      loudClaps: "Pljesak je preglasan. Dalje je bolje.",
    },
    midi: {
      offer: "🎹 Digitalni klavir s USB kablom? Poveži ga ovdje",
      asks: "Preglednik pita za MIDI uređaje: to je tvoj digitalni klavir. Izaberi „Dozvoli / Dopusti”.",
      steps: [
        "Kablom poveži priključak „USB to host” na klaviru s ovim uređajem i uključi klavir.",
        "Igra zatim sama nastavlja. Ako ne, zatvori druge muzičke programe i dodirni „Još jednom”.",
        "Ako su MIDI uređaji blokirani, dozvoli ih u postavkama pored adrese ove stranice.",
      ],
      high: counted({
        one: "Sve ove tipke su za {count} poluton više od traženih.",
        few: "Sve ove tipke su za {count} polutona više od traženih.",
        other: "Sve ove tipke su za {count} polutona više od traženih.",
      }),
      low: counted({
        one: "Sve ove tipke su za {count} poluton niže od traženih.",
        few: "Sve ove tipke su za {count} polutona niže od traženih.",
        other: "Sve ove tipke su za {count} polutona niže od traženih.",
      }),
      question: "Jesu li to bile prave tipke, a prva od njih srednji C? Onda će se lisica prilagoditi. Ako ne znaš, izaberi „Još jednom”.",
      done: "Lisica čuje klavir preko kabla ({name}). Umjesto pljeskanja dodirni bilo koju tipku.",
    },
    network: "Model za klavir se nije učitao. Ima li veze s internetom? Pljeskanje radi i bez njega.",
  },

  waiting: {
    game: "Učitava se igra",
    microphone: "Uključuje se mikrofon",
    model: "Učitava se model za klavir",
    modelSoFar: "Učitava se model za klavir, zasad {loaded} MB",
    modelOf: "Učitava se model za klavir, {loaded} od {total} MB",
    program: "Učitava se program koji pokreće model za klavir (15 MB)",
    start: "Pokreće se model za klavir",
    tones: "Učitava se zvuk klavira",
    pictures: "Učitavaju se slike",
    song: "Učitava se pjesma",
  },

  game: {
    loading: "Lisica dolazi …",
    start: "▶ Kreni",
    begin: "Kreni",
    pause: "Pauza",
    paused: "Pauza",
    goOn: "▶ Dalje",
    leave: "Izađi iz igre",
    pauses: { goOn: "Dalje", again: "Sve ispočetka", leave: "Izađi", yesAgain: "Da" },
    band: { on: "S bendom", off: "Bez benda" },
    turn: "Okreni telefon!",
    mayTurn: "Slika se ne okreće?",
    late: "Samo trenutak …",
    lateHint: "Uređaj ima previše posla: zatvori druge aplikacije.",
    choices: { game: "🐾 Polako", again: "▶ Još jednom", break: "☕ Pauza" },
    back: "Nazad",
    noMicrophone: "Ništa ne čujem: {reason}",
    withKeys: "Igraj bez mikrofona",
    noPiano: "Gdje je klavir?",
    noPianoHint: "Poveži ga i uključi. Igra zatim sama nastavlja.",
    connect: "Poveži ponovo",
    tryAgain: "Pokušaj ponovo",
    failed: "Nešto nedostaje: {reason}",
  },

  map: {
    worlds: { meadow: "Livada", burrow: "Jazbina", river: "Dvije obale rijeke", village: "Selo u snijegu", mountain: "Planina noću" },
    stop: "Nivo {number}, {title}: {state}, {stars}",
    world: "{world}: {state}",
    back: "Na mapu",
    opening: "Za odrasle: dodirni nivo, i otvaraju se on i svi prije njega.",
    openingDone: "Gotovo",
    morning: "Jutarnji krug",
    won: { note: "Za odrasle: cijeli svijet je završen. Napraviti kopiju?", how: "Napravi kopiju", later: "Ne sada" },
  },

  level: {
    names: {
      listen: "Slušaj",
      burrows: "Igra skrivača",
      detective: "Lisica detektiv",
      echo: "Dolina odjeka",
      stones: "Kamen po kamen",
      climbing: "Drvo za penjanje",
      goosechase: "Trčimo za guskom",
      snowedtracks: "Tragovi u snijegu",
      hurdles: "Prepone",
      woodpecker: "Djetlić",
      bear: "Medo spava",
      raft: "Splav",
      mill: "Mlin",
      run: "Lisica trči",
      cub: "Mama i lisičić",
      ownsong: "Lisičina pjesma",
      concert: "Koncert",
      race: "Trka",
      maze: "Labirint",
      rapids: "Brzaci",
      sledge: "Vožnja saonicama",
      northernlights: "Polarna svjetlost",
    },
    states: { done: "gotovo", next: "na redu", open: "otvoreno", closed: "još zatvoreno" },
    stars: "zvjezdice: {count} od 3",
    language: "Jezik",
    choose: "Koja igra?",
    way: {
      title: "Kako igramo?",
      piano: "Na klaviru",
      claps: "Samo pljeskanje",
      keys: "Bez mikrofona",
      now: "Sada igramo ovako: {way}. Promijeni",
      close: "Zatvori",
    },
    adult: {
      title: "Za odrasle",
      piano: "Lisica ponovo sluša klavir",
      hands: "Lisica ponovo sluša pljesak",
      parents: "Stranica za roditelje …",
      open: "Otvori nivoe …",
      test: "Probna stranica",
      notKept: "Za odrasle: ovaj preglednik ništa ne čuva, pa se sve gubi kad se stranica zatvori.",
      damaged: "Za odrasle: dio sačuvanih podataka je oštećen, pa je stavljen sa strane.",
      outdated: "Za odrasle: ova stranica je zastarjela i više ništa ne čuva. Učitaj je ponovo.",
    },
    home: { note: "Za odrasle: ovaj preglednik može obrisati zvjezdice.", how: "Kako to spriječiti", later: "Ne sada" },
    failed: "Za odrasle: pjesma se nije učitala. Ima li veze s internetom? ({reason})",
    tryAgain: "↻ Pokušaj ponovo",
  },

  who: {
    title: "Čiji je red?",
    add: "Nova lisica",
    // With a capital letter, as it begins the text or stands after a colon like a name. "S" or "sa" goes with the colour, as "sa" is needed before "ž" and "z".
    fox: "{fur} lisica {scarf} šalom",
    foxFurs: { orange: "Riđa", gold: "Zlatna", silver: "Srebrna", brown: "Smeđa", night: "Tamnoplava" },
    foxScarves: { blue: "s plavim", red: "s crvenim", yellow: "sa žutim", green: "sa zelenim", pink: "s ružičastim" },
    // "Boja" for both.
    furs: { orange: "riđa", gold: "zlatna", silver: "srebrna", brown: "smeđa", night: "tamnoplava" },
    scarves: { blue: "plava", red: "crvena", yellow: "žuta", green: "zelena", pink: "ružičasta" },
    signs: { blue: "kapljica", red: "srce", yellow: "sunce", green: "list", pink: "cvijet" },
    played: {
      never: "tek počinje",
      today: "danas",
      yesterday: "jučer",
      days: counted({ one: "prije {count} dan", few: "prije {count} dana", other: "prije {count} dana" }),
    },
    change: "Promijeni: {who}",
    now: "Sada igra: {who}. Promijeni",
    fur: "Boja krzna",
    scarf: "Boja šala",
    scarfWithSign: "{scarf}, sličica: {sign}",
    taken: "{what} (ovu lisicu već ima drugo dijete)",
    name: "Ime, ako želiš",
    nameHint: "Ostaje na ovom uređaju i u tvojim rezervnim kopijama.",
    go: "Igraj s ovom lisicom",
    done: "Gotovo",
    back: "Nazad, bez promjena",
    adult: "Za odrasle",
    delete: "Obriši ovu lisicu …",
    deleting: {
      title: "Obrisati zauvijek: {who}?",
      what: "Brišu se zvjezdice i sve što je osvojeno s ovom lisicom, i to se više ne može vratiti. Druge lisice zadržavaju svoje.",
      sum: "Za brisanje odrasla osoba treba izračunati: {one}\u00a0×\u00a0{other}\u00a0=",
      keep: "Ne briši",
      delete: "Obriši zauvijek",
    },
  },

  home: {
    title: "Stavi Piano Fox na početni ekran",
    close: "Zatvori",
    why: "Ako se ovdje neko vrijeme ne igra, možda samo sedam dana, ovaj preglednik može obrisati sve zvjezdice. Kad se igra s početnog ekrana, to se ne bi trebalo dogoditi.",
    apart: "Zvjezdice se tamo ne sele same: igra na početnom ekranu počinje prazna. Zato ih ponesi u rezervnoj kopiji.",
    steps: {
      backup: "Sačuvaj rezervnu kopiju svih lisica u datoteku.",
      share: "Dodirni „Dijeli” („Share”). Ako to ne vidiš, nalazi se u meniju pored adrese.",
      add: "Pomakni se prema dolje i dodirni „Dodaj na početni zaslon” („Add to Home Screen”). Ako toga nema, prvo otvori ostatak popisa.",
      app: "Ako vidiš „Otvaranje kao web aplikacije” („Open as Web App”), ostavi to uključeno. Zatim dodirni „Dodaj” („Add”).",
      open: "Otvori igru njenom novom ikonom. Tamo dodirni dugme u gornjem desnom uglu, zatim „Stranica za roditelje …” i „Rezervna kopija i vraćanje …”, pa izaberi datoteku.",
    },
    backup: "Napravi kopiju …",
    after: "Od tada uvijek igraj s početnog ekrana: ono što se osvoji na jednom mjestu ne prelazi na drugo.",
    never: "Ne podsjećaj me više",
  },

  backup: {
    title: "Rezervna kopija i vraćanje",
    close: "Zatvori",
    gate: {
      title: "Ovo je za odrasle",
      sum: "Za nastavak odrasla osoba treba izračunati: {one}\u00a0×\u00a0{other}\u00a0=",
      goOn: "Dalje",
      back: "Nazad u igru",
    },
    save: {
      title: "Napravi kopiju",
      what: "Jedna datoteka sa svim lisicama s ovog uređaja: njihova imena i boje, njihove zvjezdice i dokle je koja stigla.",
      names: "U datoteci su imena djece, zato je čuvaj tamo gdje je samo ti možeš otvoriti.",
      nothingSent: "Ništa se ne šalje. Za prelazak na drugi uređaj prenesi datoteku tamo.",
      device: "Štim klavira nije u njoj: svaki uređaj ga sam otkriva.",
      nobody: "Na ovom uređaju se još nije igralo, pa nema ničega za kopiju.",
      button: "Sačuvaj datoteku",
      share: "Sačuvaj datoteku …",
      shareHint: "Zatim izaberi „Spremi u Datoteke” („Save to Files”).",
      saved: "Preglednik je dobio datoteku {name}. Obično je u folderu „Preuzimanja” („Downloads”).",
      shared: "Datoteka {name} je proslijeđena.",
      failed: "Datoteka nije sačuvana. ({reason})",
    },
    restore: {
      title: "Vraćanje",
      what: "Izaberi datoteku s rezervnom kopijom, na primjer piano-fox-2026-12-29.json. Prvo ćeš vidjeti njen sadržaj, i ništa se ne mijenja dok to ne potvrdiš.",
      button: "Izaberi datoteku …",
    },
    keep: {
      title: "Čuva li ovaj preglednik zvjezdice?",
      yes: "Da: obećao je da će ih čuvati, i kad mu ponestane prostora. Samo ti ih možeš obrisati, u njegovim postavkama.",
      no: "Nije to obećao. Može ih obrisati kad mu ponestane prostora, ali to je rijetko. Rezervna kopija pomaže.",
      unknown: "Ovaj preglednik to ne kaže. Rezervna kopija pomaže.",
      apple: "Nije to obećao. Ako se ovdje neko vrijeme ne igra, može ih obrisati, možda već nakon sedam dana. Pomažu početni ekran i rezervna kopija.",
      ask: "Zamoli preglednik da ih čuva",
      refused: "Odgovor je zasad „ne”. Možda će kasnije biti „da”, ako se često igra.",
      home: "Kako koristiti početni ekran …",
    },
    problems: {
      foreign: "Ovo nije rezervna kopija igre Piano Fox. Njeno ime obično počinje sa „piano-fox”.",
      newer: "Ova kopija je iz novije verzije igre Piano Fox. Ponovo učitaj ovu stranicu dok imaš vezu s internetom, pa pokušaj još jednom.",
      damaged: "Ova kopija je oštećena: možda nije prenesena do kraja. Prenesi je još jednom s drugog uređaja ili uzmi stariju.",
      empty: "U ovoj kopiji nema nijedne lisice.",
      huge: "Ova datoteka je prevelika za rezervnu kopiju igre Piano Fox.",
      unreadable: "Ova datoteka se ne može otvoriti. Je li još tamo? Ako se čuva u oblaku, prvo je preuzmi na ovaj uređaj.",
      noRoom: "Ovaj preglednik nema prostora za to.",
      nothingChanged: "Ništa nije promijenjeno.",
    },
    look: {
      title: "Sadržaj datoteke",
      saved: "Sačuvano: {day}",
      unknownDay: "Ne znamo kad je sačuvana.",
      notWhole: "Dio ove datoteke se ne može pročitati i izostavljen je. Sve ostalo je prikazano ovdje.",
      here: "Na ovom uređaju",
      there: "U datoteci",
      both: "Ovdje i u datoteci",
      after: "Zajedno",
      onlyHere: "Samo na ovom uređaju: ostaje isto.",
      onlyThere: "Nema na ovom uređaju: dodaje se, čak i ako je ovdje obrisano.",
      added: "Dodaje se.",
      same: "Ostaje isto.",
      merged: "Oboje se spaja: sve što je osvojeno ovdje ili tamo ostaje osvojeno.",
      sameName: "Još jedno dijete se zove {name}. Ostaju oba.",
      otherFox: "Drugo dijete ima istu lisicu. Da bi oba našla svoju, ova postaje: {fox}.",
      twice: "Je li isto dijete počelo na oba uređaja, svaki put s novom lisicom? Onda ih sada ima dvije. Ona koja nije potrebna može se obrisati: dodirni olovku pored nje.",
      nothingNew: "Sve ovo je već na ovom uređaju.",
      add: "Dodaj na ovaj uređaj",
      replace: "Ili zamijeni sve ovdje …",
      cancel: "Ne mijenjaj ništa",
      done: "Gotovo",
    },
    replace: {
      title: "Zamijeniti sve na ovom uređaju?",
      what: "Onda će ovdje biti samo ono što je u datoteci. Sve što je od tada osvojeno na ovom uređaju se gubi i ne može se vratiti.",
      lost: "Briše se s ovog uređaja",
      back: "Postaje kao u datoteci",
      comes: "Dodaje se",
      keep: "Ne zamjenjuj",
      save: "Prvo sačuvaj ovo što je ovdje",
      really: "Zamijeni zauvijek",
    },
    done: { title: "Gotovo!", all: "Na ovom uređaju su sada ove lisice:", play: "U igru" },
    reached: {
      stars: "Zvjezdice: {count}",
      won: "Osvojene igre: {count}",
      phrases: "Još osvojenih odlomaka: {count}",
      nothing: "Još ništa nije osvojeno",
      played: "Zadnja igra: {when}",
    },
    inFile: "Rezervna kopija igre Piano Fox. Za vraćanje otvori igru, dodirni dugme u gornjem desnom uglu, zatim Stranica za roditelje, a onda Rezervna kopija i vraćanje.",
  },

  parents: {
    title: "Za roditelje",
    close: "Nazad u igru",
    private: "Sve ovo ostaje na ovom uređaju. Ništa se ne šalje.",
    who: "Koje dijete?",
    new: "Još se nije igralo. Kasnije ćeš ovdje naći ono što pomaže ovom djetetu.",
    level: "{world}, nivo {number}: {title}",
    lately: {
      title: "U zadnje vrijeme",
      last: "Zadnji put: {when}",
      days: counted({
        one: "U zadnjih sedam dana: igralo se {count} dan",
        few: "U zadnjih sedam dana: igralo se {count} dana",
        other: "U zadnjih sedam dana: igralo se {count} dana",
      }),
      minutes: counted({ one: "Ukupno oko {count} min", few: "Ukupno oko {count} min", other: "Ukupno oko {count} min" }),
    },
    won: {
      title: "Osvojeni nivoi",
      none: "Još nijedan nivo nije osvojen.",
      count: counted({ one: "Osvojen je {count} nivo", few: "Osvojena su {count} nivoa", other: "Osvojeno je {count} nivoa" }),
    },
    notes: {
      title: "Čitanje nota",
      quick: "Ove note se čitaju brzo: {notes}",
      mixed: "Ove se ponekad zamijene:",
      pair: "{one} i {other}",
      help: "Može pomoći da ih zajedno pogledate, imenujete i svirate naizmjenično.",
      octaves: "C4 je C na sredini klavira. Broj označava oktavu.",
    },
    hard: {
      title: "Odlomci koji su još teški",
      what: "Zadnji put ovi još nisu išli dobro. Može pomoći da ih zajedno polako svirate. Igra ih i sama ponavlja.",
      phrase: "Odlomak {number}",
    },
    skip: {
      title: "Ako negdje zapne",
      what: "Ako je nešto i dalje preteško, može se preskočiti. Sve osvojeno ostaje. Za ono što se preskoči nema zvjezdice.",
      part: "{game}, dio {number} od {of}",
      skipPart: "Preskoči ovaj dio",
      partSkipped: "Dio je preskočen. Igra se nastavlja sljedećim.",
      gameSkipped: "Zadnji dio je preskočen, pa je ova igra gotova.",
      next: "Sljedeći nivo: {level}",
      skipLevel: "Preskoči ovaj nivo",
      levelSkipped: "Nivo je preskočen. Ostaje otvoren i može se igrati u svako doba.",
      undo: "Poništi ovo",
    },
    rhythm: {
      title: "Koliko je igra stroga u ritmu?",
      what: "Ako lisica jako često kaže „Prerano!” ili „Prekasno!”, igra može biti strpljivija.",
      usual: "Kao obično",
      more: "Strpljivije",
      most: "Vrlo strpljivo",
    },
    print: {
      title: "Pjesme na papiru",
      what: "Za sviranje bez ekrana.",
      song: "Pjesma",
      fingers: "S brojevima prstiju",
      button: "Štampaj …",
      source: "Izvor: {source}",
    },
    game: {
      title: "Igra",
      listen: "Ovo pomaže kad se tonovi ili pljesak često ne čuju.",
      backup: "Rezervna kopija i vraćanje …",
    },
    credits: "Autori i izvori",
  },

  help: {
    open: "Pokaži mi moje ruke",
    title: "Tvoje ruke",
  },

  heard: {
    listening: "Još se ništa nije čulo",
    "not listening": "Sada svira igra, pa ne sluša",
    keys: "Zadnje se čulo: {keys}",
    clap: "Zadnje se čulo: pljesak",
    "a sound": "Zadnje se čulo: zvuk, ali nije jasno koji",
  },

  hide: { again: "Poslušaj zov ponovo" },

  notebook: {
    title: "Bilježnica",
    play: "Sviraj slobodno",
    heart: "Daj srce",
  },

  own: { finish: "Moja pjesma je gotova", anew: "Nova pjesma", older: "Ponovo poslušaj pjesmu {number}" },

  voice: {
    again: "Reci to ponovo",
    first: "Dodirni ovdje da me čuješ",
    on: "Lisica govori",
    off: "Lisica je tiho",
  },

  beat: {
    label: "Puls",
    and: "i",
  },
} satisfies Texts;
