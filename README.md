# IPTV Web + API (Fasi 1-3)

## Avvio
1. Supabase, nel SQL Editor: database nuovo → `supabase/schema.sql`; database creato con la versione precedente → solo `supabase/migrazione-mac-key.sql`.
2. `cp .env.example .env.local` e compila le tre variabili. Quando l'APK sarà pronto, `NEXT_PUBLIC_APK_URL` attiva il pulsante DOWNLOAD (serve un nuovo deploy).
3. `npm install && npm run dev` (test: `npm test`).
4. Vercel: Root Directory = `web`, stesse variabili d'ambiente.

## API
Autenticazione: header `X-Device-Mac` e `X-Device-Key` (status accetta anche la query, POST anche il body).

| Metodo | Route | Note |
|---|---|---|
| POST | `/api/device/register` | `{platform}`; 10 all'ora per IP |
| GET | `/api/device/status` | licenza, sorgenti, `proxy_token` (12 h) |
| POST | `/api/device/source` | `{mac_address, device_key, id?, name, source_type, m3u_url?, epg_url?, server_url?, username?, password?, is_default?}` |
| DELETE | `/api/device/source?id=` | |
| GET | `/api/sync?type=favorite\|progress` | |
| POST | `/api/sync` | `{items:[{source_id, sync_type, item_id, item_title?, item_logo?, category_type?, progress_seconds?, duration_seconds?, deleted?}]}` |
| GET | `/api/proxy?url=&t=&source_id=` | `source_id` solo per Stalker (aggiunge cookie MAC e inoltra `Authorization`) |

## Sincronizzazione Android <-> Web
I dati sono legati al dispositivo: il Web Player deve accedere con Mac Address + Device Key dell'app Android, non registrarne uno nuovo.

## Web Player (`/player`)
Accesso con Mac Address + Device Key. Prova prima il collegamento diretto, poi il proxy. MKV, AVI e TS grezzo in genere non sono riproducibili nel browser.
