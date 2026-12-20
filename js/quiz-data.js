// ---------------------------------------------------------------
//  DE INHOUD VAN DE QUIZ  (kerstversie)
// ---------------------------------------------------------------
//  De vorige versie (familieweekend bij de Schone Schaapjes) staat
//  op GitHub in de branch "familieweekend-2026".
//
//  De quiz bestaat uit rondes. Elke ronde heeft een soort (kind):
//
//   'quiz'   gewone vragen (zie hieronder)
//   'whois'  Wie is het? Iedereen maakt een profiel, de rest raadt wie het is.
//   'teams'  Teamspel: iedereen kiest een team, de host duidt het winnende team aan.
//   'globe'  Ver van iedereen: kies een plek op de wereldbol, zo ver mogelijk van de rest.
//   'iq'     IQ-test: 5 minuten puzzels oplossen (puzzels in js/iq-puzzles.js).
//   'minigame'  een spelletje op de gsm (code in js/minigames.js):
//            game: 'catch' (cadeaus vangen), 'reflex' (sneeuwbal-reflex), 'memory',
//                  'words' (kerstwoorden ontwarren), 'simon' (kerstlichtjes onthouden),
//                  'gifts' (cadeaudoku, zoals Meowdoku), 'baubles' (kerstballen tikken)
//            seconds: speeltijd, how: korte uitleg, video: optionele uitlegvideo. De beste groep krijgt maxPoints,
//            de rest naar verhouding.
//  Deze kerstquiz gebruikt alleen 'quiz'-rondes; de andere soorten werken nog
//  als je ze er ooit weer bij wilt zetten.
//
//  Punten tellen altijd bij; er gaan nooit punten af.
//
//  Elke ronde kan een uitlegpagina krijgen die vóór de ronde op het grote scherm komt:
//    explain: ['Stap 1…', 'Stap 2…', 'Stap 3…']
//
//  ---- Vragen die zichzelf invullen (dynamic) ----
//    { dynamic: 'playerCount' }        hoeveel mensen zijn er ingelogd? (getal raden)
//    { dynamic: 'previousQuestion' }   wat was de vorige vraag? (meerkeuze)
//    { dynamic: 'leader' }             wie staat er nu op de eerste plaats? (meerkeuze)
//
//  ---- Soorten vragen (type) ----
//
//   'choice'    meerkeuze
//               options: ['A', 'B', 'C', 'D'], correct: 1   (0 = eerste)
//               allCorrect: true              (optioneel: elk antwoord telt als juist)
//
//   'text'      zelf typen; alle antwoorden verschijnen op het grote scherm
//               answers: ['Rudolf', 'Rudolph'] (alle goedgekeurde antwoorden;
//               hoofdletters, accenten en kleine typfouten maken niet uit)
//               scramble: 'TSKRMEIS'          (optioneel: letterpuzzel)
//
//   'number'    een getal raden; hoe dichter, hoe meer punten
//               correct: 1843, tolerance: 60  (verder dan 60 ernaast = 0 punten)
//               unit: 'km'                    (optioneel)
//
//   'location'  een plek aanduiden op de kaart
//               map: 'belgie' of 'europa', lat: 48.58, lon: 7.75, label: 'Straatsburg'
//
//   'order'     dingen in de juiste volgorde zetten
//               items: [...]  in de JUISTE volgorde (worden vanzelf door elkaar gehaald)
//               hint: 'van oud naar nieuw'
//
//  Voor elke vraag:
//    text      de vraag
//    duration  aantal seconden (standaard 25)
//    note      optioneel: een zinnetje dat na het antwoord groot op het scherm komt
//    noPoints  optioneel: true = een vraag voor de fun, niemand krijgt punten
//    media     optioneel: { type: 'image' | 'video' | 'audio', src: 'media/bestand.jpg' }
//
//  Dit bestand wordt alleen door het host-scherm geladen.
// ---------------------------------------------------------------

