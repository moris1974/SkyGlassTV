import assert from 'node:assert/strict'
import { candidates } from '../src/lib/candidates.ts'
import { parseM3u } from '../src/lib/parsers/m3u.ts'
import { endpoints } from '../src/lib/parsers/stalker.ts'
import { parseXmltv } from '../src/lib/parsers/xmltv.ts'
import { formatMac, isMac } from '../src/lib/mac.ts'
import { test } from 'node:test'
import { BlockedUrl, createToken, isPublicIp, parseHttpUrl, rewriteHls, verifyToken } from '../src/lib/proxy-core.ts'

test('il proxy rifiuta reti interne e schemi non http', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.1.1', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1'])
    assert.equal(isPublicIp(ip), false, ip)
  assert.equal(isPublicIp('8.8.8.8'), true)
  assert.equal(isPublicIp('2606:4700::1111'), true)
  for (const u of ['file:///etc/passwd', 'http://127.1/', 'http://2130706433/', 'http://[::1]/', 'ftp://x.it'])
    assert.throws(() => parseHttpUrl(u), BlockedUrl, u)
})

test('token proxy: valido, manomesso, scaduto', () => {
  const t = createToken('abc', 's')
  assert.equal(verifyToken(t, 's'), 'abc')
  assert.equal(verifyToken(t, 'altro'), null)
  assert.equal(verifyToken(t.replace('abc', 'abd'), 's'), null)
  assert.equal(verifyToken(createToken('abc', 's', -1), 's'), null)
})

test('riscrittura HLS di segmenti e chiavi', () => {
  const out = rewriteHls('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="k.key"\nseg/1.ts\n', new URL('http://h.tv/a/i.m3u8'), (u) => `P(${u})`)
  assert.equal(out, '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="P(http://h.tv/a/k.key)"\nP(http://h.tv/a/seg/1.ts)\n')
})

test('formattazione MAC mentre si digita', () => {
  assert.equal(formatMac('001'), '00:1')
  assert.equal(formatMac('00-1a-79-ab-cd-ef-99'), '00:1A:79:AB:CD:EF')
  assert.equal(formatMac('00:1A:'), '00:1A') // cancellare oltre i due punti funziona
  assert.equal(isMac('00:1A:79:AB:CD:EF'), true)
  assert.equal(isMac('00:1A:79'), false)
})

test('parser M3U: tipi, serie raggruppate, virgole nei nomi', () => {
  const { items, episodes, epgUrl } = parseM3u(`#EXTM3U url-tvg="http://g/epg.xml"
#EXTINF:-1 tvg-id="r1" group-title="Info, IT",Canale, Uno
http://h/u/p/1.ts
#EXTINF:-1,Un Film
http://h/movie/u/p/2.mkv
#EXTINF:-1 group-title="S",Show S01E01
http://h/series/u/p/3.mp4
#EXTINF:-1 group-title="S",Show S01E02
http://h/series/u/p/4.mp4
`)
  assert.equal(epgUrl, 'http://g/epg.xml')
  assert.deepEqual(items.map((i) => [i.kind, i.name, i.category]), [['live', 'Canale, Uno', 'Info, IT'], ['vod', 'Un Film', 'Altro'], ['series', 'Show', 'S']])
  assert.equal(episodes.get(items[2].id)!.length, 2)
})

test('XMLTV: fuso orario, entità, finestra di 24 ore', () => {
  const now = Date.parse('2026-12-26T20:00:00Z')
  const p = (start: string, stop: string, t: string) => `<programme start="${start}" stop="${stop}" channel="r1"><title lang="it">${t}</title></programme>`
  const guide = parseXmltv(p('20261226210000 +0100', '20261226220000 +0100', 'Tg &amp; Meteo') + p('20261220000000 +0000', '20261220010000 +0000', 'vecchio'), now)
  assert.deepEqual(guide.get('r1'), [{ start: now, end: now + 3_600_000, title: 'Tg & Meteo' }])
})

test('candidati di riproduzione e URL Stalker', () => {
  const c = candidates('http://h/u/p/7.ts', 'live', (u) => `P:${u}`, true)
  assert.deepEqual(c.map((x) => x.src), ['P:http://h/live/u/p/7.m3u8', 'P:http://h/u/p/7.ts'])
  assert.equal(candidates('https://h/f.mp4', 'vod', (u) => `P:${u}`, true)[0].src, 'https://h/f.mp4')
  assert.deepEqual(endpoints('http://h/stalker_portal/c/'), ['http://h/stalker_portal/server/load.php', 'http://h/stalker_portal/portal.php'])
})
