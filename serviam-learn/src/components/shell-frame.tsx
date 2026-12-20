'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Avatar } from './ui';
import { ClassModal } from './client-bits';

export type NavItem = { href: string; label: string; icon: string };

export default function ShellFrame({ items, teacher, name, email, children }: { items: NavItem[]; teacher: boolean; name: string; email: string; children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, []);

  const side = teacher ? 'bg-navy' : 'bg-gradient-to-b from-navy to-navy-2';
  const active = (href: string) => (href === '/profil' ? path === href : path === href || path.startsWith(href + '/'));
  const link = (it: NavItem) => (
    <Link key={it.href} href={it.href} aria-current={active(it.href) ? 'page' : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active(it.href)
        ? (teacher ? 'bg-white/10 text-sky ring-1 ring-sky/30' : 'bg-brand-green text-white shadow') : 'text-white/80 hover:bg-white/10 hover:text-white'}`}>
      <span aria-hidden className="text-lg">{it.icon}</span>{it.label}
    </Link>
  );
  const brand = (
    <div className="flex items-center gap-3 px-2">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-xl" aria-hidden>🎓</span>
      <div><div className="text-lg font-extrabold leading-none text-white">Serviam <span className="text-brand-green">Learn</span></div>
        <div className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-sky">{teacher ? 'Panel Guru' : 'Ruang Belajar'}</div></div>
    </div>
  );
  const logout = (
    <form method="post" action="/auth/logout">
      <button type="submit" className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/80 transition hover:bg-white/10 hover:text-white">
        <span aria-hidden className="text-lg">🚪</span>Keluar</button>
    </form>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className={`${side} hidden w-64 shrink-0 flex-col gap-6 p-4 lg:sticky lg:top-0 lg:flex lg:h-screen`}>
        {brand}<nav aria-label="Navigasi utama" className="flex flex-1 flex-col gap-1">{items.map(link)}</nav>{logout}
      </aside>

      {open && <div className="fixed inset-0 z-40 bg-navy/60 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside id="drawer" aria-hidden={!open} className={`${side} fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85%] flex-col gap-6 p-4 shadow-2xl transition-transform duration-200 lg:hidden ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        {brand}<nav aria-label="Navigasi seluler" className="flex flex-1 flex-col gap-1">{items.map(link)}</nav>{logout}
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-navy/5 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
          <button type="button" onClick={() => setOpen(true)} aria-label="Buka menu" aria-controls="drawer" aria-expanded={open}
            className="rounded-xl p-2 text-2xl leading-none text-navy hover:bg-sky-light lg:hidden">☰</button>
          <div className="hidden text-sm font-semibold text-navy-2/70 lg:block">{teacher ? 'Pemantauan kelas & belajar' : 'Selamat belajar!'}</div>
          <div className="ml-auto flex items-center gap-2">
          <ClassModal mode={teacher ? 'create' : 'join'} />
          <details className="group relative">
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-full py-1 pl-1 pr-3 hover:bg-sky-light [&::-webkit-details-marker]:hidden">
              <Avatar name={name} size={36} tone={teacher ? 'navy' : 'green'} />
              <span className="hidden text-left sm:block"><span className="block text-sm font-bold leading-tight text-navy">{name}</span>
                <span className="block text-xs text-navy-2/70">{teacher ? 'Guru' : 'Siswa'}</span></span>
              <span aria-hidden className="text-xs text-navy-2/60">▾</span>
            </summary>
            <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white p-2 shadow-xl ring-1 ring-navy/10">
              <div className="border-b border-navy/5 px-3 pb-2 pt-1"><div className="truncate text-sm font-bold text-navy">{name}</div><div className="truncate text-xs text-navy-2/70">{email}</div></div>
              <Link href="/profil" className="mt-1 block rounded-xl px-3 py-2 text-sm font-semibold text-navy hover:bg-sky-light">👤 Profil</Link>
              <form method="post" action="/auth/logout"><button type="submit" className="block w-full rounded-xl px-3 py-2 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50">🚪 Keluar</button></form>
            </div>
          </details>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
