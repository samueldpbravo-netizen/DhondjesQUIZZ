# De Grote Kerstquiz

Een live kerstquiz: de host toont de vragen op een groot scherm,
spelers doen mee op hun gsm met een code.

De vorige versie (het familieweekend bij de Schone Schaapjes, in chaletstijl)
staat op GitHub in de branch `familieweekend-2026`.

## Hoe het werkt

1. Open `host.html` op het toestel dat op het grote scherm getoond wordt en klik op **Open de quiz**
   (die klik zet ook het geluid aan).
2. Er verschijnt een code van 6 cijfers. Spelers gaan op hun gsm naar de site (`index.html`),
   geven eerst de code in en daarna hun naam.
3. De namen verschijnen op het grote scherm. Klik op een naam om ze te wijzigen of te verwijderen.
4. Klik op **Start**, kies een ronde en speel.

Het grote scherm gaat schermvullend bij **Open de quiz**; met de knop **⛶ Volledig scherm** bovenaan of de toets **F** schakel je het aan of uit.

Per vraag: **Toon antwoord** → **Stand** → **Volgende vraag**.
Spatie, Enter of pijltje rechts doet hetzelfde als de knop rechtsonder.

## Bestanden

| Bestand | Wat het doet |
| --- | --- |
| `index.html` | Scherm voor spelers (gsm) |
| `host.html` | Het grote scherm van de host |
| `js/quiz-data.js` | **De vragen**, per ronde |
| `js/firebase-config.js` | **Je Firebase-gegevens** |
| `css/style.css` | Het thema (kleuren, plaketten, animaties) |
| `js/sfx.js`, `js/fx.js` | Geluidseffecten en visuele effecten |
| `js/host.js`, `js/player.js`, `js/common.js`, `js/store.js` | Spellogica en verbinding |
| `media/` | Foto's, video's en geluid voor de vragen |
| `media/maps/` | Kaarten voor de locatievragen |
| `database.rules.json` | Regels voor de Firebase-database |

## Achtergrondfoto

Zet je eigen foto in de map `media` met de naam **`achtergrond.jpg`**.
Ze wordt dan automatisch als achtergrond gebruikt op alle schermen.
Zonder foto zie je een getekende haardvuur-achtergrond.

## Soorten vragen

Alles staat in `js/quiz-data.js`; bovenaan dat bestand staat de volledige uitleg.

| type | Wat de speler doet |
| --- | --- |
| `choice` | Meerkeuze (2 tot 4 antwoorden) |
| `text` | Zelf typen; alle antwoorden verschijnen op het grote scherm. Met `scramble` wordt het een letterpuzzel. |
| `number` | Een getal raden; hoe dichter, hoe meer punten |
| `location` | Een plek aanduiden op de kaart (`belgie` of `europa`) |
| `order` | Dingen in de juiste volgorde zetten |

Elke vraag heeft een timer (`duration`, standaard 25 seconden) en kan een foto, video of
geluid tonen met `media: { type: 'image', src: 'media/foto.jpg' }`.

Bij getypte antwoorden kan de host na de onthulling op een antwoord klikken om het
toch goed (of fout) te rekenen.

## Punten

- Juist antwoord: 500 punten + tot 500 extra voor snelheid.
- Getal, locatie en volgorde geven ook punten als je er dichtbij zit.
- Groepsscore = gemiddelde van de leden (eerlijk bij ongelijke groepen).

## Testen zonder Firebase (demo-modus)

Zolang `js/firebase-config.js` niet is ingevuld, werkt alles tussen tabbladen van
dezelfde browser: open `host.html` in één tabblad en `index.html` in een paar andere.
Elk tabblad is een aparte speler.

## Firebase koppelen (om echt online te spelen)

1. Ga naar <https://console.firebase.google.com> en maak een project.
2. Kies **Build > Realtime Database > Create database** (regio bv. `europe-west1`).
3. Open het tabblad **Rules**, plak de inhoud van `database.rules.json` en klik **Publish**.
4. Ga naar **Projectinstellingen > Jouw apps**, voeg een web-app (`</>`) toe en kopieer de `firebaseConfig`.
5. Plak die in `js/firebase-config.js` als `window.FIREBASE_CONFIG = { ... };`.
   Controleer dat `databaseURL` erin staat.

> De regels in `database.rules.json` laten iedereen met een spelcode lezen en schrijven.
> Prima om te testen; later maken we dit strenger.

### Meer dan 99 spelers

Het gratis Firebase-plan (Spark) laat 100 toestellen tegelijk toe, de host inbegrepen.
Daarom staat de limiet op 99 spelers (`MAX_PLAYERS` in `js/common.js`).
Voor meer spelers schakel je het Firebase-project over naar het Blaze-plan en verhoog je dat getal.

## Online zetten met GitHub Pages

1. **Settings > Pages > Deploy from a branch**, kies `main` en `/ (root)`.
2. Spelers gaan naar `https://<gebruikersnaam>.github.io/<repo>/`,
   de host naar `.../host.html`.

## Spelen in 4 groepen

