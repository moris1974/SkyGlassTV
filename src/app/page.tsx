'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Logo, Shell } from './ui'

type Device = { virtual_mac: string; device_key: string }
const KEY = 'skyglass-device' // il "dispositivo" di questo browser

let pending: Promise<Device> | undefined // evita due registrazioni se l'effetto parte due volte

async function loadDevice(): Promise<Device> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (saved?.virtual_mac && saved.device_key) return saved
  } catch {}
  const res = await fetch('/api/device/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ platform: 'web' }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? 'Registrazione non riuscita')
  const device = { virtual_mac: body.virtual_mac, device_key: body.device_key }
  try { localStorage.setItem(KEY, JSON.stringify(device)) } catch {}
  return device
}

export default function Home() {
  const [device, setDevice] = useState<Device | null>(null)
  const [error, setError] = useState('')

  function load() {
    setError('')
    pending ??= loadDevice()
    pending.then(setDevice, (e) => { pending = undefined; setError(e.message) })
  }
  useEffect(load, [])

  return (
    <Shell>
      <section className="card space-y-5 text-center">
        <Logo />
        <h1 className="text-2xl font-bold">Il tuo dispositivo</h1>
        {error ? (
          <div role="alert" className="space-y-3">
            <p className="text-red-700">{error}</p>
            <button onClick={load} className="btn-ghost">Riprova</button>
          </div>
        ) : (
          <dl className="space-y-4" aria-live="polite">
            <div>
              <dt className="text-sm text-slate-500">Mac Address</dt>
              <dd className="select-all font-mono text-2xl font-bold sm:text-3xl">{device?.virtual_mac ?? '…'}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-500">Device Key</dt>
              <dd className="select-all font-mono text-4xl font-bold tracking-[0.2em] text-[#2538F5]">{device?.device_key ?? '…'}</dd>
            </div>
          </dl>
        )}
        <Link href="/manage" className="btn w-full">Manage Playlists</Link>
        <Link href="/player" className="block py-2 text-sm font-semibold text-[#2538F5] hover:underline">Apri il Web Player</Link>
      </section>
    </Shell>
  )
}
