import Link from 'next/link'
import { Logo, Shell } from '../ui'

// Segnaposto: il player arriva nella Fase 3.
export default function Player() {
  return (
    <Shell>
      <section className="card space-y-4 text-center">
        <Logo />
        <h1 className="text-2xl font-bold">Web Player in arrivo</h1>
        <p className="text-slate-600">Nel frattempo puoi configurare le tue sorgenti.</p>
        <Link href="/manage" className="btn w-full">Manage Playlists</Link>
      </section>
    </Shell>
  )
}
