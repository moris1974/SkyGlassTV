import { ApiError, authDevice, readJson, requireLicense, route, unwrap } from '@/lib/api'
import { db } from '@/lib/supabase'

const COLUMNS = 'source_id, sync_type, item_id, item_title, item_logo, category_type, progress_seconds, duration_seconds, updated_at'

export const GET = route(async (req) => {
  const device = await authDevice(req)
  requireLicense(device)
  const type = new URL(req.url).searchParams.get('type')
  let query = db().from('user_sync').select(COLUMNS).eq('device_uuid', device.id)
    .order('updated_at', { ascending: false }).limit(1000) // shortcut: ultimi 1000 elementi, paginare se non bastano
  if (type) query = query.eq('sync_type', type)
  return { items: unwrap(await query) }
})

const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : null)
const seconds = (v: unknown) => (typeof v === 'number' && v >= 0 && v < 1e7 ? Math.floor(v) : 0)

// Body: { items: [{ source_id, sync_type, item_id, ..., deleted? }] }. Vince l'ultima scrittura.
export const POST = route(async (req) => {
  const body = await readJson(req)
  const device = await authDevice(req, body)
  requireLicense(device)
  const { items } = body
  if (!Array.isArray(items) || !items.length || items.length > 100) throw new ApiError(400, 'items: da 1 a 100 elementi')

  const owned = new Set(unwrap(await db().from('sources').select('id').eq('device_uuid', device.id))!.map((s) => s.id))
  const upserts = new Map<string, Record<string, unknown>>()
  const deletes = new Map<string, { source_id: string; sync_type: string; item_id: string }>()
  const now = new Date().toISOString()

  for (const it of items) {
    const item_id = str(it?.item_id, 500)
    if (!item_id || !owned.has(it.source_id) || !['favorite', 'progress'].includes(it.sync_type))
      throw new ApiError(400, 'Elemento non valido')
    const key = { source_id: it.source_id as string, sync_type: it.sync_type as string, item_id }
    const k = JSON.stringify(key)
    upserts.delete(k); deletes.delete(k) // duplicati nello stesso batch: vale l'ultimo
    if (it.deleted === true) deletes.set(k, key)
    else upserts.set(k, {
      ...key, device_uuid: device.id, updated_at: now,
      item_title: str(it.item_title, 500), item_logo: str(it.item_logo, 2048),
      category_type: ['live', 'vod', 'series'].includes(it.category_type) ? it.category_type : null,
      progress_seconds: seconds(it.progress_seconds), duration_seconds: seconds(it.duration_seconds),
    })
  }

  if (upserts.size) unwrap(await db().from('user_sync')
    .upsert([...upserts.values()], { onConflict: 'device_uuid,source_id,sync_type,item_id' }))
  for (const key of deletes.values()) unwrap(await db().from('user_sync').delete().match({ ...key, device_uuid: device.id }))
  return { ok: true }
})