De mensen zitten fysiek in 4 groepen; elke groep speelt samen op één gsm.
Bij het meedoen geeft elke groep een groepsnaam in (er staan suggesties klaar,
zoals De Rendieren of De Elfjes).

## Rondes en spelletjes

Alle vragen, spelletjes, tijden en uitlegteksten staan in `js/quiz-data.js`.
Voor elke ronde komt eerst een uitlegpagina op het grote scherm.
De host kiest zelf de volgorde: klik in het keuzescherm op de ronde die je nu wilt spelen.

| Ronde | Inhoud |
| --- | --- |
| Hoe Kerstmis begon | 9 vragen over de oorsprong en tradities van Kerstmis |
| Kerstfilms | 9 vragen over Home Alone, Elf, de Grinch en meer |
| Kerst rond de wereld | 9 vragen over hoe Kerstmis gevierd wordt in andere landen |
| Kerstliedjes & rendieren | 9 vragen over kerstmuziek, rendieren en de Kerstman |

Elke vragenronde eindigt met een grapvraag die geen punten geeft.

De 7 spelletjes (code in `js/minigames.js`; de speeltijd per spel staat bij `seconds` in `js/quiz-data.js`). De beste groep krijgt 1000 punten, de rest naar verhouding.

| Spelletje | Hoe het werkt |
| --- | --- |
| Cadeaus vangen | Anderhalve minuut cadeautjes aantikken; steenkool kost punten |
| Kerst-memory | De 8 paren zoeken; wie alles vindt, krijgt ook punten voor snelheid |
| Kerstwoorden | Door elkaar gehusselde kerstwoorden ontwarren |
| Sneeuwbal-reflex | Zo snel mogelijk tikken als de sneeuwbal verschijnt; zoveel pogingen als je wilt, de 10 beste tellen (3 minuten) |
| Kerstballen tikken | 5 rondes in een 5x5-vak (3 tot 7 ballen) zo snel mogelijk aantikken; daarna de volgende speler van de groep. De snelste speler telt (5 minuten) |
| Kerstlichtjes | De volgorde onthouden waarin de lichtjes oplichten; de langste reeks telt |
| Cadeaudoku | Zoals Meowdoku: in elk kleurvak precies één cadeau, één per rij en kolom, en ze raken elkaar niet. Tik voor ✕ of 🎁, sleep voor snelle kruisjes. Alle groepen krijgen dezelfde puzzels, steeds groter (10 minuten). Op de uitlegpagina speelt een uitlegvideo (`media/cadeaudoku-uitleg.mp4`) |

## Cadeau-moment

Na elke ronde verschijnt er een cadeau-moment op het grote scherm: een groep mag een
echt pakje uit de kerstboom halen. De groepen komen eerlijk om de beurt (wie nog het minst
kreeg, is eerst). De host kan ook altijd zelf op "🎁 Cadeau openen" klikken in het keuzescherm.
De teksten (bv. "neem het kleinste pakje") staan onder `gifts` in `js/quiz-data.js`;
zet `giftEvery` op 0 om het automatische cadeau-moment uit te zetten.

### Het kerstthema

- **Achtergrond:** een getekende kerstkamer met een versierde boom, knipperende lichtjes,
  sneeuw achter het raam en een haardvuur met kousen (`js/scene.js`).
- **Sneeuw en confetti:** `js/fx.js`.
- **Muziek:** speelt op het grote scherm zodra je op "Open de quiz" klikt: een speeldoos met
  Jingle Bells, Deck the Halls en We Wish You a Merry Christmas (vrij van auteursrechten) met
  sleebelletjes, en een spannender deuntje tijdens vragen en spelletjes (`js/sfx.js`).
  Met de knop "Muziek" bovenaan zet je ze aan of uit.
- **Eigen muziek:** zet een mp3-bestand in de map `media` met de naam **`muziek.mp3`**;
  dan speelt dat in een lus in plaats van de ingebouwde liedjes.
- **Kleuren en lettertypes:** onderaan `css/style.css`, onder "Kerstthema".

### Extra's tijdens het spel

- **Aftellen:** voor elke vraag telt het scherm af: 3, 2, 1.
- **Snelste antwoord:** na elke vraag zie je wie het snelst juist was.
- **Reeksen:** wie 3 of meer vragen na elkaar juist heeft, krijgt een vlammetje bij zijn naam.
- **Inhalen:** in de tussenstand schuiven de namen van hun oude naar hun nieuwe plaats.
- **Reacties:** tussen de vragen kunnen spelers op hun gsm een emoji sturen die over het grote scherm zweeft.
- **Vraag voor de fun:** zet `noPoints: true` bij een vraag en niemand krijgt er punten voor.
- **Opmerking na een vraag:** zet `note: 'tekst'` bij een vraag en die tekst komt groot op het scherm na het antwoord.

Punten tellen altijd bij; er gaan nooit punten af.

### IQ-puzzels aanpassen

De 50 puzzels staan in `js/iq-puzzles.js`, met bovenaan de uitleg per soort
(getallenreeks, denkvraag, meerkeuze, woordpuzzel, mini-sudoku, blokken slepen, figuren).
