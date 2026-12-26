import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'IPTV Player',
  description: 'Lettore multimediale per le tue playlist: gestione dispositivi e Web Player.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="it"><body>{children}</body></html>
}
