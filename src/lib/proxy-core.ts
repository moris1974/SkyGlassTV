// Logica del proxy senza dipendenze da Next: testabile con node --test.
import { createHmac, timingSafeEqual } from 'node:crypto'
import { lookup } from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'

const blocked4 = new BlockList()
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) blocked4.addSubnet(net, bits, 'ipv4')

const global6 = new BlockList()
global6.addSubnet('2000::', 3, 'ipv6')
const blocked6 = new BlockList()
blocked6.addSubnet('2001::', 32, 'ipv6') // Teredo
blocked6.addSubnet('2002::', 16, 'ipv6') // 6to4

export function isPublicIp(ip: string) {
  if (isIP(ip) === 4) return !blocked4.check(ip, 'ipv4')
  if (isIP(ip) === 6) return global6.check(ip, 'ipv6') && !blocked6.check(ip, 'ipv6')
  return false
}

export class BlockedUrl extends Error {}

// Il controllo avviene sull'IP a cui ci si connette davvero (anti DNS rebinding).
const safeLookup: LookupFunction = (host, options, cb) => {
  lookup(host, { ...options, all: true }, (err, list) => {
    if (err) return cb(err, '', 4)
    if (!list.length || !list.every((a) => isPublicIp(a.address))) return cb(new BlockedUrl(), '', 4)
    if (options.all) cb(null, list)
    else cb(null, list[0].address, list[0].family)
  })
}

export function parseHttpUrl(raw: string): URL {
  let url: URL
  try { url = new URL(raw) } catch { throw new BlockedUrl() }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new BlockedUrl()
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (isIP(host) && !isPublicIp(host)) throw new BlockedUrl() // gli IP letterali saltano il lookup
  return url
}

/** GET con redirect rivalidati. headersFor è richiamata a ogni salto, così i segreti non seguono i redirect. */
export async function safeGet(raw: string, headersFor: (url: URL) => Record<string, string>, signal?: AbortSignal) {
  let url = parseHttpUrl(raw)
  for (let hop = 0; hop < 6; hop++) {
    const res = await new Promise<http.IncomingMessage>((resolve, reject) => {
      const lib = url.protocol === 'https:' ? https : http
      const req = lib.get(url, { headers: headersFor(url), lookup: safeLookup, signal, timeout: 15_000 }, resolve)
      req.on('timeout', () => req.destroy(new Error('timeout')))
      req.on('error', reject)
    })
    const { location } = res.headers
    if (!location || res.statusCode! < 300 || res.statusCode! >= 400) return { res, url }
    res.destroy()
    url = parseHttpUrl(new URL(location, url).href)
  }
  throw new Error('Troppi redirect')
}

const sign = (data: string, secret: string) => createHmac('sha256', secret).update(data).digest('base64url')

/** Il PIN non finisce mai negli URL dei video: si usa un token a scadenza. */
export function createToken(deviceUuid: string, secret: string, ttlSeconds = 12 * 3600) {
  const data = `${deviceUuid}.${Math.floor(Date.now() / 1000) + ttlSeconds}`
  return `${data}.${sign(data, secret)}`
}

export function verifyToken(token: string, secret: string): string | null {
  const [uuid, exp, mac, extra] = token.split('.')
  if (!mac || extra !== undefined) return null
  const expected = Buffer.from(sign(`${uuid}.${exp}`, secret))
  const given = Buffer.from(mac)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  return Number(exp) > Date.now() / 1000 ? uuid : null
}

/** Fa passare dal proxy anche varianti, segmenti e chiavi di una playlist HLS. */
export function rewriteHls(text: string, base: URL, wrap: (url: string) => string) {
  const abs = (ref: string) => {
    const url = new URL(ref, base)
    return url.protocol === 'http:' || url.protocol === 'https:' ? wrap(url.href) : ref
  }
  return text.split('\n').map((line) => {
    const t = line.trim()
    if (!t) return line
    if (t.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (_, ref) => `URI="${abs(ref)}"`)
    return abs(t)
  }).join('\n')
}
