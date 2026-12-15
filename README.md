# ATHLETE-XCEL app

De telefoon-app van [ATHLETE-XCEL](https://www.athlete-xcel.com): het GPS-vest
uitlezen via Bluetooth, sessies opladen naar het platform, en je cijfers,
analyse, replay en awards bekijken. Spelers en trainers gebruiken dezelfde
app: een club- of stafaccount krijgt de trainersmodus in het tabblad Vest.

Gemaakt met Expo (React Native). De app gebruikt het Supabase-project van het
platform en de upload van de website (`/api/gps-session`): niets wordt dubbel
bewaard. Alleen lezen: de app wist of verandert niets op een vest.

## Wat de app kan
- **Home**: mijn vest en batterij, doel van de week, dagelijkse check-in, Matchdag (volgende match, checklist en herinneringen), Extra training en de laatste sessies.
- **Vest**: zoeken en koppelen, opname starten en stoppen, uitlezen, opladen als match (met de matchvragen) of training, uitleg en lampjes. Ook een GPS-bestand van een ander vest opladen (raw, TCX of GPX). Trainers: vesten aan spelers koppelen en alle vesten na elkaar uitlezen.
- **Statistieken**: cijfers per periode, het seizoen (vanaf 1 juli), alle sessies, en per sessie de analyse (heatmap, replay, sprints, intensiteit, snelheidszones, vergelijken, speelrichting). Tik op een cijfer voor uitleg.
- **Extra training**: oefeningen per thema (snelheid, conditie, blijven sprinten, snel starten en stoppen), met de hoeveelheid per leeftijd. Trainingsideeën, geen medisch advies: een gediplomeerde trainer kijkt de teksten na.
- **Awards**: reeks, medailles en persoonlijke records.
- **Scouts**: een eigen app met Radar, Spelers zoeken, Mijn spelers (beslissing en notitie per speler) en de schaduwploeg op de ronde knop. Dezelfde regels als op de website: spelers onder 13 nooit in een rangschikking; het volledige rapport opent op de website. Schaduwploeg wordt later Scout Pro, gratis tijdens de pilot.
- **Profiel**: paspoort bewerken, mijn velden (satellietkaart), instellingen zoals op de website.
- Taal volgt de telefoon: NL, FR of EN.

## Waar staat wat

| Map of bestand | Wat |
| --- | --- |
| `App.tsx` | Inloggen en de vijf tabbladen |
| `src/screens/` | Eén bestand per scherm |
| `src/protocol.ts`, `src/vest.ts` | Het Bluetooth-protocol van het vest (Nordic UART) en de verbinding |
| `src/exportSession.ts`, `src/upload.ts` | Een opname als Action Tracer-bestand, gezipt naar het platform |
| `src/pitch.ts`, `src/fields.ts` | Veldgeometrie (getest: verschil < 15 cm) en velden op de telefoon |
| `src/shared/` | **Kopieën van `lib/` van de website** (awards, doel van de week, grafieken, vergelijken). Eerst op de website aanpassen, dan kopiëren, zodat beide hetzelfde rekenen |
| `src/i18n.ts` | Nederlandse en Franse teksten, met de Engelse tekst als sleutel |
| `src/theme.tsx`, `src/ui.tsx` | Kleuren (licht en donker) en de kleine bouwstenen |
| `.env.local` | Adres en publieke sleutel van Supabase (niet in git) |

## Op de Mac (eerste keer)
1. `node -v` moet een versie tonen (20 of hoger).
2. `cd ~/athlete-xcel-app && npm install`
3. Xcode: Instellingen > Accounts > je Apple ID toevoegen.
4. iPhone met de kabel aan de Mac, "Vertrouw deze computer".
   Op de iPhone: Instellingen > Privacy en beveiliging > Ontwikkelaarsmodus aan.
5. `npx expo run:ios --device` en kies je iPhone.
6. Op de iPhone: Instellingen > Algemeen > VPN en apparaatbeheer > ontwikkelaar vertrouwen.

Daarna: `npm start` op de Mac (zelfde wifi als de iPhone) en de app openen.
Zo'n ontwikkelversie werkt alleen terwijl `npm start` draait, en met een
gratis Apple-account vervalt ze na 7 dagen. Testers gebruiken TestFlight.

## Versies voor testers (EAS)

```
npx eas-cli build --platform android --profile preview      # Android: downloadlink
npx eas-cli build --platform ios --profile production       # iPhone: voor TestFlight
npx eas-cli submit --platform ios --latest
```

`npm run env:eas` zet de drie publieke instellingen uit `.env.local` één keer
op EAS, zonder ze te tonen. Android heeft voor de satellietkaart een Google
Maps-sleutel nodig: de EAS-variabele `GOOGLE_MAPS_ANDROID_KEY` (zie
`app.config.js`). Op de iPhone gebruikt de app Apple Kaarten, zonder sleutel.

## Controles

```
npm run typecheck
npm run test:protocol
```

## Afspraken
- Alleen data van het GPS-vest telt.
- GPS-posities verlaten de telefoon alleen in een upload; de server bewaart de cijfers en grafieken, nooit de posities.
- Velden, het gekoppelde vest, verborgen en opgeladen opnames en de volgende match blijven op de telefoon. Herinneringen zijn meldingen op de telefoon zelf.
