import type { ReactNode } from 'react';

const TZ = 'Asia/Jakarta';
export const fmtDate = (iso: string) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }).format(new Date(iso));
export const fmtDateTime = (iso: string) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(iso));
export const fmtNum = (n: number | null | undefined, suffix = '') => (n === null || n === undefined ? '—' : `${Math.round(n * 10) / 10}${suffix}`);
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';

export function Avatar({ name, size = 40, tone = 'green' }: { name: string; size?: number; tone?: 'green' | 'navy' | 'sky' }) {
  const bg = tone === 'green' ? 'bg-brand-green' : tone === 'navy' ? 'bg-navy-2' : 'bg-sky text-navy';
  return (
    <span aria-hidden style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ${bg}`}>{initials(name)}</span>
  );
}

export function Card({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-card bg-white p-5 shadow-card ring-1 ring-navy/5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-base font-bold text-navy">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ icon, label, value, hint, tone = 'sky' }: { icon: string; label: string; value: ReactNode; hint?: string; tone?: 'sky' | 'green' | 'amber' | 'rose' | 'navy' }) {
  const tones: Record<string, string> = { sky: 'bg-sky-light', green: 'bg-green-50', amber: 'bg-amber-50', rose: 'bg-rose-50', navy: 'bg-slate-100' };
  return (
    <div className="flex items-center gap-4 rounded-card bg-white p-4 shadow-card ring-1 ring-navy/5 transition hover:-translate-y-0.5 hover:shadow-lg">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${tones[tone]}`} aria-hidden>{icon}</span>
      <div className="min-w-0">
        <div className="text-xs font-semibold uppercase leading-tight tracking-wide text-navy-2/70">{label}</div>
        <div className="text-2xl font-extrabold leading-tight text-navy">{value}</div>
        {hint && <div className="truncate text-xs text-navy-2/70">{hint}</div>}
      </div>
    </div>
  );
}

export function Bar({ value, color = 'bg-brand-green', label }: { value: number | null; color?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className="flex items-center gap-2" role="img" aria-label={label ?? `${v}%`}>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-sky-light"><div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${v}%` }} /></div>
      <span className="w-10 text-right text-xs font-semibold tabular-nums text-navy-2">{value === null ? '—' : `${v}%`}</span>
    </div>
  );
}

export function Ring({ value, size = 96, stroke = 10, color = '#19a862', label }: { value: number | null; size?: number; stroke?: number; color?: string; label?: string }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={label ?? `${v}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e3f2fd" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (c * v) / 100} style={{ transition: 'stroke-dashoffset .6s ease' }} />
      </svg>
      <span className="absolute text-lg font-extrabold text-navy">{value === null ? '—' : `${v}%`}</span>
    </div>
  );
}

export function Empty({ icon = '🗂️', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-sky/60 bg-sky-light/40 px-4 py-8 text-center">
      <div className="text-3xl" aria-hidden>{icon}</div>
      <p className="mt-2 font-semibold text-navy">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-sm text-navy-2/80">{children}</p>}
    </div>
  );
}

export function Alert({ kind, children }: { kind: 'error' | 'ok' | 'info'; children: ReactNode }) {
  const c = kind === 'error' ? 'bg-rose-50 text-rose-800 ring-rose-200' : kind === 'ok' ? 'bg-green-50 text-green-800 ring-green-200' : 'bg-sky-light text-navy ring-sky/40';
  return <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-sm font-medium ring-1 ${c}`}>{children}</div>;
}

export function Badge({ children, tone = 'sky' }: { children: ReactNode; tone?: 'sky' | 'green' | 'amber' | 'rose' | 'slate' }) {
  const t = { sky: 'bg-sky-light text-navy-2', green: 'bg-green-100 text-green-800', amber: 'bg-amber-100 text-amber-800', rose: 'bg-rose-100 text-rose-800', slate: 'bg-slate-100 text-slate-700' }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${t}`}>{children}</span>;
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (<div className="mb-6"><h1 className="text-2xl font-extrabold text-navy sm:text-3xl">{title}</h1>{subtitle && <p className="mt-1 text-navy-2/80">{subtitle}</p>}</div>);
}
