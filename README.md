# ATHLETE-XCEL app (testversie)

Proof of concept: een Action Tracer-vest via Bluetooth uitlezen, zonder de
Action Tracer-app. De app zoekt vesten (`$ATP-…`), toont batterij en
sessies, haalt een sessie op en deelt die als ruw bestand in hetzelfde
formaat als de Action Tracer-app, zodat we beide kunnen vergelijken.

Alleen lezen: de app wist of verandert niets op het vest.

## Wat de app nu kan
- Startscherm met slogan, inloggen (wachtwoord vergeten en account maken via de website).
- Home: mijn vest en mijn laatste sessie, met link naar de volledige analyse.
- Vest: zoeken, mijn vest kiezen en een naam geven, sessies uitlezen, als match of training opladen.
- Mijn velden: een veld aanduiden op de satellietkaart (4 hoeken + naam). Bij het opladen kiest de app zelf het dichtstbijzijnde veld, zodat heatmap en replay werken.
- Statistieken: deze maand, dit jaar, alles; matchen en trainingen apart; persoonlijke records; kilometers per maand.
- Profiel: thema (automatisch, licht, donker), spelerspaspoort, uitloggen.
- Taal volgt de telefoon: NL, FR of EN.

## Bestanden
- `src/protocol.ts`: het Bluetooth-protocol van de fabrikant (Developer Edition).
- `src/vest.ts`: verbinden, status, sessielijst, sessie ophalen.
- `src/exportSession.ts`: sessie omzetten naar het formaat van een Action Tracer-bestand.
- `App.tsx`: de schermen.
- `src/theme.tsx`: kleuren (licht en donker) op één plek, voor de branding.
- `src/ui.tsx`: knoppen, kaarten en tekststijlen.
- `src/screens/`: Start, Login, Home, Vest, Stats, Profile.
- `src/sessions.ts`: eigen sessies en persoonlijke statistieken.
- `src/pitch.ts`: veldgeometrie (getest tegen een Action Tracer-bestand: verschil < 15 cm).
- `src/fields.ts`: opgeslagen velden op de telefoon.
- `src/i18n.ts`: teksten in NL, FR en EN.
- `.env.local`: adres en publieke sleutel van Supabase (niet in git).
- `npm run test:protocol`: test van het protocol zonder telefoon.

## Op de Mac (eerste keer)
1. `node -v` moet een versie tonen (20 of hoger).
2. `cd ~/athlete-xcel-app && npm install`
3. Xcode: Instellingen > Accounts > je Apple ID toevoegen (gratis "Personal Team").
4. iPhone met de kabel aan de Mac, "Vertrouw deze computer".
   Op de iPhone: Instellingen > Privacy en beveiliging > Ontwikkelaarsmodus aan.
5. `npx expo run:ios --device` en kies je iPhone.
6. Op de iPhone: Instellingen > Algemeen > VPN en apparaatbeheer > ontwikkelaar vertrouwen.

Daarna: `npm start` op de Mac (zelfde wifi als de iPhone) en de app openen.

## Android
De satellietkaart op Android heeft een Google Maps-sleutel nodig (`android.config.googleMaps.apiKey` in app.json). Op iPhone gebruikt de app Apple Kaarten, zonder sleutel.
