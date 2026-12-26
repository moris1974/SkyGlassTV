import { ApiError, authDevice, readJson, requireLicense, route, unwrap } from '@/lib/api'
import { db } from '@/lib/supabase'

const MAX_SOURCES = 20
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function text(v: unknown, field: string, max = 2048) {
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw new ApiError(400, `${field} mancante o non valido`)
  return v.trim()
}
function httpUrl(v: unknown, field: string) {
  const s = text(v, field)
  if (!URL.canParse(s) || !/^https?:$/.test(new URL(s).protocol)) throw new ApiError(400, `${field} deve essere un URL http(s)`)
  return s
}

// Restituisce tutte le colonne: cambiando tipo, i campi vecchi vengono azzerati.
function parseSource(b: Record<string, unknown>) {
  const row = {
    name: text(b.name, 'name', 100), source_type: b.source_type as string,
    m3u_url: null as string | null, epg_url: null as string | null, server_url: null as string | null,
    username: null as string | null, password: null as string | null,
  }
  if (b.source_type === 'm3u') {
    row.m3u_url = httpUrl(b.m3u_url, 'm3u_url')
    if (b.epg_url) row.epg_url = httpUrl(b.epg_url, 'epg_url')
  } else if (b.source_type === 'xtream') {
    row.server_url = httpUrl(b.server_url, 'server_url')
    row.username = text(b.username, 'username', 200)
    row.password = text(b.password, 'password', 200)
  } else if (b.source_type === 'stalker') {
    row.server_url = httpUrl(b.server_url, 'server_url')
  } else throw new ApiError(400, 'source_type non valido')
  return row
}

export const POST = route(async (req) => {
  const body = await readJson(req)
  const device = await authDevice(req, body)
  requireLicense(device)

  const row = parseSource(body)
  const id = body.id
  if (id !== undefined && (typeof id !== 'string' || !UUID.test(id))) throw new ApiError(400, 'id non valido')

  const existing = unwrap(await db().from('sources').select('id, is_default').eq('device_uuid', device.id))!
  const current = existing.find((s) => s.id === id)
  if (id && !current) throw new ApiError(404, 'Sorgente non trovata')
  if (!id && existing.length >= MAX_SOURCES) throw new ApiError(400, `Massimo ${MAX_SOURCES} sorgenti`)

  const isDefault = body.is_default === true || existing.length === 0 || current?.is_default === true
  const values = { ...row, device_uuid: device.id, is_default: isDefault }
  const query = id
    ? db().from('sources').update(values).eq('id', id).eq('device_uuid', device.id)
    : db().from('sources').insert(values)
  const saved = unwrap(await query.select('id, name, source_type, is_default').single())!
  if (isDefault) unwrap(await db().from('sources').update({ is_default: false }).eq('device_uuid', device.id).neq('id', saved.id))
  return saved
})

export const DELETE = route(async (req) => {
  const device = await authDevice(req)
  const id = new URL(req.url).searchParams.get('id') ?? ''
  if (!UUID.test(id)) throw new ApiError(400, 'id non valido')
  const gone = unwrap(await db().from('sources').delete().eq('id', id).eq('device_uuid', device.id).select('is_default'))!
  if (!gone.length) throw new ApiError(404, 'Sorgente non trovata')
  if (gone[0].is_default) {
    const next = unwrap(await db().from('sources').select('id').eq('device_uuid', device.id).order('created_at').limit(1))!
    if (next[0]) unwrap(await db().from('sources').update({ is_default: true }).eq('id', next[0].id))
  }
  return { ok: true }
})
