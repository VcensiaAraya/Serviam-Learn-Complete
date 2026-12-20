'use client';
import { useRef, useState, type ReactNode } from 'react';

export function ConfirmButton({ message, children, className, disabled }: { message: string; children: ReactNode; className?: string; disabled?: boolean }) {
  return <button type="submit" disabled={disabled} className={className} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }}>{children}</button>;
}

export function CopyButton({ text, label = 'Salin' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="rounded-lg bg-sky-light px-3 py-1.5 text-sm font-bold text-navy transition hover:bg-sky/40"
      onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); } catch { window.prompt('Salin kode:', text); } }}>
      {done ? 'Tersalin ✓' : `📋 ${label}`}</button>
  );
}

const input = 'w-full rounded-xl border border-navy/15 bg-white px-4 py-3 text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30';

/** Header "+" modal: teachers create a class, students join with a code. Server validates; errors shown inline. */
export function ClassModal({ mode }: { mode: 'create' | 'join' }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const create = mode === 'create';
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const res = await fetch(create ? '/kelas/buat' : '/kelas/gabung', { method: 'POST', body: new FormData(e.currentTarget), headers: { accept: 'application/json' } });
      const j = await res.json();
      if (j.redirect) { window.location.assign(j.redirect); return; }
      setErr(j.message ?? 'Aksi gagal. Coba lagi.');
    } catch { setErr('Tidak dapat terhubung. Periksa koneksi.'); }
    setBusy(false);
  }
  return (
    <>
      <button type="button" onClick={() => { setErr(''); ref.current?.showModal(); }}
        className="inline-flex items-center gap-2 rounded-full bg-brand-green px-4 py-2 text-sm font-bold text-white shadow transition hover:brightness-110">
        <span aria-hidden className="text-lg leading-none">+</span><span className="hidden sm:inline">{create ? 'Buat kelas' : 'Gabung kelas'}</span><span className="sr-only sm:hidden">{create ? 'Buat kelas' : 'Gabung kelas'}</span></button>
      <dialog ref={ref} aria-labelledby="class-modal-title" className="w-[min(92vw,28rem)] rounded-card p-0 shadow-2xl backdrop:bg-navy/60 backdrop:backdrop-blur-sm">
        <form onSubmit={submit} className="space-y-4 p-6">
          <div className="flex items-start justify-between gap-4"><h2 id="class-modal-title" className="text-xl font-extrabold text-navy">{create ? 'Buat kelas' : 'Gabung kelas'}</h2>
            <button type="button" aria-label="Tutup" onClick={() => ref.current?.close()} className="rounded-lg px-2 text-2xl leading-none text-navy-2 hover:bg-sky-light">×</button></div>
          {err && <div role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200">{err}</div>}
          {create ? (<>
            <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Nama kelas</span><input name="name" required maxLength={100} className={input} /></label>
            <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Mata pelajaran</span><input name="subject" required maxLength={100} className={input} /></label>
            <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Deskripsi <span className="font-normal text-navy-2/60">(opsional)</span></span><textarea name="description" rows={3} maxLength={1000} className={input} /></label>
          </>) : (
            <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Kode kelas</span>
              <input name="code" required minLength={6} maxLength={6} autoComplete="off" autoCapitalize="characters" placeholder="mis. 5J2Z59" className={`${input} font-mono uppercase tracking-[0.3em]`} />
              <span className="mt-1 block text-xs text-navy-2/70">Minta kode 6 karakter dari gurumu.</span></label>)}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => ref.current?.close()} className="rounded-xl px-4 py-2 font-semibold text-navy-2 hover:bg-sky-light">Batal</button>
            <button type="submit" disabled={busy} className="rounded-xl bg-navy px-5 py-2 font-bold text-white transition hover:bg-navy-2 disabled:opacity-60">{busy ? 'Memproses…' : create ? 'Buat kelas' : 'Gabung'}</button></div>
        </form>
      </dialog>
    </>
  );
}
