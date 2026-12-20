'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function ClassTabs({ tabs }: { tabs: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Tab kelas" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {tabs.map((t) => { const on = path === t.href || path.startsWith(t.href + '/');
        return <Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined}
          className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition ${on ? 'bg-navy text-white shadow' : 'bg-white text-navy-2 ring-1 ring-navy/10 hover:bg-sky-light'}`}>{t.label}</Link>; })}
    </nav>
  );
}
