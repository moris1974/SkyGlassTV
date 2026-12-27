import { matching, once, PAGE, slicePage, type Get, type Item, type Kind, type Provider } from './types.ts'

type Row = Record<string, any>

/** L'utente incolla l'indirizzo ".../c/": l'API sta accanto, con nomi diversi secondo il portale. */
export function endpoints(portal: string) {
  if (/\.php$/.test(portal)) return [portal]
  const base = portal.replace(/\/(c\/?)?(index\.html)?$/, '').replace(/\/$/, '')
  return [`${base}/server/load.php`, `${base}/portal.php`]
}

export function stalkerProvider(get: Get, portal: string): Provider {
  let token = '', endpoint = ''

  async function raw(url: string, params: Record<string, string>) {
    const q = new URLSearchParams({ ...params, JsHttpRequest: '1-xml' })
    const res = await get(`${url}?${q}`, token ? { Authorization: `Bearer ${token}` } : {})
    return (await res.json()).js
  }

  const login = once(async () => {
    for (const url of endpoints(portal)) {
      try {
        token = ''
        const js = await raw(url, { type: 'stb', action: 'handshake', token: '' })
        if (!js?.token) continue
        token = js.token; endpoint = url
        await raw(url, { type: 'stb', action: 'get_profile' }).catch(() => {}) // molti portali attivano qui il token
        return
      } catch {}
    }
    throw new Error('Il portale non risponde: controlla URL e che il MAC sia registrato')
  })

  async function call(params: Record<string, string>) {
    await login()
    try { return await raw(endpoint, params) } catch {
      throw new Error('Il portale ha rifiutato la richiesta: ricarica la pagina')
    }
  }

  const stalkerType = (kind: Kind) => (kind === 'live' ? 'itv' : kind)
  const image = (v: string | undefined) => (v && /^https?:/.test(v) ? v : undefined)

  const channels = once(async () => ((await call({ type: 'itv', action: 'get_all_channels' }))?.data ?? []).map((r: Row): Item => ({
    id: `live:${JSON.stringify([r.cmd, String(r.id)])}`, kind: 'live', name: String(r.name), logo: image(r.logo), category: String(r.tv_genre_id),
  })) as Item[])

  const vodItem = (kind: Kind) => (r: Row): Item => ({
    id: kind === 'vod' ? `vod:${r.cmd}` : `series:${r.id}`, kind, name: String(r.name), logo: image(r.screenshot_uri), category: String(r.category_id ?? ''),
  })

  // Film e serie sono paginati dal portale (di solito 14 per pagina): ne uniamo qualcuna.
  async function ordered(kind: Kind, params: Record<string, string>, page: number) {
    const per = 4
    const items: Item[] = []
    let more = false
    for (let p = (page - 1) * per + 1; p <= page * per; p++) {
      const js = await call({ type: stalkerType(kind), action: 'get_ordered_list', p: String(p), ...params })
      items.push(...((js?.data ?? []) as Row[]).map(vodItem(kind)))
      more = p * Number(js?.max_page_items ?? 14) < Number(js?.total_items ?? 0)
      if (!more) break
    }
    return { items, more }
  }

  return {
    async categories(kind) {
      const js = await call({ type: stalkerType(kind), action: kind === 'live' ? 'get_genres' : 'get_categories' })
      return ((js ?? []) as Row[]).filter((c) => c.id !== '*').map((c) => ({ id: String(c.id), name: String(c.title) }))
    },
    items: async (kind, category, page) =>
      kind === 'live' ? slicePage(await channels(), category, page) : ordered(kind, { category: category || '*' }, page),
    search: async (kind, q) =>
      kind === 'live' ? matching(await channels(), q) : (await ordered(kind, { category: '*', search: q }, 1)).items.slice(0, PAGE),
    async episodes(seriesId) {
      const js = await call({ type: 'series', action: 'get_ordered_list', movie_id: seriesId.slice(7), p: '1' })
      return ((js?.data ?? []) as Row[]).flatMap((season) => ((season.series ?? []) as number[]).map((n): Item => ({
        id: `ep:${JSON.stringify([season.cmd, n])}`, kind: 'series', category: String(season.name), name: `${season.name} · Episodio ${n}`,
      })))
    },
    async stream(id) {
      const [type, rest] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)]
      const params: Record<string, string> = type === 'live' ? { type: 'itv', cmd: JSON.parse(rest)[0] }
        : type === 'ep' ? { type: 'vod', cmd: JSON.parse(rest)[0], series: String(JSON.parse(rest)[1]) }
        : { type: 'vod', cmd: rest }
      const js = await call({ action: 'create_link', ...params })
      const url = String(js?.cmd || params.cmd).split(' ').pop()! // es. "ffmpeg http://..."
      if (!/^https?:\/\//.test(url)) throw new Error('Il portale non ha fornito un indirizzo riproducibile')
      return url
    },
    async epg(item) {
      const js = await call({ type: 'itv', action: 'get_short_epg', ch_id: JSON.parse(item.id.slice(5))[1], size: '4' })
      return ((js ?? []) as Row[]).map((p) => ({
        start: Number(p.start_timestamp) * 1000, end: Number(p.stop_timestamp) * 1000, title: String(p.name ?? ''),
      }))
    },
  }
}
