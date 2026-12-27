import { matching, once, slicePage, type Get, type Item, type Kind, type Provider } from './types.ts'
import { parseXmltv, readMaybeGzip } from './xmltv.ts'

// Id stabile e corto: gli URL contengono spesso le credenziali e sono troppo lunghi.
function hash(s: string) {
  let a = 0x811c9dc5, b = 0x1000193
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b ^ s.charCodeAt(i), 2246822519) }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}

const EPISODE = /^(.*?)[\s._-]*\bS(\d{1,2})\s*E(\d{1,3})\b/i

export function parseM3u(text: string) {
  const items: Item[] = []
  const episodes = new Map<string, Item[]>()
  let epgUrl = '', info = '', group = ''
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line.startsWith('#EXTM3U')) epgUrl = line.match(/(?:url-tvg|x-tvg-url)="([^",]+)/)?.[1] ?? ''
    else if (line.startsWith('#EXTINF')) info = line
    else if (line.startsWith('#EXTGRP:')) group = line.slice(8).trim()
    else if (line && !line.startsWith('#') && info) {
      const attr = (n: string) => info.match(new RegExp(`${n}="([^"]*)"`))?.[1] ?? ''
      // il nome segue la prima virgola fuori dalle virgolette
      const name = info.replace(/"[^"]*"/g, '""').split(',').slice(1).join(',').trim() || attr('tvg-name') || 'Senza nome'
      const category = attr('group-title') || group || 'Altro'
      const logo = attr('tvg-logo') || undefined
      const ep = name.match(EPISODE)
      const path = line.split('?')[0]
      const kind: Kind = /\/series\//i.test(path) || (ep && /\.(mp4|mkv|avi)$/i.test(path)) ? 'series'
        : /\/movie\//i.test(path) || /\.(mp4|mkv|avi|mov)$/i.test(path) ? 'vod' : 'live'
      const item: Item = { id: `${kind}:${hash(line)}`, kind, name, logo, category, url: line, tvg: attr('tvg-id') || undefined }
      if (kind === 'series') {
        const show = ep?.[1].trim() || name
        const id = `series:${hash(show)}`
        if (!episodes.has(id)) {
          episodes.set(id, [])
          items.push({ id, kind, name: show, logo, category })
        }
        episodes.get(id)!.push({ ...item, id: `ep:${hash(line)}` })
      } else items.push(item)
      info = ''; group = ''
    }
  }
  return { items, episodes, epgUrl }
}

export function m3uProvider(get: Get, m3uUrl: string, epgUrl: string | null): Provider {
  const load = once(async () => parseM3u(await (await get(m3uUrl)).text()))
  const guide = once(async () => {
    const url = epgUrl || (await load()).epgUrl
    return url ? parseXmltv(await readMaybeGzip(await get(url))) : new Map()
  })
  const of = async (kind: Kind) => (await load()).items.filter((i) => i.kind === kind)
  return {
    categories: async (kind) => [...new Set((await of(kind)).map((i) => i.category))].map((c) => ({ id: c, name: c })),
    items: async (kind, category, page) => slicePage(await of(kind), category, page),
    search: async (kind, q) => matching(await of(kind), q),
    episodes: async (id) => (await load()).episodes.get(id) ?? [],
    async stream(id) {
      const { items, episodes } = await load()
      const found = items.find((i) => i.id === id) ?? [...episodes.values()].flat().find((i) => i.id === id)
      if (!found?.url) throw new Error('Questo elemento non è più presente nella playlist')
      return found.url
    },
    epg: async (item) => (item.tvg && (await guide()).get(item.tvg)) || [],
  }
}
