import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Serviam Learn', description: 'Serviam Learn — Karya Ilmiah LMS' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="id"><body>{children}</body></html>);
}
