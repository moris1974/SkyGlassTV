# HANDOFF — SkyGlass TV (ecosistema IPTV Android + Web)

Ultimo aggiornamento: 26/12/2026. L'utente scrive in italiano.

## Goal
Lettore IPTV BYOC (vuoto, nessun contenuto incluso): web app Next.js su Vercel + app Android nativa, un backend Supabase.

Fasi: 1) backend e API (fatta) · 2) home e `/manage` (fatta) · 3) parser M3U/Xtream/Stalker + Web Player `/player` con `hls.js`, EPG, ricerca globale, preferiti, "continua a guardare", PiP, multi-playlist, parental control, nascondi categorie · 4) app Android: Kotlin, Compose (`androidx.tv.material3`), Media3, touch e D-Pad, pairing con polling, PiP. Stripe è solo predisposto nella specifica.

Vincoli dell'utente:
- Login con **Mac Address** (`00:1A:79:XX:XX:XX`) + **Device Key** numerica di 4-6 cifre.
- Nome: **SkyGlass TV**, provvisorio per le prove (l'alternativa discussa è "GlassTv"). Grafica in stile Shamel.tv: sfondo scuro bordeaux/viola → blu notte con rete di onde, card bianca, pulsante Login `#2538F5`, card DOWNLOAD separata. Logo e sfondo sono originali.

## Current Progress
Progetto in `iptv-ecosystem/web` (Next.js 16, TypeScript, Tailwind 4). Istruzioni in `web/README.md`.
- API: `src/app/api/device/{register,status,source}`, `api/sync`, `api/proxy`.
- Librerie: `src/lib/{api,supabase,proxy-core,mac}.ts`.
- Pagine: `src/app/{page.tsx,ui.tsx}`, `manage/page.tsx`, `player/page.tsx` (segnaposto).
- DB: `supabase/schema.sql` (database nuovo), `supabase/migrazione-mac-key.sql` (database con lo schema precedente).
- La colonna `devices.pin` contiene la Device Key. `devices.device_id` è solo interno.
- Auth: header `X-Device-Mac` e `X-Device-Key`.

Stato esterno: l'utente ha confermato la registrazione di un dispositivo su Supabase con la versione della Fase 1. Non ha confermato di aver eseguito la migrazione, fatto il push su GitHub o il deploy della versione MAC + Key.

Ultimo ritocco: layout compatto (login e dashboard entrano in 1366×650; la card Download compare solo fuori dalla dashboard). Il portale della versione precedente è online e funzionante su Vercel + Supabase (confermato dall'utente).

Fase 3 (Web Player) scritta: `web/src/app/player/{page,video}.tsx`, `src/app/session.tsx` (login condiviso con `/manage`), `src/lib/parsers/{types,m3u,xtream,stalker,xmltv}.ts`, `src/lib/candidates.ts`. Il proxy serve le richieste `bytes=N-` a blocchi di 8 MB. Provata in Chrome con un server IPTV finto (`/tmp/e2e`): tutte e tre le sorgenti, live/film/serie, EPG, ricerca globale, preferiti, ripresa, film da 40 MB attraverso il proxy.

Non fatti: PIN parentale e categorie nascoste.

Fase 4 (app Android) scritta in `android/` (un solo modulo; `data/` Kotlin puro, `ui/`, `player/`). APK compilato da `.github/workflows/android.yml`; serve la variabile GitHub `API_URL`. **L'interfaccia e il player Android non sono mai stati compilati né eseguiti** (l'SDK non è raggiungibile dall'ambiente cloud). `data/` è compilata con il Kotlin 2.0.21 di Gradle e provata contro il server finto: ID identici al web, sync e le tre sorgenti OK.

Scelte diverse dalla specifica: un'unica interfaccia adattiva con bordo di focus (niente `androidx.tv.material3`), SharedPreferences al posto di Room, chiave di firma di prova nel repository.

## What Worked
- `npm test` (unit), `npx tsc --noEmit`, `npx next build`.
- Test API e UI (Playwright + Chrome) con Postgres 16 locale e un adattatore che imita PostgREST. Gli script stavano in `/tmp/e2e`, fuori dal progetto: vanno ricreati se spariti.
- Per provare il proxy senza indebolire il blocco degli IP interni: `ip addr add <IP pubblico>/32 dev lo` e server di prova su quell'IP.

## What Didn't Work
- PostgREST non scaricabile in ambiente cloud (GitHub, Docker Hub e Maven bloccati; non presente in apt).
- L'adattatore dava 500 (`syntax error at or near ":"`) su `select('device_key:pin')` finché non ha tradotto gli alias. Era un limite dell'adattatore, non dell'app.

## Open Decisions and Risks
- Il layout compatto è provato solo in locale.
- Sync Android ↔ Web: i dati sono per dispositivo, quindi il Web Player deve accedere con MAC + Key dell'app Android. Proposto, non confermato.
- La home registra il browser come dispositivo e salva MAC + Key in `localStorage`. La Fase 3 deve permettere l'accesso con un altro dispositivo.
- Il MAC non è segreto: chi lo conosce può provocare il blocco temporaneo (10 errori/ora).
- Video via proxy Vercel: consumo di banda e limite di 300 s per richiesta. Provare prima il collegamento diretto; per uso intenso serve un server dedicato. Il piano Hobby risulta solo non commerciale (da verificare).
- Password Xtream in chiaro nel database. Reinstallare dà una nuova prova gratuita.
- **Prima di pubblicare** cambiare nome: "SkyGlass TV" somiglia al marchio Sky Glass di Sky. Si cambia in `ui.tsx` (`BRAND`) e `layout.tsx` (`title`). "GlassTv" non è stato controllato come marchio.
- Le chiavi `skyglass-device` e `skyglass-session` nel browser hanno ancora il vecchio nome: invisibili all'utente; rinominare `skyglass-device` farebbe perdere il codice già salvato.
- `NEXT_PUBLIC_APK_URL` vuota: DOWNLOAD disattivato.

## Next Steps
1. Utente: copiare `android/` e `.github/` nel repository, creare la variabile `API_URL`, push, leggere l'esito in Actions.
2. Correggere gli eventuali errori di compilazione, poi provare l'APK su telefono e TV.
3. PIN parentale e categorie nascoste (web e Android).
4. Pubblicare l'APK e impostare `NEXT_PUBLIC_APK_URL`; chiave di firma privata prima di distribuire.
