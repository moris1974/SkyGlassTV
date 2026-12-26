'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState, type FormEvent } from 'react'

type Creds = { device_id: string; pin: string }
type SourceType = 'm3u' | 'xtream' | 'stalker'
type Source = {
  id: string; name: string; source_type: SourceType; is_default: boolean
  m3u_url: string | null; epg_url: string | null; server_url: string | null; username: string | null
}
type Status = {
  device_id: string; virtual_mac: string; platform: string
  status: 'trial' | 'active' | 'expired'; trial_ends_at: string; sources: Source[]
}

const KEY = 'iptv-creds' // sessionStorage: il PIN sparisce chiudendo la scheda

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function api(path: string, creds: Creds, init: RequestInit = {}) {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'X-Device-Id': creds.device_id, 'X-Device-Pin': creds.pin },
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
    const raw = String(f.get('device_id')).toUpperCase().replace(/[^A-Z0-9]/g, '')
    run({ device_id: `${raw.slice(0, 4)}-${raw.slice(4, 8)}`, pin: String(f.get('pin')) })
  }

  const alert = error && <p role="alert" className="rounded-xl border border-red-800 bg-red-950 px-4 py-3 text-red-200">{error}</p>

  if (!creds || !data) return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4 py-10">
      <Link href="/" className="text-sm text-slate-400 hover:text-slate-200">← Home</Link>
      <form onSubmit={login} className="card space-y-4">
        <h1 className="text-2xl font-bold">Gestione dispositivo</h1>
        <p className="text-sm text-slate-400">Inserisci il codice e il PIN mostrati sullo schermo del tuo dispositivo.</p>
        <label className="block text-sm font-medium">Device ID
          <input name="device_id" required maxLength={9} pattern="[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}" placeholder="XXXX-XXXX"
            autoCapitalize="characters" autoComplete="off" spellCheck={false} className="field font-mono uppercase tracking-widest" />
        </label>
        <label className="block text-sm font-medium">PIN
          <input name="pin" type="password" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4}
            autoComplete="off" placeholder="••••" className="field font-mono tracking-widest" />
        </label>
        {alert}
        <button className="btn w-full" disabled={busy}>{busy ? 'Accesso…' : 'Accedi'}</button>
      </form>
    </main>
  )

  const expired = data.status === 'expired'
  const badge = {
    trial: ['Periodo di prova', 'bg-sky-950 text-sky-300'],
    active: ['Licenza attiva', 'bg-emerald-950 text-emerald-300'],
    expired: ['Licenza scaduta', 'bg-red-950 text-red-300'],
  }[data.status]

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Il tuo dispositivo</h1>
        <button onClick={logout} className="btn-ghost">Esci</button>
      </header>

      <section className="card">
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${badge[1]}`}>{badge[0]}</span>
        {data.status === 'trial' && (
          <p className="mt-3 text-sm text-slate-400">La prova termina il {new Date(data.trial_ends_at).toLocaleDateString('it-IT', { dateStyle: 'long' })}.</p>
        )}
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div><dt className="text-sm text-slate-400">Device ID</dt><dd className="font-mono text-lg">{data.device_id}</dd></div>
          <div><dt className="text-sm text-slate-400">MAC virtuale</dt><dd className="select-all font-mono text-lg">{data.virtual_mac}</dd></div>
        </dl>
      </section>

      {alert}

      {expired ? (
        <p className="card text-slate-300">La licenza è scaduta: le sorgenti restano salvate, ma non si possono vedere né modificare finché non viene riattivata.</p>
      ) : (
        <>
          <section className="card">
            <h2 className="text-lg font-semibold">Sorgenti ({data.sources.length})</h2>
            {data.sources.length === 0 && <p className="mt-2 text-slate-400">Nessuna sorgente. Aggiungi la prima qui sotto.</p>}
            <ul className="mt-2 divide-y divide-slate-800">
              {data.sources.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words">{s.name}
                      {s.is_default && <span className="ml-2 rounded bg-amber-400/15 px-2 py-0.5 text-xs text-amber-300">Predefinita</span>}
                    </p>
                    <p className="truncate text-sm text-slate-400">
                      {LABELS[s.source_type]} · {hostOf(s.m3u_url ?? s.server_url)}{s.username && ` · ${s.username}`}{s.epg_url && ' · con EPG'}
                    </p>
                  </div>
                  <button className="btn-ghost text-red-300" disabled={busy} aria-label={`Elimina ${s.name}`}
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
    </main>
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
    <form onSubmit={submit} className="card space-y-4">
      <h2 className="text-lg font-semibold">Aggiungi sorgente</h2>
      <fieldset className="grid gap-2 sm:grid-cols-3">
        <legend className="sr-only">Tipo di sorgente</legend>
        {(Object.keys(LABELS) as SourceType[]).map((t) => (
          <label key={t} className="btn-ghost has-checked:border-amber-400 has-checked:text-amber-300 has-focus-visible:outline-2 has-focus-visible:outline-amber-300">
            <input type="radio" name="kind" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />
            {LABELS[t]}
          </label>
        ))}
      </fieldset>

      {/* key: cambiando tipo i campi ripartono vuoti */}
      <div key={type} className="space-y-4">
        <Field label="Nome" name="name" placeholder="Lista Casa" maxLength={100} />
        {type === 'm3u' && <>
          <Field label="URL playlist M3U / M3U8" name="m3u_url" type="url" placeholder="http://esempio.com/lista.m3u" />
          <Field label="URL guida TV XMLTV (facoltativo)" name="epg_url" type="url" placeholder="http://esempio.com/epg.xml" required={false} />
        </>}
        {type === 'xtream' && <>
          <Field label="Server URL" name="server_url" type="url" placeholder="http://esempio.com:8080" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Username" name="username" maxLength={200} />
            <Field label="Password" name="password" type="password" maxLength={200} />
          </div>
        </>}
        {type === 'stalker' && <>
          <Field label="URL del portale" name="server_url" type="url" placeholder="http://esempio.com/stalker_portal/c/" />
          <p className="rounded-xl bg-slate-950 px-4 py-3 text-sm text-slate-300">
            Comunica al tuo fornitore questo MAC: <strong className="select-all font-mono">{mac}</strong>
          </p>
        </>}
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" name="is_default" className="size-5 accent-amber-400" /> Usa come sorgente predefinita
        </label>
      </div>

      <button className="btn w-full sm:w-auto" disabled={busy}>{busy ? 'Salvataggio…' : 'Aggiungi sorgente'}</button>
    </form>
  )
}
