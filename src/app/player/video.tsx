'use client'

import Hls from 'hls.js'
import { useEffect, useRef, useState } from 'react'
import type { Candidate } from '@/lib/candidates'

/** Prova i candidati in ordine finché uno parte. `onProgress` riceve secondi e durata. */
export function Video({ sources, start, title, onProgress }: {
  sources: Candidate[]; start: number; title: string; onProgress: (at: number, duration: number) => void
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [failed, setFailed] = useState(false)
  const [canPip, setCanPip] = useState(false)
  const report = useRef(onProgress)
  report.current = onProgress

  useEffect(() => {
    const video = ref.current!
    let hls: Hls | undefined, timer: ReturnType<typeof setTimeout>, index = -1, saved = Date.now(), ready = false
    setFailed(false); setCanPip(!!document.pictureInPictureEnabled)

    function next() {
      clearTimeout(timer); hls?.destroy(); hls = undefined; ready = false
      const c = sources[++index]
      if (!c) { video.removeAttribute('src'); video.load(); return setFailed(true) }
      timer = setTimeout(next, 20_000)
      if (c.hls && Hls.isSupported()) {
        hls = new Hls()
        let recovered = false
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (!data.fatal) return
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) { recovered = true; hls!.recoverMediaError() }
          else next()
        })
        hls.loadSource(c.src); hls.attachMedia(video)
      } else video.src = c.src
      video.play().catch(() => {}) // se l'autoplay è bloccato restano i controlli
    }

    const report_ = () => { if (ready && video.currentTime > 0) report.current(video.currentTime, video.duration) }
    const loaded = () => {
      clearTimeout(timer); ready = true
      if (start > 0 && start < video.duration) video.currentTime = start
    }
    const tick = () => { if (Date.now() - saved > 15_000) { saved = Date.now(); report_() } }
    const error = () => { if (!hls) next() }
    video.addEventListener('loadedmetadata', loaded)
    video.addEventListener('timeupdate', tick)
    video.addEventListener('pause', report_)
    video.addEventListener('error', error)
    window.addEventListener('pagehide', report_)
    next()
    return () => {
      report_()
      clearTimeout(timer); hls?.destroy()
      video.removeEventListener('loadedmetadata', loaded)
      video.removeEventListener('timeupdate', tick)
      video.removeEventListener('pause', report_)
      video.removeEventListener('error', error)
      window.removeEventListener('pagehide', report_)
      video.removeAttribute('src'); video.load()
    }
  }, [sources, start])

  return (
    <div>
      <video ref={ref} controls playsInline aria-label={title} className="max-h-[60vh] w-full rounded-lg bg-black aspect-video" />
      {failed && <p role="alert" className="mt-2 text-sm text-red-300">
        Il browser non riesce a riprodurre questo contenuto (formato non supportato, ad esempio MKV o TS grezzo, oppure sorgente non raggiungibile).
      </p>}
      {canPip && !failed && <button className="mt-2 rounded-lg border border-white/30 px-3 py-1 text-sm hover:bg-white/10"
        onClick={() => ref.current?.requestPictureInPicture().catch(() => {})}>Finestra mobile (PiP)</button>}
    </div>
  )
}
