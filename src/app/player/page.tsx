'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { candidates, type Candidate } from '@/lib/candidates'
import { m3uProvider } from '@/lib/parsers/m3u'
import { stalkerProvider } from '@/lib/parsers/stalker'
import type { Category, Item, Kind, Programme, Provider } from '@/lib/parsers/types'
import { xtreamProvider } from '@/lib/parsers/xtream'
import { api, Login, useSession, type Creds, type Source, type Status } from '../session'
import { Shell, TvIcon } from '../ui'
import { Video } from './video'

type Row = {
  source_id: string; sync_type: 'favorite' | 'progress'; item_id: string; item_title: string | null; item_logo: string | null
  category_type: Kind | null; progress_seconds: number; duration_seconds: number
}
type Entry = Item & { sourceId: string; note?: string }
type Tab = Kind | 'favorite' | 'progress'
const TABS: [Tab, string][] = [['live', 'Live TV'], ['vod', 'Film'], ['series', 'Serie TV'], ['favorite', 'Preferiti'], ['progress', 'Continua a guardare']]
const KINDS: Kind[] = ['live', 'vod', 'series']
const dark = 'rounded-lg border border-white/20 bg-slate-900 px-3 py-2 text-white'
const time = (ms: number) => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })

export default function PlayerPage() {
  const { creds, data, error, busy, run, logout } = useSession()
  if (!creds || !data) return <Login title="Web Player" error={error} busy={busy} onLogin={(c) => run(c)} />
  if (!data.sources.length) return (
    <Shell>
      <div className="card space-y-3 text-center">
        <h1 className="text-xl font-bold">{data.status === 'expired' ? 'Licenza scaduta' : 'Nessuna sorgente'}</h1>
        {data.status !== 'expired' && <><p className="text-slate-600">Aggiungi una playlist, poi torna qui.</p><Link href="/manage" className="btn w-full">Manage Playlists</Link></>}
        <button onClick={logout} className="btn-ghost w-full">Esci</button>
      </div>
    </Shell>
  )
  return <Catalog creds={creds} status={data} logout={logout} />
}

function makeProvider(s: Source, proxy: (u: string, sourceId?: string) => string): Provider {
  const get = async (url: string, headers: Record<string, string> = {}) => {
    const res = await fetch(proxy(url, s.source_type === 'stalker' ? s.id : undefined), { headers })
    if (res.status === 401) throw new Error('Sessione scaduta: ricarica la pagina')
    if (!res.ok) throw new Error('La sorgente non risponde')
    return res
  }
  if (s.source_type === 'm3u') return m3uProvider(get, s.m3u_url!, s.epg_url)
  if (s.source_type === 'xtream') return xtreamProvider(get, s.server_url!, s.username!, s.password!)
  return stalkerProvider(get, s.server_url!)
}