window.QUIZ = {
  title: 'De Grote Kerstquiz',
  subtitle: 'Vrolijk kerstfeest!',

  // ---- Cadeau-moment ----
  // Na elke ronde (giftEvery: 1) mag een groep een echt cadeautje uit de kerstboom halen.
  // De groepen komen eerlijk om de beurt: wie nog het minst kreeg, is eerst aan de beurt.
  // De host kan ook altijd zelf op "Cadeau openen" klikken. Zet giftEvery op 0 om het uit te zetten.
  // Er wordt telkens één willekeurige tekst gekozen; {naam} wordt de groep die aan de beurt is.
  //   type 'real'  een echt cadeautje (zo staan ze nu allemaal)
  //   type 'bonus' bonuspunten voor die groep (points), 'all' punten voor iedereen,
  //   type 'task'  een opdracht zonder punten
  giftEvery: 1,
  gifts: [
    { type: 'real', text: 'Cadeau voor {naam}: haal een pakje uit de kerstboom!' },
    { type: 'real', text: 'Cadeau voor {naam}: kies samen een pakje uit de boom en maak het open!' },
    { type: 'real', text: 'Cadeau voor {naam}: haal een pakje uit de boom. Iedereen raadt eerst wat erin zit!' },
    { type: 'real', text: 'Cadeau voor {naam}: neem het kleinste pakje uit de boom!' },
    { type: 'real', text: 'Cadeau voor {naam}: neem het pakje dat het hoogst in de boom hangt!' },
    { type: 'real', text: 'Cadeau voor {naam}: de jongste van jullie groep haalt een pakje uit de boom!' },
    { type: 'real', text: 'Cadeau voor {naam}: de oudste van jullie groep haalt een pakje uit de boom!' },
    { type: 'real', text: 'Cadeau voor {naam}: haal een pakje uit de boom met je ogen dicht!' }
  ],

  rounds: [
    // ===================== RONDE 1 =====================
    {
      id: 'oorsprong',
      kind: 'quiz',
      name: 'Hoe Kerstmis begon',
      maxPoints: 1000,
      explain: [
        'Van de Romeinen tot de Kerstman: hoe is Kerstmis ontstaan?',
        'Antwoord op je gsm. Soms kies je, soms typ je of zet je dingen in volgorde.',
        'Juist én snel? Dan krijg je de meeste punten!'
      ],
      questions: [
        {
          type: 'choice',
          text: 'Uit welk land komt de traditie van de versierde kerstboom?',
          options: ['Frankrijk', 'Duitsland', 'Engeland', 'Finland'],
          correct: 1,
          duration: 20
        },
        {
          type: 'choice',
          text: 'Welk Romeins feest eind december wordt vaak gezien als voorloper van onze kerstfeesten?',
          options: ['Lupercalia', 'Floralia', 'Saturnalia', 'Vestalia'],
          correct: 2,
          duration: 20,
          note: 'De Romeinen feestten toen al met lekker eten en cadeautjes.'
        },
        {
          type: 'choice',
          text: 'Op welke heilige is de Kerstman gebaseerd?',
          options: ['Sint-Maarten', 'Sint-Jozef', 'Sint-Nicolaas', 'Sint-Valentijn'],
          correct: 2,
          duration: 15,
          note: 'Onze eigen Sinterklaas dus. Hij reisde naar Amerika en kwam terug met een rendierslee.'
        },
        {
          type: 'number',
          text: 'In welk jaar werd de allereerste kerstkaart verstuurd?',
          correct: 1843,
          tolerance: 60,
          duration: 20,
          note: 'In Engeland, door Henry Cole. Hij had gewoon geen zin om al zijn brieven te schrijven.'
        },
        {
          type: 'choice',
          text: 'Waar staat de X in "Xmas" voor?',
          options: ['Extra', 'Een kruisje', 'De Griekse letter chi, van Christus', 'Een kusje'],
          correct: 2,
          duration: 20
        },
        {
          type: 'order',
          text: 'Wat kwam er het eerst?',
          hint: 'van oud naar nieuw',
          items: ['De eerste kerstkaart', 'Elektrische kerstlichtjes', 'De Coca-Cola-Kerstman', 'De film Home Alone'],
          duration: 35
        },
        {
          type: 'text',
          text: 'De drie koningen brachten goud, wierook en …?',
          answers: ['Mirre', 'Mirrhe', 'Myrrhe', 'Myrre'],
          duration: 25
        },
        {
          type: 'choice',
          text: 'Uit welk land komt de kerstster, de rode kerstplant?',
          options: ['Mexico', 'Italië', 'Nederland', 'China'],
          correct: 0,
          duration: 20
        },
        {
          type: 'choice',
          text: 'Wanneer mag de kerstboom de deur uit?',
          options: ['Na Driekoningen', 'Als hij kaal is', 'Ergens in maart', 'Nooit, hij blijft staan'],
          correct: 0,
          allCorrect: true,
          noPoints: true,
          duration: 15,
          note: 'Traditioneel na Driekoningen, 6 januari. Maar wie luistert daar nog naar?'
        }
      ]
    },

    // ----- Spelletje -----
    {
      id: 'g-cadeaus',
      kind: 'minigame',
      game: 'catch',
      name: 'Cadeaus vangen',
      desc: 'Spelletje: anderhalve minuut tikken',
      how: 'Tik op de cadeautjes, niet op de steenkool!',
      seconds: 90,
      maxPoints: 1000,
      explain: [
        'Op jullie gsm verschijnen cadeautjes. Tik ze zo snel mogelijk aan!',
        'Een ster is 2 waard. Tik je op steenkool? Dan verlies je er 2.',
        'De groep die het meest vangt, krijgt 1000 punten. De rest naar verhouding.'
      ]
    },

    // ===================== RONDE 2 =====================
    {
      id: 'films',
      kind: 'quiz',
      name: 'Kerstfilms',
      maxPoints: 1000,
      explain: [
        'Popcorn klaar? Deze ronde gaat over de bekendste kerstfilms.',
        'Van Home Alone tot de Grinch: hoe goed heb je opgelet in de zetel?',
        'Juist én snel? Dan krijg je de meeste punten!'
      ],
      questions: [
        {
          type: 'choice',
          text: 'Hoe heet het jongetje dat in Home Alone alleen thuis achterblijft?',
          options: ['Buzz', 'Kevin', 'Harry', 'Marv'],
          correct: 1,
          duration: 15
        },
        {
          type: 'choice',
          text: 'Hoe noemen de twee inbrekers in Home Alone zichzelf?',
          options: ['De Natte Bandieten', 'De Kerstdieven', 'De Sneeuwboeven', 'De Nachtuilen'],
          correct: 0,
          duration: 20,
          note: 'The Wet Bandits! Ze lieten overal de kraan openstaan.'
        },
        {
          type: 'choice',
          text: 'In welke stad raakt Kevin verloren in Home Alone 2?',
          options: ['Chicago', 'Los Angeles', 'New York', 'Miami'],
          correct: 2,
          duration: 15
        },
        {
          type: 'choice',
          text: 'Welke acteur speelt de grote elf Buddy in de film "Elf"?',
          options: ['Jim Carrey', 'Will Ferrell', 'Adam Sandler', 'Ben Stiller'],
          correct: 1,
          duration: 20
        },
        {
          type: 'text',
          text: 'Hoe heet de trouwe hond van de Grinch?',
          answers: ['Max'],
          duration: 25
        },
        {
          type: 'text',
          text: 'Hoe heet de gierige oude man in "A Christmas Carol"?',
          answers: ['Scrooge', 'Ebenezer Scrooge', 'Ebenezer'],
          duration: 30,
          note: 'Weetje: Dagobert Duck heet in het Engels Scrooge McDuck, naar hem genoemd!'
        },
        {
          type: 'order',
          text: 'Welke kerstfilm kwam het eerst uit?',
          hint: 'van oud naar nieuw',
          items: ["It's a Wonderful Life", 'Home Alone', 'The Polar Express', 'Klaus'],
          duration: 35
        },
        {
          type: 'text',
          text: 'Raad de kerstfilm:  🚂 ❄️ 🎅 🔔',
          answers: ['The Polar Express', 'Polar Express', 'De Polar Express', 'Polar Expres'],
          duration: 30
        },
        {
          type: 'choice',
          text: 'Is Die Hard een kerstfilm?',
          options: ['Ja', 'Nee', 'Ja, natuurlijk', 'Ik heb hem nooit gezien'],
          correct: 0,
          allCorrect: true,
          noPoints: true,
          duration: 15,
          note: 'Hij speelt zich af op een kerstfeestje. De discussie blijft.'
        }
      ]
    },

    // ----- Spelletje -----
    {
      id: 'g-memory',
      kind: 'minigame',
      game: 'memory',
      name: 'Kerst-memory',
      desc: 'Spelletje: zoek de paren',
      how: 'Zoek de 8 paren, zo snel mogelijk.',
      seconds: 150,
      maxPoints: 1000,
      explain: [
        'Op jullie gsm liggen 16 kaartjes. Zoek de 8 paren.',
        'Alles gevonden voor de tijd om is? Dan telt ook jullie snelheid.',
        'Werk samen: wie onthoudt waar het rendier lag?'
      ]
    },

    // ===================== RONDE 3 =====================
    {
      id: 'wereld',
      kind: 'quiz',
      name: 'Kerst rond de wereld',
      maxPoints: 1000,
      explain: [
        'Niet iedereen viert Kerstmis zoals wij. Deze ronde reist rond de wereld.',
        'Soms moet je een plek aanduiden op de kaart.',
        'Juist én snel? Dan krijg je de meeste punten!'
      ],
      questions: [
        {
          type: 'choice',
          text: 'In welk land eten heel veel mensen op kerstavond KFC?',
          options: ['Japan', 'Amerika', 'Brazilië', 'Australië'],
          correct: 0,
          duration: 20,
          note: 'Wie wil aanschuiven, bestelt best weken op voorhand!'
        },
        {
          type: 'choice',
          text: 'Wie brengt in Italië op 6 januari cadeautjes, vliegend op een bezem?',
          options: ['La Befana', 'Babbo Natale', 'Il Grinch', 'Santa Lucia'],
          correct: 0,
          duration: 20,
          note: 'Een vriendelijke heks. Stoute kinderen krijgen een stukje kool.'
        },
        {
          type: 'choice',
          text: 'In welk land ligt het officiële "Dorp van de Kerstman"?',
          options: ['Noorwegen', 'Zweden', 'IJsland', 'Finland'],
          correct: 3,
          duration: 20,
          note: 'In Rovaniemi, op de poolcirkel. Je kunt er zijn post versturen.'
        },
        {
          type: 'location',
          text: 'Waar ligt Straatsburg, de "hoofdstad van Kerstmis" met een van de oudste kerstmarkten?',
          map: 'europa',
          lat: 48.5734,
          lon: 7.7521,
          label: 'Straatsburg',
          duration: 25
        },
        {
          type: 'choice',
          text: 'Welk seizoen is het met Kerstmis in Australië?',
          options: ['Winter', 'Lente', 'Zomer', 'Herfst'],
          correct: 2,
          duration: 15,
          note: 'Kerstman in korte broek, op het strand!'
        },
        {
          type: 'number',
          text: 'In IJsland komen er voor Kerstmis ondeugende kerstkabouters op bezoek. Hoeveel?',
          correct: 13,
          tolerance: 9,
          duration: 20,
          note: 'Dertien! Eén van hen likt stiekem de potten uit.'
        },
        {
          type: 'choice',
          text: 'Welk land schenkt Londen elk jaar de grote kerstboom op Trafalgar Square?',
          options: ['Noorwegen', 'Zwitserland', 'Canada', 'België'],
          correct: 0,
          duration: 20,
          note: 'Als bedankje voor de hulp tijdens de Tweede Wereldoorlog.'
        },
        {
          type: 'choice',
          text: 'Op welke dag brengt de Sint in België de cadeautjes?',
          options: ['5 december', '6 december', '24 december', '25 december'],
          correct: 1,
          duration: 15
        },
        {
          type: 'choice',
          text: 'Wat is het lekkerste op kerstavond?',
          options: ['Het eten', 'Het dessert', 'De cadeautjes', 'Alles'],
          correct: 3,
          allCorrect: true,
          noPoints: true,
          duration: 15,
          note: 'Juist antwoord: alles. Behalve de spruitjes.'
        }
      ]
    },

    // ----- Spelletje -----
    {
      id: 'g-woorden',
      kind: 'minigame',
      game: 'words',
      name: 'Kerstwoorden',
      desc: 'Spelletje: woorden ontwarren',
      how: 'Welk kerstwoord zit verstopt in de letters?',
      seconds: 240,
      maxPoints: 1000,
      explain: [
        'Op jullie gsm staan door elkaar gehusselde letters. Welk kerstwoord is het?',
        'Typ het woord. Te moeilijk? Sla het over.',
        'De groep met de meeste woorden wint.'
      ]
    },

    // ----- Spelletje -----
    {
      id: 'g-reflex',
      kind: 'minigame',
      game: 'reflex',
      name: 'Sneeuwbal-reflex',
      desc: 'Spelletje: wie is het snelst?',
      how: 'Wacht op de sneeuwbal en tik zo snel mogelijk.',
      seconds: 180,
      maxPoints: 1000,
      explain: [
        'Jullie hebben 3 minuten en zoveel pogingen als je wilt. Wacht tot de sneeuwbal verschijnt en tik dan meteen!',
        'Te vroeg getikt? Dan krijg je 1 seconde straf. Jullie 10 beste pogingen tellen.',
        'Tip: laat telkens iemand anders van de groep tikken.'
      ]
    },

    // ----- Spelletje -----
    {
      id: 'g-kerstballen',
      kind: 'minigame',
      game: 'baubles',
      name: 'Kerstballen tikken',
      desc: 'Spelletje: tik de kerstballen',
      how: 'Tik zo snel mogelijk alle kerstballen aan. Na 5 rondes: de volgende speler!',
      seconds: 300,
      maxPoints: 1000,
      explain: [
        'In een vak van 5 op 5 verschijnen kerstballen. Tik ze zo snel mogelijk allemaal aan!',
        'Je speelt 5 rondes: eerst 3 ballen, dan steeds meer. Daarna zie je je gemiddelde snelheid.',
        'Geef de gsm door aan de volgende speler van je groep. De snelste speler telt voor de groep!'
      ]
    },

    // ===================== RONDE 4 =====================
    {
      id: 'muziek',
      kind: 'quiz',
      name: 'Kerstliedjes & rendieren',
      maxPoints: 1000,
      explain: [
        'De laatste ronde: kerstliedjes, rendieren en de Kerstman zelf.',
        'Neurie gerust mee. Maar niet te luid, je buur moet nadenken.',
        'Juist én snel? Dan krijg je de meeste punten!'
      ],
      questions: [
        {
          type: 'number',
          text: 'In welk jaar kwam "All I Want for Christmas Is You" van Mariah Carey uit?',
          correct: 1994,
          tolerance: 15,
          duration: 20,
          note: 'En elk jaar staat het opnieuw in de hitlijsten.'
        },
        {
          type: 'choice',
          text: 'Wie zong oorspronkelijk "Last Christmas"?',
          options: ['George Michael solo', 'Wham!', 'Queen', 'ABBA'],
          correct: 1,
          duration: 20
        },
        {
          type: 'choice',
          text: 'In welk land werd "Stille Nacht" geschreven?',
          options: ['Duitsland', 'Zwitserland', 'Oostenrijk', 'België'],
          correct: 2,
          duration: 20,
          note: 'In 1818, in een klein dorpje bij Salzburg.'
        },
        {
          type: 'choice',
          text: 'Waar werd "Jingle Bells" in 1965 als eerste lied ooit gespeeld?',
          options: ['Op de maan', 'In de ruimte', 'Op tv', 'Op de radio'],
          correct: 1,
          duration: 20,
          note: 'Astronauten speelden het op een mondharmonica en belletjes.'
        },
        {
          type: 'text',
          text: 'Vul aan: "Rudolph the red-nosed …"',
          answers: ['Reindeer', 'Rendier', 'Raindeer'],
          duration: 25
        },
        {
          type: 'choice',
          text: 'Wie componeerde het kerstballet "De Notenkraker"?',
          options: ['Mozart', 'Beethoven', 'Tsjaikovski', 'Bach'],
          correct: 2,
          duration: 20
        },
        {
          type: 'number',
          text: 'Hoeveel rendieren trekken de slee van de Kerstman, zonder Rudolf?',
          correct: 8,
          tolerance: 5,
          duration: 20,
          note: 'Met Rudolf erbij zijn het er negen.'
        },
        {
          type: 'number',
          text: 'Hoeveel cadeaus krijg je in totaal in het lied "The Twelve Days of Christmas"?',
          correct: 364,
          tolerance: 300,
          duration: 25,
          note: '364! Waaronder heel veel vogels.'
        },
        {
          type: 'choice',
          text: 'Wie zingt het luidst mee met "All I Want for Christmas Is You"?',
          options: ['Ik', 'Mijn buur', 'Iedereen', 'Niemand… tot het refrein'],
          correct: 3,
          allCorrect: true,
          noPoints: true,
          duration: 15,
          note: 'Wie bij het refrein stil blijft, doet de afwas.'
        }
      ]
    },

    // ----- Spelletje -----
    {
      id: 'g-lichtjes',
      kind: 'minigame',
      game: 'simon',
      name: 'Kerstlichtjes',
      desc: 'Spelletje: onthoud de volgorde',
      how: 'Onthoud welke lichtjes oplichten en tik ze na.',
      seconds: 240,
      maxPoints: 1000,
      explain: [
        'De kerstlichtjes op jullie gsm lichten op in een volgorde. Tik ze na!',
        'Elke keer komt er een lichtje bij. Fout? Dan begin je opnieuw.',
        'De langste reeks telt.'
      ]
    },

    // ----- Spelletje -----
    {
      id: 'g-cadeaudoku',
      kind: 'minigame',
      game: 'gifts',
      name: 'Cadeaudoku',
      video: 'media/cadeaudoku-uitleg.mp4', // uitlegvideo op het grote scherm (met Nederlandse stem)
      desc: 'Spelletje: verstop de cadeautjes',
      how: 'Zet in elk kleurvak één cadeau. Ze mogen elkaar niet raken!',
      seconds: 600,
      maxPoints: 1000,
      explain: [
        'Zet in elk kleurvak precies één cadeautje, met één cadeau per rij en per kolom.',
        'Cadeautjes mogen elkaar niet raken, ook niet schuin. Tik één keer voor een ✕ als hulpje, twee keer voor een 🎁. Sleep over vakjes voor snelle kruisjes.',
        'Elke groep krijgt dezelfde puzzels, steeds een beetje groter. Wie lost er de meeste op in 10 minuten?'
      ]
    }
  ]
};
