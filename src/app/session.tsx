'use client'

// Login e chiamate API condivisi da /manage e /player.
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { formatMac } from '@/lib/mac'
import { Logo, Shell } from './ui'

export type Creds = { mac_address: string; device_key: string }
export type SourceType = 'm3u' | 'xtream' | 'stalker'
export type Source = {
  id: string; name: string; source_type: SourceType; is_default: boolean
  m3u_url: string | null; epg_url: string | null; server_url: string | null; username: string | null; password: string | null
}
export type Status = {
  virtual_mac: string; platform: string; proxy_token: string | null
  status: 'trial' | 'active' | 'expired'; trial_ends_at: string; sources: Source[]
}

const KEY = 'skyglass-session' // sessionStorage: la Device Key sparisce chiudendo la scheda

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export async function api(path: string, creds: Creds, init: RequestInit = {}) {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'X-Device-Mac': creds.mac_address, 'X-Device-Key': creds.device_key },
  }).catch(() => { throw new HttpError(0, 'Connessione non riuscita. Controlla la rete e riprova.') })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new HttpError(res.status, body.error ?? `Errore ${res.status}`)
  return body
}

const store = {
  get(): Creds | null { try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') } catch { return null } },
  set(c: Creds) { try { sessionStorage.setItem(KEY, JSON.stringify(c)) } catch {} },
  clear() { try { sessionStorage.removeItem(KEY) } catch {} },
}

export function useSession() {
  const [creds, setCreds] = useState<Creds | null>(null)
  const [data, setData] = useState<Status | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const logout = useCallback(() => { store.clear(); setCreds(null); setData(null); setError('') }, [])

  /** Esegue l'azione (se c'è), poi ricarica lo stato. Restituisce true se è andata a buon fine. */
  const run = useCallback(async (c: Creds, action?: () => Promise<unknown>) => {
    setBusy(true); setError('')
    try {
      await action?.()
      setData(await api('/api/device/status', c))
      setCreds(c); store.set(c)
      return true
    } catch (e) {
      if (e instanceof HttpError && e.status === 401) { store.clear(); setCreds(null); setData(null) }
      setError((e as Error).message)
      return false
    } finally { setBusy(false) }
  }, [])

  // Arrivando dal QR dell'app vale il codice nell'indirizzo, non la sessione già aperta.
  useEffect(() => { const saved = location.hash.startsWith('#mac=') ? null : store.get(); if (saved) run(saved) }, [run])

  return { creds, data, error, busy, run, logout }
}

export const Alert = ({ error }: { error: string }) =>
  error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p> : null

export function Login({ title, error, busy, onLogin }: { title: string; error: string; busy: boolean; onLogin: (c: Creds) => void }) {
  const form = useRef<HTMLFormElement>(null)

  // Solo precompilazione: l'accesso lo conferma l'utente, così un link altrui non lo fa entrare di nascosto.
  useEffect(() => {
    const hash = new URLSearchParams(location.hash.slice(1))
    const fields = form.current?.elements
    if (!fields || !hash.get('mac')) return
    ;(fields.namedItem('mac_address') as HTMLInputElement).value = formatMac(hash.get('mac')!)
    ;(fields.namedItem('device_key') as HTMLInputElement).value = (hash.get('key') ?? '').replace(/\D/g, '').slice(0, 6)
  }, [])

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    history.replaceState(null, '', location.pathname) // la chiave non resta nella barra degli indirizzi
    const f = new FormData(e.currentTarget)
    onLogin({ mac_address: String(f.get('mac_address')), device_key: String(f.get('device_key')) })
  }
  return (
    <Shell>
      <form ref={form} onSubmit={submit} className="card space-y-3">
        <Logo />
        <h1 className="text-center text-xl font-bold">{title}</h1>
        <label className="block text-sm font-medium text-slate-600">Mac Address
          {/* shortcut: correggendo a metà campo il cursore salta in fondo */}
          <input name="mac_address" required pattern="([0-9A-F]{2}:){5}[0-9A-F]{2}" title="12 cifre esadecimali"
            onChange={(e) => { e.target.value = formatMac(e.target.value) }} placeholder="AA:BB:CC:DD:EE:FF"
            autoCapitalize="characters" autoComplete="off" spellCheck={false} className="field font-mono" />
        </label>
        <label className="block text-sm font-medium text-slate-600">Device Key
          <input name="device_key" type="password" required inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6}
            title="Da 4 a 6 cifre" autoComplete="off" placeholder="Numeric key" className="field font-mono" />
        </label>
        <Alert error={error} />
        <button className="btn w-full" disabled={busy}>{busy ? 'Accesso…' : 'Login'}</button>
        <Link href="/" className="block text-center text-sm text-slate-500 hover:underline">Non hai un codice? Vai alla home</Link>
      </form>
    </Shell>
  )
}
