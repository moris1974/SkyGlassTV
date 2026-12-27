export type Kind = 'live' | 'vod' | 'series'
export type Category = { id: string; name: string }
/** `id` basta da solo per riprodurre l'elemento: è quello salvato in preferiti e progressi. */
export type Item = { id: string; kind: Kind; name: string; logo?: string; category: string; tvg?: string; url?: string }
export type Programme = { start: number; end: number; title: string }
export type Page = { items: Item[]; more: boolean }
/** GET attraverso il proxy. */
export type Get = (url: string, headers?: Record<string, string>) => Promise<Response>

export interface Provider {
  categories(kind: Kind): Promise<Category[]>
  items(kind: Kind, category: string, page: number): Promise<Page> // category '' = tutte, page da 1
  search(kind: Kind, q: string): Promise<Item[]>
  episodes(seriesId: string): Promise<Item[]>
  stream(id: string): Promise<string> // URL originale del flusso
  epg(item: Item): Promise<Programme[]>
}

export const PAGE = 60
export const slicePage = (all: Item[], category: string, page: number): Page => {
  const list = category ? all.filter((i) => i.category === category) : all
  return { items: list.slice((page - 1) * PAGE, page * PAGE), more: list.length > page * PAGE }
}
export const matching = (all: Item[], q: string) => all.filter((i) => i.name.toLowerCase().includes(q.toLowerCase())).slice(0, PAGE)

/** Memorizza la promise; se fallisce si potrà riprovare. */
export function once<T>(load: (key: string) => Promise<T>) {
  const cache = new Map<string, Promise<T>>()
  return (key = '') => {
    let p = cache.get(key)
    if (!p) { p = load(key); cache.set(key, p); p.catch(() => cache.delete(key)) }
    return p
  }
}