function Catalog({ creds, status, logout }: { creds: Creds; status: Status; logout: () => void }) {
  const proxy = useCallback((u: string, sourceId?: string) =>
    `/api/proxy?url=${encodeURIComponent(u)}&t=${status.proxy_token}${sourceId ? `&source_id=${sourceId}` : ''}`, [status.proxy_token])
  const providers = useMemo(() => new Map(status.sources.map((s) => [s.id, makeProvider(s, proxy)])), [status.sources, proxy])

  const [sourceId, setSourceId] = useState(() => (status.sources.find((s) => s.is_default) ?? status.sources[0]).id)
  const [tab, setTab] = useState<Tab>('live')
  const [categories, setCategories] = useState<Category[]>([])
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [list, setList] = useState<Entry[]>([])
  const [more, setMore] = useState(false)
  const [query, setQuery] = useState('')
  const [series, setSeries] = useState<Entry | null>(null)
  const [playing, setPlaying] = useState<{ entry: Entry; sources: Candidate[]; start: number } | null>(null)
  const [programmes, setProgrammes] = useState<Programme[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [reload, setReload] = useState(0)
  const latestPlay = useRef(0)

  const sourceName = (id: string) => status.sources.find((s) => s.id === id)?.name ?? ''
  const searching = query.trim().length >= 2
  const saved = tab === 'favorite' || tab === 'progress'

  useEffect(() => {
    api('/api/sync', creds).then((r) => setRows(r.items), (e) => setMessage(e.message))
  }, [creds])

  // Categorie della scheda corrente
  useEffect(() => {
    let stale = false
    setCategories([])
    if (!saved) providers.get(sourceId)!.categories(tab as Kind).then((c) => { if (!stale) setCategories(c) }, () => {})
    return () => { stale = true }
  }, [providers, sourceId, tab, saved])

  // Elenco: categoria, oppure ricerca su tutte le sorgenti
  useEffect(() => {
    let stale = false
    if (saved && !searching) return
    setLoading(true); setMessage('')
    if (page === 1) setList([])
    const timer = setTimeout(async () => {
      try {
        if (searching) {
          const found = await Promise.allSettled(status.sources.flatMap((s) => KINDS.map(async (kind) =>
            (await providers.get(s.id)!.search(kind, query.trim())).map((i): Entry => ({ ...i, sourceId: s.id, note: `${s.name} · ${TABS.find((t) => t[0] === kind)![1]}` })))))
          if (stale) return
          setList(found.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))); setMore(false)
          if (found.some((r) => r.status === 'rejected')) setMessage('Alcune sorgenti non hanno risposto: risultati parziali.')
        } else {
          const result = await providers.get(sourceId)!.items(tab as Kind, category, page)
          if (stale) return
          const entries = result.items.map((i) => ({ ...i, sourceId }))
          setList((old) => (page === 1 ? entries : [...old, ...entries])); setMore(result.more)
        }
      } catch (e) {
        if (!stale) setMessage((e as Error).message)
      }
      if (!stale) setLoading(false)
    }, searching ? 400 : 0)
    return () => { stale = true; clearTimeout(timer); setLoading(false) }
  }, [providers, sourceId, tab, category, page, query, searching, saved, status.sources, reload])

  useEffect(() => {
    let stale = false
    setProgrammes([])
    const entry = playing?.entry
    if (entry?.kind === 'live') providers.get(entry.sourceId)!.epg(entry)
      .then((p) => { if (!stale) setProgrammes(p.filter((x) => x.end > Date.now()).slice(0, 3)) }, () => {})
    return () => { stale = true }
  }, [providers, playing])

  const find = (type: Row['sync_type'], e: Entry) => rows.find((r) => r.sync_type === type && r.source_id === e.sourceId && r.item_id === e.id)

  function sync(entry: Entry, type: Row['sync_type'], change: { deleted?: boolean; progress_seconds?: number; duration_seconds?: number }) {
    const row: Row = {
      source_id: entry.sourceId, sync_type: type, item_id: entry.id, item_title: entry.name, item_logo: entry.logo ?? null,
      category_type: entry.kind, progress_seconds: 0, duration_seconds: 0, ...change,
    }
    setRows((old) => {
      const rest = old.filter((r) => !(r.sync_type === type && r.source_id === entry.sourceId && r.item_id === entry.id))
      return change.deleted ? rest : [row, ...rest]
    })
    // keepalive: il salvataggio parte anche chiudendo la scheda
    api('/api/sync', creds, { method: 'POST', keepalive: true, body: JSON.stringify({ items: [row] }) }).catch((e) => setMessage(`Sincronizzazione non riuscita: ${e.message}`))
  }

  async function open(entry: Entry) {
    setMessage('')
    if (entry.id.startsWith('series:')) {
      setLoading(true); setQuery(''); setSeries(entry); setList([])
      try {
        const eps = await providers.get(entry.sourceId)!.episodes(entry.id)
        setList(eps.map((e) => ({ ...e, sourceId: entry.sourceId, name: `${entry.name} – ${e.name}` }))); setMore(false)
      } catch (e) { setMessage((e as Error).message) }
      setLoading(false)
      return
    }
    const turn = ++latestPlay.current
    try {
      const url = await providers.get(entry.sourceId)!.stream(entry.id)
      if (turn !== latestPlay.current) return
      const start = entry.kind === 'live' ? 0 : find('progress', entry)?.progress_seconds ?? 0
      const source = status.sources.find((s) => s.id === entry.sourceId)!
      setPlaying({ entry, start, sources: candidates(url, entry.kind, (u) => proxy(u, source.source_type === 'stalker' ? source.id : undefined), location.protocol === 'https:') })
      scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) { setMessage((e as Error).message) }
  }

  function progress(entry: Entry, at: number, duration: number) {
    if (entry.kind === 'live' || !Number.isFinite(duration) || at < 10) return
    if (at > duration * 0.95) { if (find('progress', entry)) sync(entry, 'progress', { deleted: true }) }
    else sync(entry, 'progress', { progress_seconds: Math.floor(at), duration_seconds: Math.floor(duration) })
  }

  const reset = () => { setSeries(null); setPage(1); setCategory(''); setQuery('') }
  const fromRows: Entry[] = rows
    .filter((r) => r.sync_type === tab && providers.has(r.source_id))
    .map((r) => ({ id: r.item_id, kind: r.category_type ?? 'vod', name: r.item_title ?? r.item_id, logo: r.item_logo ?? undefined, category: '', sourceId: r.source_id, note: sourceName(r.source_id) }))
  const shown = saved && !searching && !series ? fromRows : list

  return (
    <main className="mx-auto max-w-6xl space-y-3 px-4 py-4">
      <header className="flex flex-wrap items-center gap-2">
        <Link href="/" className="mr-auto flex items-center gap-2 font-bold"><TvIcon className="h-7 w-8" />Web Player</Link>
        <select aria-label="Sorgente" value={sourceId} onChange={(e) => { setSourceId(e.target.value); reset() }} className={dark}>
          {status.sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input type="search" aria-label="Cerca in tutte le sorgenti" placeholder="Cerca ovunque…" value={query}
          onChange={(e) => { setQuery(e.target.value); setSeries(null); setPage(1) }} className={`${dark} min-w-40`} />
        <Link href="/manage" className={dark}>Sorgenti</Link>
        <button onClick={logout} className={dark}>Esci</button>
      </header>

      {playing && (
        <section className="space-y-2 rounded-2xl bg-black/50 p-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="truncate font-semibold">{playing.entry.name}</h1>
            <button onClick={() => { latestPlay.current++; setPlaying(null) }} className={dark}>Chiudi</button>
          </div>
          <Video key={`${playing.entry.sourceId}:${playing.entry.id}`} sources={playing.sources} start={playing.start} title={playing.entry.name}
            onProgress={(at, duration) => progress(playing.entry, at, duration)} />
          {programmes.length > 0 && (
            <ul className="text-sm text-slate-300">
              {programmes.map((p) => <li key={p.start}><span className="font-mono">{time(p.start)}–{time(p.end)}</span> {p.title}</li>)}
            </ul>
          )}
        </section>
      )}

      <nav className="flex gap-1 overflow-x-auto">
        {TABS.map(([id, label]) => (
          <button key={id} aria-current={tab === id && !searching} onClick={() => { setTab(id); reset(); setList([]) }}
            className="cursor-pointer whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold hover:bg-white/10 aria-[current=true]:bg-[#2538F5]">{label}</button>
        ))}
      </nav>

      {series ? (
        <div className="flex items-center gap-3">
          <button onClick={() => { setSeries(null); setPage(1); setList([]); setMessage(''); setReload((n) => n + 1) }} className={dark}>← Indietro</button>
          <h2 className="font-semibold">{series.name}</h2>
        </div>
      ) : !saved && !searching && categories.length > 0 && (
        <select aria-label="Categoria" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }} className={`${dark} max-w-full`}>
          <option value="">Tutte le categorie</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}

      {message && <p role="alert" className="rounded-lg bg-red-950 px-4 py-2 text-sm text-red-200">{message}</p>}

      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((e) => {
          const favorite = !!find('favorite', e)
          const done = find('progress', e)
          return (
            <li key={`${e.sourceId}:${e.id}`} className="flex items-center gap-2 rounded-xl bg-white p-2 text-slate-900">
              <button onClick={() => open(e)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left">
                <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-200">
                  <TvIcon className="size-6 opacity-40" />
                  {e.logo && <img src={e.logo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(x) => x.currentTarget.remove()} className="absolute inset-0 size-full bg-slate-200 object-contain" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-medium">{e.name}</span>
                  {e.note && <span className="block truncate text-xs text-slate-500">{e.note}</span>}
                  {done && done.duration_seconds > 0 && <progress value={done.progress_seconds} max={done.duration_seconds} aria-label="Avanzamento" className="h-1 w-full accent-[#2538F5]" />}
                </span>
              </button>
              {!e.id.startsWith('ep:') && (
                <button aria-label={`Preferito: ${e.name}`} aria-pressed={favorite} onClick={() => sync(e, 'favorite', { deleted: favorite })}
                  className="size-9 shrink-0 cursor-pointer text-xl text-slate-400 aria-pressed:text-amber-500">{favorite ? '★' : '☆'}</button>
              )}
              {tab === 'progress' && !searching && !series && (
                <button aria-label={`Rimuovi ${e.name}`} onClick={() => sync(e, 'progress', { deleted: true })} className="size-9 shrink-0 cursor-pointer text-slate-400">✕</button>
              )}
            </li>
          )
        })}
      </ul>

      {loading && <p role="status" className="text-slate-300">Caricamento…</p>}
      {!loading && !shown.length && !message && <p className="text-slate-300">{searching ? 'Nessun risultato.' : 'Niente da mostrare qui.'}</p>}
      {more && !loading && !series && <button onClick={() => setPage((p) => p + 1)} className="btn w-full">Mostra altri</button>}
    </main>
  )
}
