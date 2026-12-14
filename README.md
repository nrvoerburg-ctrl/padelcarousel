# Niels Padel Carousel

Padeltoernooitjes voor semi-gevorderde padellers. Fanatisme & gezelligheid staan centraal.

Simpele webapp voor informele padel-toernooimiddagen van de club. Wisselende partners, live schema per baan, scores invoeren via de telefoon.

## Puntentelling

- Spelen tot 21, hardcap (wie het eerst 21 heeft, wint).
- Elk gemaakt punt = 1 punt. Winst: +10. Verlies: −5, per wedstrijd nooit onder 0.
- Uitzitten levert je gemiddelde punten per gespeelde wedstrijd in dat toernooi op.
- Voorbeeld 21–17: winnaars krijgen elk 31, verliezers elk 12.

## Zo werkt een toernooimiddag

1. Beheerder maakt een toernooi aan (datum en beschikbare banen).
2. Spelers maken een account en schrijven zich in (of weer uit).
3. Beheerder drukt op **Start toernooi**. Ronde 1 wordt direct ingedeeld.
4. Iedereen ziet bij **Mijn wedstrijd** zijn baan, partner en tegenstanders, of dat hij uitzit.
5. Eén van de vier spelers voert na afloop de score in.
6. Zodra alle banen klaar zijn, verschijnt de volgende ronde vanzelf.
7. Spelers kunnen tussentijds stoppen (**Ik stop ermee**) of weer instromen. Dat geldt vanaf de volgende ronde.
8. Beheerder sluit af met **Toernooi afsluiten**. Rondes waarin nog niets gespeeld is, worden opgeruimd.

Bij het aanmaken van een account vullen spelers hun 06-nummer, lidmaatschap van Pim Mulier, niveau (5 t/m 8, stappen van 0,5) en eventuele opmerkingen in. Die gegevens zijn alleen zichtbaar voor de speler zelf en de beheerder (tabblad Beheer → Deelnemers).

Als beheerder kun je ook scores corrigeren (tab Uitslagen), banen wijzigen en de huidige ronde opnieuw indelen zolang er nog geen score in staat.

## Eenmalige installatie

### 1. Supabase (database en inloggen)

1. Open je project in [Supabase](https://supabase.com/dashboard).
2. Ga naar **SQL Editor → New query**, plak de inhoud van `supabase/schema.sql` en klik **Run**.
   Doe daarna hetzelfde met elk bestand in `supabase/migrations/`, op volgorde (`002_spelersprofiel.sql`, `003_spelerslijst_beheer.sql`, `004_beheerders_beheren.sql`, `005_ronde_overslaan.sql`, `006_opruimen_rechten.sql`).
3. Ga naar **Authentication → Sign In / Providers → Email** en zet **Confirm email** uit. Dan kunnen spelers direct na het aanmaken van hun account inloggen. De ingebouwde mailservice van Supabase verstuurt maar heel weinig mails per uur, dus anders loop je vast als veel mensen tegelijk een account maken.
4. Ga naar **Project Settings → API Keys** en noteer de **Project URL** en de **Publishable key** (of de *anon public key*).

### 2. Vercel (de website)

1. Ga naar [Vercel](https://vercel.com) → **Add New… → Project** en importeer de GitHub-repository `padelcarousel`.
2. Vercel herkent Vite automatisch. Voeg onder **Environment Variables** toe:
   - `VITE_SUPABASE_URL`: de Project URL
   - `VITE_SUPABASE_KEY`: de Publishable key
3. Klik **Deploy**. Je krijgt een adres zoals `padelcarousel.vercel.app`.

### 3. Afronden

1. Zet in Supabase onder **Authentication → URL Configuration** de **Site URL** op je Vercel-adres. Dat is nodig voor de link bij "wachtwoord vergeten".
2. Open de app en maak een account met **nr.voerburg@gmail.com**. Dat adres is beheerder; je ziet dan het tabblad **Beheer** en de knop **+ Nieuw toernooi**.
   Extra beheerders maak je in de app: pagina **Spelers** → bij de speler op **Maak beheerder**.

## Let op: de gratis database "slaapt"

Supabase zet gratis projecten op pauze na ongeveer een week zonder activiteit. Je data blijft bewaard. **Open daarom een dag voor elk toernooi het Supabase-dashboard en klik zo nodig op "Resume project".**

## Lokaal ontwikkelen

```bash
npm install
cp .env.example .env.local   # vul URL en key in
npm run dev
npm test                     # test indeling en puntentelling
```

## Opbouw

- `src/logic/scheduler.ts`: indeling per ronde (eerlijk uitzitten, partners wisselen)
- `src/logic/scoring.ts`: puntentelling en stand
- `src/pages/`: schermen
- `supabase/schema.sql`: tabellen, rechten en databasefuncties

## Oefenversie

Op `/demo/` (bijv. https://padelcarousel.vercel.app/demo/) staat dezelfde app met nepspelers die alleen in je browser bestaan. Niets komt in de echte database. Bovenin kies je als welke speler je kijkt, laat je de andere banen automatisch invullen of begin je opnieuw.

## Database wakker houden

`api/keepalive.js` wordt twee keer per dag door Vercel aangeroepen (zie `vercel.json`) en spreekt de database kort aan, zodat Supabase het gratis project niet pauzeert.
