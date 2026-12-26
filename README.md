# IPTV Web + API (Fasi 1-2)

## Avvio
1. Supabase: esegui `supabase/schema.sql` nel SQL Editor.
2. `cp .env.example .env.local` e compila le tre variabili.
3. `npm install && npm run dev` (test: `npm test`).
4. Vercel: Root Directory = `web`, stesse variabili d'ambiente.

## API
Autenticazione: header `X-Device-Id` e `X-Device-Pin` (status accetta anche la query, POST anche il body).

| Metodo | Route | Note |
|---|---|---|
| POST | `/api/device/register` | `{platform}`; 10 all'ora per IP |
| GET | `/api/device/status` | licenza, sorgenti, `proxy_token` (12 h) |
| POST | `/api/device/source` | `{device_id, pin, id?, name, source_type, m3u_url?, epg_url?, server_url?, username?, password?, is_default?}` |
| DELETE | `/api/device/source?id=` | |
| GET | `/api/sync?type=favorite\|progress` | |
| POST | `/api/sync` | `{items:[{source_id, sync_type, item_id, item_title?, item_logo?, category_type?, progress_seconds?, duration_seconds?, deleted?}]}` |
| GET | `/api/proxy?url=&t=&source_id=` | `source_id` solo per Stalker (aggiunge cookie MAC e inoltra `Authorization`) |

## Sincronizzazione Android <-> Web
I dati sono legati al dispositivo: il Web Player deve accedere con `device_id` + PIN dell'app Android, non registrarne uno nuovo.
