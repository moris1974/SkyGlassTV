import type { Kind } from './parsers/types.ts'

export type Candidate = { src: string; hls: boolean }

/** Modi di riprodurre un flusso, dal migliore al ripiego. */
export function candidates(url: string, kind: Kind, proxy: (u: string) => string, secure: boolean): Candidate[] {
  const urls = [url]
  // I pannelli Xtream danno spesso il .ts grezzo, che il browser non legge: esiste quasi sempre la versione HLS.
  const m = kind === 'live' && url.match(/^(https?:\/\/[^/]+)\/(?:live\/)?([^/]+)\/([^/]+)\/(\d+)(\.ts)?$/)
  if (m) urls.unshift(`${m[1]}/live/${m[2]}/${m[3]}/${m[4]}.m3u8`)
  return urls.flatMap((u) => {
    const path = u.split('?')[0]
    const hls = /\.m3u8?$/i.test(path) || (kind === 'live' && !/\.(mp4|mkv|webm)$/i.test(path))
    // Prima il collegamento diretto (niente traffico su Vercel); da https un URL http è bloccato dal browser.
    const direct = secure && u.startsWith('http:') ? [] : [{ src: u, hls }]
    return [...direct, { src: proxy(u), hls }]
  })
}
