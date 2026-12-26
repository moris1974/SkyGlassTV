import Link from 'next/link'

// Segnaposto: il player arriva nella Fase 3.
export default function Player() {
  return (
    <main className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Web Player in arrivo</h1>
      <p className="mt-3 text-slate-400">Nel frattempo puoi configurare le tue sorgenti.</p>
      <Link href="/manage" className="btn mt-8">Vai alla gestione</Link>
    </main>
  )
}
