import { matching, once, slicePage, type Get, type Item, type Kind, type Provider } from './types.ts'

type Row = Record<string, any>
const ACTIONS = { live: ['get_live_categories', 'get_live_streams'], vod: ['get_vod_categories', 'get_vod_streams'], series: ['get_series_categories', 'get_series'] }

// I titoli EPG di Xtream sono in base64 UTF-8.
const fromBase64 = (s: string) => {
  try { return new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))) } catch { return s }
}

export function xtreamProvider(get: Get, server: string, username: string, password: string): Provider {
  const base = server.replace(/\/(player_api\.php.*)?$/, '')
  const auth = `${encodeURIComponent(username)}/${encodeURIComponent(password)}`

  async function api(action: string, extra: Record<string, string> = {}): Promise<any> {
    const q = new URLSearchParams({ username, password, action, ...extra })
    const data = await (await get(`${base}/player_api.php?${q}`)).json().catch(() => null)
    if (!data || data.user_info?.auth === 0) throw new Error('Accesso Xtream rifiutato: controlla server, username e password')
    return data
  }
  const list = async (action: string): Promise<Row[]> => {
    const data = await api(action)
    return Array.isArray(data) ? data : []
  }

  const load = once(async (kind) => (await list(ACTIONS[kind as Kind][1])).map((r): Item => ({
    id: kind === 'live' ? `live:${r.stream_id}` : kind === 'vod' ? `vod:${r.stream_id}:${r.container_extension || 'mp4'}` : `series:${r.series_id}`,
    kind: kind as Kind, name: String(r.name ?? ''), logo: r.stream_icon || r.cover || undefined, category: String(r.category_id ?? ''),
  })))

  return {
    categories: async (kind) => (await list(ACTIONS[kind][0])).map((c) => ({ id: String(c.category_id), name: String(c.category_name) })),
    items: async (kind, category, page) => slicePage(await load(kind), category, page),
    search: async (kind, q) => matching(await load(kind), q),
    async episodes(seriesId) {
      const data = await api('get_series_info', { series_id: seriesId.split(':')[1] })
      return Object.entries((data.episodes ?? {}) as Record<string, Row[]>).flatMap(([season, eps]) => eps.map((e): Item => ({
        id: `ep:${e.id}:${e.container_extension || 'mp4'}`, kind: 'series', category: season,
        name: `S${season}E${e.episode_num} ${e.title ?? ''}`.trim(), logo: e.info?.movie_image || undefined,
      })))
    },
    async stream(id) {
      const [type, num, ext] = id.split(':')
      if (type === 'live') return `${base}/live/${auth}/${num}.m3u8`
      return `${base}/${type === 'ep' ? 'series' : 'movie'}/${auth}/${num}.${ext}`
    },
    async epg(item) {
      const data = await api('get_short_epg', { stream_id: item.id.split(':')[1], limit: '4' })
      return ((data.epg_listings ?? []) as Row[]).map((p) => ({
        start: Number(p.start_timestamp) * 1000, end: Number(p.stop_timestamp) * 1000, title: fromBase64(p.title ?? ''),
      }))
    },
  }
}
