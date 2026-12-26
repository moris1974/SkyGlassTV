'use client'

import Link from 'next/link'
import { formatMac } from '@/lib/mac'
import { Logo, Shell, TvIcon } from '../ui'
import { useCallback, useEffect, useState, type FormEvent } from 'react'

type Creds = { mac_address: string; device_key: string }
type SourceType = 'm3u' | 'xtream' | 'stalker'
type Source = {
  id: string; name: string; source_type: SourceType; is_default: boolean
  m3u_url: string | null; epg_url: string | null; server_url: string | null; username: string | null
}
type Status = {
  virtual_mac: string; platform: string
  status: 'trial' | 'active' | 'expired'; trial_ends_at: string; sources: Source[]
}

const KEY = 'skyglass-session' // sessionStorage: la Device Key sparisce chiudendo la scheda

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function api(path: string, creds: Creds, init: RequestInit = {}) {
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

export default function Manage() {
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

  useEffect(() => { const saved = store.get(); if (saved) run(saved) }, [run])

  function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    run({ mac_address: String(f.get('mac_address')), device_key: String(f.get('device_key')) })
  }

  const alert = error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>

  if (!creds || !data) return (
    <Shell>
      <form onSubmit={login} className="card space-y-3">
        <Logo />
        <h1 className="text-center text-xl font-bold">Manage Playlists</h1>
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
        {alert}
        <button className="btn w-full" disabled={busy}>{busy ? 'Accesso…' : 'Login'}</button>
        <Link href="/" className="block text-center text-sm text-slate-500 hover:underline">Non hai un codice? Vai alla home</Link>
      </form>
    </Shell>
  )

  const expired = data.status === 'expired'
  const badge = {
    trial: ['Periodo di prova', 'bg-blue-100 text-blue-800'],
    active: ['Licenza attiva', 'bg-emerald-100 text-emerald-800'],
    expired: ['Licenza scaduta', 'bg-red-100 text-red-800'],
  }[data.status]

  return (
    <Shell wide>
    <div className="card space-y-3">
      <header className="flex items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-xl font-bold"><TvIcon className="h-7 w-8" />Manage Playlists</h1>
        <button onClick={logout} className="btn-ghost">Esci</button>
      </header>

      <section className="flex flex-wrap items-center justify-between gap-2">
        <div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${badge[1]}`}>{badge[0]}</span>
        {data.status === 'trial' && (
          <p className="mt-1 text-xs text-slate-500">La prova termina il {new Date(data.trial_ends_at).toLocaleDateString('it-IT', { dateStyle: 'long' })}.</p>
        )}
        </div>
        <dl>
          <div><dt className="text-xs text-slate-500">Mac Address</dt><dd className="select-all font-mono">{data.virtual_mac}</dd></div>
        </dl>
      </section>

      {alert}

      {expired ? (
        <p className="border-t border-slate-200 pt-3 text-slate-700">La licenza è scaduta: le sorgenti restano salvate, ma non si possono vedere né modificare finché non viene riattivata.</p>
      ) : (
        <>
          <section className="border-t border-slate-200 pt-3">
            <h2 className="font-semibold">Sorgenti ({data.sources.length})</h2>
            {data.sources.length === 0 && <p className="mt-1 text-sm text-slate-500">Nessuna sorgente. Aggiungi la prima qui sotto.</p>}
            <ul className="mt-1 max-h-28 divide-y divide-slate-200 overflow-y-auto">
              {data.sources.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-1">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium break-words">{s.name}
                      {s.is_default && <span className="ml-2 rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-800">Predefinita</span>}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {LABELS[s.source_type]} · {hostOf(s.m3u_url ?? s.server_url)}{s.username && ` · ${s.username}`}{s.epg_url && ' · con EPG'}
                    </p>
                  </div>
                  <button className="btn-ghost text-red-700" disabled={busy} aria-label={`Elimina ${s.name}`}
                    onClick={() => confirm(`Eliminare "${s.name}"? Si perdono anche i suoi preferiti e i progressi.`)
                      && run(creds, () => api(`/api/device/source?id=${s.id}`, creds, { method: 'DELETE' }))}>
                    Elimina
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <AddSource mac={data.virtual_mac} busy={busy}
            onAdd={(values) => run(creds, () => api('/api/device/source', creds, { method: 'POST', body: JSON.stringify({ ...creds, ...values }) }))} />
        </>
      )}
    </div>
    </Shell>
  )
}

const LABELS: Record<SourceType, string> = { m3u: 'Playlist M3U', xtream: 'Xtream Codes', stalker: 'Stalker / MAC' }

// Solo l'host: gli URL delle liste contengono spesso username e password.
function hostOf(url: string | null) {
  try { return new URL(url!).host } catch { return '' }
}

function Field({ label, name, type = 'text', placeholder, required = true, maxLength = 2048 }: {
  label: string; name: string; type?: string; placeholder?: string; required?: boolean; maxLength?: number
}) {
  return (
    <label className="block text-sm font-medium">{label}
      <input name={name} type={type} placeholder={placeholder} required={required} maxLength={maxLength}
        autoComplete={type === 'password' ? 'new-password' : 'off'} autoCapitalize="none" spellCheck={false} className="field" />
    </label>
  )
}

function AddSource({ mac, busy, onAdd }: { mac: string; busy: boolean; onAdd: (v: Record<string, unknown>) => Promise<boolean> }) {
  const [type, setType] = useState<SourceType>('m3u')

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const values = Object.fromEntries(new FormData(form))
    if (await onAdd({ ...values, source_type: type, is_default: values.is_default === 'on' })) form.reset()
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-t border-slate-200 pt-3">
      <h2 className="font-semibold">Aggiungi sorgente</h2>
      <fieldset className="grid grid-cols-3 gap-2">
        <legend className="sr-only">Tipo di sorgente</legend>
        {(Object.keys(LABELS) as SourceType[]).map((t) => (
          <label key={t} className="btn-ghost text-center leading-tight has-checked:border-[#2538F5] has-checked:bg-[#2538F5] has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#2538F5]">
            <input type="radio" name="kind" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />
            {LABELS[t]}
          </label>
        ))}
      </fieldset>

      {/* key: cambiando tipo i campi ripartono vuoti */}
      <div key={type} className="grid gap-2 sm:grid-cols-2">
        <Field label="Nome" name="name" placeholder="Lista Casa" maxLength={100} />
        {type === 'm3u' && <>
          <Field label="URL playlist M3U / M3U8" name="m3u_url" type="url" placeholder="http://esempio.com/lista.m3u" />
          <Field label="Guida TV XMLTV (facoltativa)" name="epg_url" type="url" placeholder="http://esempio.com/epg.xml" required={false} />
        </>}
        {type === 'xtream' && <>
          <Field label="Server URL" name="server_url" type="url" placeholder="http://esempio.com:8080" />
          <Field label="Username" name="username" maxLength={200} />
          <Field label="Password" name="password" type="password" maxLength={200} />
        </>}
        {type === 'stalker' && <>
          <Field label="URL del portale" name="server_url" type="url" placeholder="http://esempio.com/stalker_portal/c/" />
          <p className="rounded-lg bg-slate-100 px-3 py-2 sm:col-span-2 text-sm text-slate-700">
            Comunica al tuo fornitore questo MAC: <strong className="select-all font-mono">{mac}</strong>
          </p>
        </>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_default" className="size-4 accent-[#2538F5]" /> Predefinita
        </label>
        <button className="btn" disabled={busy}>{busy ? 'Salvataggio…' : 'Aggiungi sorgente'}</button>
      </div>
    </form>
  )
}
