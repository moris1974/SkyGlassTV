// Elementi grafici comuni a home e portale.
export const BRAND = 'SkyGlass TV' // nome mostrato ovunque: si cambia solo qui
const APK_URL = process.env.NEXT_PUBLIC_APK_URL

// Rete di onde sottili: due famiglie di sinusoidi sfasate.
const wave = (i: number) => {
  const y = 120 + i * 34
  return `M0 ${y} C 240 ${y - 140 + i * 9}, 480 ${y + 150 - i * 7}, 720 ${y} S 1200 ${y - 130 + i * 8}, 1440 ${y + 20}`
}
const thread = (i: number) => `M${i * 80} 0 C ${i * 80 + 160} 260, ${i * 80 - 160} 620, ${i * 80 + 60} 900`

export function Shell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-4">
      <svg aria-hidden className="pointer-events-none fixed inset-0 -z-10 size-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" fill="none" stroke="white">
        <g opacity=".13">{Array.from({ length: 22 }, (_, i) => <path key={i} d={wave(i)} />)}</g>
        <g opacity=".07">{Array.from({ length: 19 }, (_, i) => <path key={i} d={thread(i)} />)}</g>
      </svg>
      <div className={`w-full space-y-3 ${wide ? 'max-w-lg' : 'max-w-md'}`}>
        {children}
        {!wide && <DownloadCard />}
      </div>
    </main>
  )
}

export function TvIcon({ className = 'h-10 w-12' }) {
  return (
    <svg aria-hidden viewBox="0 0 64 56" className={className}>
      <path d="M22 4l10 10L42 4" fill="none" stroke="#2538F5" strokeWidth="4" strokeLinecap="round" />
      <rect x="4" y="14" width="56" height="38" rx="9" fill="#2538F5" />
      <path d="M27 24l15 9-15 9z" fill="white" />
    </svg>
  )
}

export function Logo() {
  return (
    <div className="flex flex-col items-center gap-1">
      <TvIcon />
      <p className="text-sm font-bold tracking-wide text-slate-500">{BRAND}</p>
    </div>
  )
}

function DownloadCard() {
  const pill = 'inline-flex min-h-10 text-sm items-center gap-2 rounded-full bg-black px-8 font-bold tracking-wide text-white'
  const label = <><span aria-hidden className="text-lg text-red-500">↓</span> DOWNLOAD</>
  return (
    <section className="card flex flex-col items-center gap-2 py-4 text-center">
            {APK_URL
        ? <a href={APK_URL} className={`${pill} hover:bg-slate-800`}>{label}</a>
        : <><button disabled className={`${pill} opacity-40`}>{label}</button><p className="text-xs text-slate-500">App Android e Android TV disponibile presto</p></>}
      <p className="text-xs text-slate-500">
        {BRAND} è solo un lettore multimediale: non fornisce canali, liste o contenuti. Usa esclusivamente sorgenti che hai il diritto di riprodurre. © {new Date().getFullYear()}
      </p>
          </section>
  )
}
