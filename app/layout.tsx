import type { Metadata } from 'next';
import Script from 'next/script';
import './globals.css';
export const metadata: Metadata = {
  title: 'Plataforma Rocha | Homologação',
  description: 'Protótipo técnico isolado da plataforma comercial Rocha',
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>{children}<Script src="/rocha-anotacoes.js" strategy="afterInteractive" /></body></html>;
}
