import { authDevice, route, unwrap } from '@/lib/api'
import { createToken } from '@/lib/proxy-core'
import { db } from '@/lib/supabase'

export const GET = route(async (req) => {
  const q = new URL(req.url).searchParams
  const device = await authDevice(req, { mac_address: q.get('mac_address'), device_key: q.get('device_key') })
  const { id, ...info } = device
  if (device.status === 'expired') return { ...info, sources: [], proxy_token: null }

  const sources = unwrap(await db().from('sources')
    .select('id, name, source_type, m3u_url, epg_url, server_url, username, password, is_default')
    .eq('device_uuid', id).order('created_at'))
  const secret = process.env.PROXY_SECRET
  if (!secret) throw new Error('PROXY_SECRET mancante')
  return { ...info, sources, proxy_token: createToken(id, secret) }
})
