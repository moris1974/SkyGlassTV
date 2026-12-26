import { randomBytes, randomInt } from 'node:crypto'
import { ApiError, clientIp, readJson, route, unwrap } from '@/lib/api'
import { db } from '@/lib/supabase'

// device_id resta solo come identificativo interno: non si mostra e non serve per accedere.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // senza 0/O e 1/I, si leggono male in TV
const code = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(32)]).join('').replace(/(.{4})/, '$1-')
const mac = () => ['00', '1A', '79', ...[...randomBytes(3)].map((b) => b.toString(16).padStart(2, '0').toUpperCase())].join(':')

export const POST = route(async (req) => {
  const { platform } = await readJson(req)
  if (!['android_mobile', 'android_tv', 'web'].includes(platform as string)) throw new ApiError(400, 'platform non valida')
  if (!unwrap(await db().rpc('hit_limit', { p_key: `reg:${clientIp(req)}`, p_max: 10 })))
    throw new ApiError(429, 'Troppe registrazioni, riprova più tardi')

  for (let attempt = 0; attempt < 3; attempt++) {
    const row = { device_id: code(), pin: String(randomInt(1_000_000)).padStart(6, '0'), virtual_mac: mac(), platform }
    const { data, error } = await db().from('devices').insert(row)
      .select('virtual_mac, device_key:pin, status, trial_ends_at').single()
    if (!error) return data
    if (error.code !== '23505') throw error // 23505 = collisione, si rigenera
  }
  throw new Error('Impossibile generare un dispositivo univoco')
})
