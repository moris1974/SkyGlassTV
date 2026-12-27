import type { Programme } from './types.ts'

/** "20261226213000 +0100" → millisecondi. */
export function xmltvTime(v: string) {
  const m = v.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-]\d{4})?/)
  if (!m) return NaN
  const [, y, mo, d, h, mi, s = '00', tz = '+0000'] = m
  return Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}${tz.slice(0, 3)}:${tz.slice(3)}`)
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => e[0] === '#'
    ? String.fromCodePoint(Number(e[1] === 'x' ? '0' + e.slice(1) : e.slice(1)))
    : ENTITIES[e] ?? all)

/** Tiene solo le prossime 24 ore: le guide complete pesano decine di MB. */
export function parseXmltv(xml: string, now = Date.now()) {
  const guide = new Map<string, Programme[]>()
  for (const m of xml.matchAll(/<programme\s([^>]*)>([\s\S]*?)<\/programme>/g)) {
    const attr = (name: string) => m[1].match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? ''
    const start = xmltvTime(attr('start')), end = xmltvTime(attr('stop'))
    if (!(end > now && start < now + 86_400_000)) continue
    const title = m[2].match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1]
    if (!title) continue
    const channel = decode(attr('channel'))
    const list = guide.get(channel) ?? []
    list.push({ start, end, title: decode(title).trim() })
    guide.set(channel, list)
  }
  for (const list of guide.values()) list.sort((a, b) => a.start - b.start)
  return guide
}

/** Accetta anche le guide .xml.gz. */
export async function readMaybeGzip(res: Response) {
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes)
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
}
