import Link from 'next/link'

const ENTRIES = [
  { href: '/manage', title: 'Gestione dispositivo', text: 'Inserisci Device ID e PIN per aggiungere o rimuovere le tue playlist.', cta: 'Apri il portale' },
  { href: '/player', title: 'Web Player', text: 'Guarda Live TV, film e serie dalle tue sorgenti, direttamente dal browser.', cta: 'Apri il player' },
]

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col justify-center gap-10 px-4 py-12">
      <header className="text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">IPTV <span className="text-amber-400">Player</span></h1>
        <p className="mt-3 text-slate-400">Le tue playlist, su TV, telefono e browser.</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        {ENTRIES.map((e) => (
          <Link key={e.href} href={e.href} className="card group flex flex-col hover:border-amber-400">
            <h2 className="text-xl font-semibold">{e.title}</h2>
            <p className="mt-2 flex-1 text-slate-400">{e.text}</p>
            <span className="mt-6 font-semibold text-amber-400">{e.cta} <span aria-hidden>→</span></span>
          </Link>
        ))}
      </div>

      <footer className="text-center text-sm text-slate-500">
        Questo è solo un lettore: non fornisce canali, liste o contenuti. Usa esclusivamente sorgenti che hai il diritto di riprodurre.
      </footer>
    </main>
  )
}
