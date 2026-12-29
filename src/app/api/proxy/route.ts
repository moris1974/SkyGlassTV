import { Readable } from 'node:stream'
import { ApiError, route, unwrap } from '@/lib/api'
import { BlockedUrl, rewriteHls, safeGet, verifyToken } from '@/lib/proxy-core'
import { db } from '@/lib/supabase'

export const runtime = 'nodejs'
// shortcut: i flussi continui (.ts, film interi) si interrompono allo scadere; per quelli serve un server dedicato.
export const maxDuration = 300

const UA_STALKER = 'Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) MAG200 stbapp ver: 2 rev: 250 Safari/533.3'
const UA_PLAYER = 'IPTVSmartersPlayer'
const UUID = /^[0-9a-f-]{36}$/i
const CHUNK = 8 * 1024 * 1024

// GET /api/proxy?url=...&t=<proxy_token>[&source_id=<sorgente stalker>]
export const GET = route(async (req) => {
  const q = new URL(req.url).searchParams
  const token = q.get('t') ?? ''
  const secret = process.env.PROXY_SECRET
  if (!secret) throw new Error('PROXY_SECRET mancante')
  const deviceUuid = verifyToken(token, secret)
  if (!deviceUuid) throw new ApiError(401, 'Token mancante o scaduto')
  const target = q.get('url')
  if (!target) throw new ApiError(400, 'url mancante')

  // Cookie MAC e token Stalker vanno solo all'host del portale salvato per questo dispositivo.
  const sourceId = q.get('source_id')
  let portal: { host: string; mac: string } | undefined
  if (sourceId) {
    if (!UUID.test(sourceId)) throw new ApiError(400, 'source_id non valido')
    const src = unwrap(await db().from('sources').select('server_url, devices(virtual_mac)')
      .eq('id', sourceId).eq('device_uuid', deviceUuid).eq('source_type', 'stalker').maybeSingle())
    if (!src) throw new ApiError(404, 'Sorgente non trovata')
    const { virtual_mac } = src.devices as unknown as { virtual_mac: string }
    portal = { host: new URL(src.server_url!).host, mac: virtual_mac }
  }

  const headersFor = (url: URL) => {
        const h: Record<string, string> = {
      'User-Agent': portal ? UA_STALKER : UA_PLAYER,
      'Accept': '*/*',
      'Accept-Encoding': 'identity',
    }
    const range = req.headers.get('range')
    // "bytes=N-" vorrebbe tutto il film e supererebbe la durata massima: si serve a pezzi, il browser richiede il resto.
    const open = range?.match(/^bytes=(\d+)-$/)
    if (range) h.Range = open ? `bytes=${open[1]}-${Number(open[1]) + CHUNK - 1}` : range
    if (portal && url.host === portal.host) {
      h.Cookie = `mac=${encodeURIComponent(portal.mac)}; stb_lang=en; timezone=Europe%2FRome`
      h['X-User-Agent'] = 'Model: MAG250; Link: WiFi'
      h.Referer = `${url.origin}/c/`
      const auth = req.headers.get('authorization')
      if (auth) h.Authorization = auth
    }
    return h
  }

  const { res, url } = await safeGet(target, headersFor, req.signal).catch((e) => {
    if (e instanceof BlockedUrl) throw new ApiError(400, 'URL non consentito')
    throw new ApiError(502, 'Sorgente non raggiungibile')
  })

  const headers = new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    // Il contenuto remoto è sul nostro dominio: non deve poter eseguire script.
    'Content-Security-Policy': "sandbox; default-src 'none'",
  })
  for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges'] as const) {
    const v = res.headers[name]
    if (v) headers.set(name, v)
  }
  const status = res.statusCode!

  const type = res.headers['content-type'] ?? ''
  if (status === 200 && (/mpegurl/i.test(type) || /\.m3u8?$/i.test(url.pathname))) {
    const length = Number(res.headers['content-length'] ?? 0)
    // Le liste canali sono grandi e vanno lasciate intatte per il parser: si riscrive solo l'HLS.
    if (length < 4_000_000) {
      const chunks: Buffer[] = []
      for await (const c of res) chunks.push(c)
      let body = Buffer.concat(chunks).toString('utf8')
      if (/#EXT-X-(TARGETDURATION|STREAM-INF)/.test(body)) {
        const extra = `&t=${token}${sourceId ? `&source_id=${sourceId}` : ''}`
        body = rewriteHls(body, url, (u) => `/api/proxy?url=${encodeURIComponent(u)}${extra}`)
      }
      headers.delete('content-length')
      return new Response(new Blob([body]).stream(), { status, headers }) // in streaming: le liste superano il limite di Vercel
    }
  }

  if (status === 204 || status === 304) return new Response(null, { status, headers })
  return new Response(Readable.toWeb(res) as ReadableStream, { status, headers })
})
