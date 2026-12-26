import assert from 'node:assert/strict'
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
