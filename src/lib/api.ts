import { formatMac, isMac } from './mac.ts'
import { db } from './supabase'

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export type Device = {
  id: string; virtual_mac: string; platform: string
  status: 'trial' | 'active' | 'expired'; trial_ends_at: string; parental_pin: string
}

/** Avvolge una route: risposte JSON non memorizzabili, errori senza dettagli interni. */
export function route(fn: (req: Request) => Promise<unknown>) {
  return async (req: Request) => {
    const headers = { 'Cache-Control': 'no-store' }
    try {
      const out = await fn(req)
      return out instanceof Response ? out : Response.json(out, { headers })
    } catch (e) {
      if (e instanceof ApiError) return Response.json({ error: e.message }, { status: e.status, headers })
      console.error(e)
      return Response.json({ error: 'Errore interno' }, { status: 500, headers })
    }
  }
}

/** Lancia l'errore di Supabase invece di ignorarlo. */
export function unwrap<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error
  return data
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'JSON non valido')
  return body
}

// Su Vercel x-forwarded-for è impostato dalla piattaforma; su altri host va verificato.
export const clientIp = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'

/** Credenziali dagli header X-Device-Mac / X-Device-Key, oppure dai valori passati. */
export async function authDevice(req: Request, fallback: { mac_address?: unknown; device_key?: unknown } = {}): Promise<Device> {
  const rawMac = req.headers.get('x-device-mac') ?? fallback.mac_address
  const key = req.headers.get('x-device-key') ?? fallback.device_key
  const mac = typeof rawMac === 'string' && rawMac.length <= 17 ? formatMac(rawMac) : ''
  if (!isMac(mac) || typeof key !== 'string' || !/^\d{4,6}$/.test(key))
    throw new ApiError(401, 'Mac Address o Device Key non validi')

  const res = unwrap(await db().rpc('auth_device', { p_mac: mac, p_key: key, p_ip: clientIp(req) }))
  if (res.error === 'locked') throw new ApiError(429, 'Troppi tentativi, riprova più tardi')
  if (res.error) throw new ApiError(401, 'Mac Address o Device Key errati')

  const device = res.device as Device
  if (device.status === 'trial' && new Date(device.trial_ends_at) < new Date()) device.status = 'expired'
  return device
}

export function requireLicense(device: Device) {
  if (device.status === 'expired') throw new ApiError(403, 'Licenza scaduta')
}
