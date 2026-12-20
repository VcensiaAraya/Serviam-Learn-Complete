import Link from 'next/link';
import { notFound } from 'next/navigation';
import Flash from '@/components/flash';
import { Badge, Card, Stat, fmtDate, fmtDateTime } from '@/components/ui';
import { ConfirmButton } from '@/components/client-bits';
import { getClassPage } from '@/lib/class-context';
import { UUID } from '@/lib/actions';
import { loadSessionDetail } from '@/lib/data/classroom';

export const metadata = { title: 'Sesi Presensi — Serviam Learn' };
export const dynamic = 'force-dynamic';
const TONE = { hadir: 'green', izin: 'sky', sakit: 'amber', alpa: 'rose', belum: 'slate' } as const;
const LABEL = { hadir: 'Hadir', izin: 'Izin', sakit: 'Sakit', alpa: 'Alpa', belum: 'Belum presensi' } as const;
const time = (iso: string | null) => (iso ? new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(iso)) : '-');

export default async function SessionPage({ params, searchParams }: { params: Promise<{ id: string; sid: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [{ id, sid }, sp] = [await params, await searchParams];
  const { sb, cls } = await getClassPage(id);
  if (cls.role !== 'teacher' || !UUID.test(sid)) notFound();
  const d = await loadSessionDetail(sb, id, sid);
  if (!d) notFound();
  const { session: s, rows, tally: t } = d;
  const act = `/kelas/${id}/presensi/${sid}/aksi`;
  return (
    <>
      <Link href={`/kelas/${id}/presensi`} className="text-sm font-semibold text-navy-2 hover:underline">← Semua sesi</Link>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="mt-3 flex flex-col gap-4 rounded-card bg-white p-5 shadow-card ring-1 ring-navy/5 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="text-xl font-extrabold text-navy">{s.title}</h2><p className="text-sm text-navy-2/80">{fmtDate(`${s.date}T12:00:00Z`)}
          {s.openedAt ? ` · dibuka ${fmtDateTime(s.openedAt)}` : ''}{s.closedAt && !s.isOpen ? ` · ditutup ${fmtDateTime(s.closedAt)}` : ''}</p>
          <div className="mt-2"><Badge tone={s.isOpen ? 'green' : 'slate'}>{s.isOpen ? 'Presensi dibuka' : s.closedAt ? 'Presensi ditutup' : 'Belum dibuka'}</Badge></div></div>
        <div className="flex gap-2">
          {!s.isOpen && <form method="post" action={act}><input type="hidden" name="action" value="buka" />
            <button disabled={cls.archived} className="rounded-xl bg-brand-green px-5 py-2.5 font-bold text-white transition hover:brightness-110 disabled:opacity-50">{s.closedAt ? 'Buka kembali' : 'Buka presensi'}</button></form>}
          {s.isOpen && <form method="post" action={act}><input type="hidden" name="action" value="tutup" />
            <ConfirmButton disabled={cls.archived} message="Tutup presensi? Siswa yang belum presensi akan ditandai Alpa." className="rounded-xl bg-navy px-5 py-2.5 font-bold text-white transition hover:bg-navy-2 disabled:opacity-50">Tutup presensi</ConfirmButton></form>}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat icon="🧑‍🎓" tone="navy" label="Peserta sesi" value={t.total} hint={s.isOpen ? 'semua siswa aktif' : 'siswa yang tercatat'} />
        <Stat icon="✅" tone="green" label="Hadir" value={t.hadir} />
        <Stat icon="📝" tone="sky" label="Izin / Sakit" value={`${t.izin} / ${t.sakit}`} />
        <Stat icon="❌" tone="rose" label="Alpa" value={t.alpa} hint={t.belum ? `${t.belum} belum presensi` : undefined} />
        <Stat icon="📈" tone="amber" label="Hadir" value={t.percent === null ? '—' : `${t.percent}%`} />
      </div>

      <Card title="Daftar presensi" className="mt-5">
        {rows.length === 0 ? <p className="text-sm text-navy-2/80">Belum ada siswa di kelas ini.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
            <thead><tr className="border-b border-navy/10 text-xs uppercase tracking-wide text-navy-2/70"><th className="w-12 py-2 pr-3">No.</th><th className="py-2 pr-3">Nama siswa</th><th className="py-2 pr-3">Email</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Waktu check-in</th><th className="py-2">Ubah status</th></tr></thead>
            <tbody className="divide-y divide-navy/5">{rows.map((r, i) => (
              <tr key={r.member.id}><td className="py-2.5 pr-3 text-navy-2/70">{i + 1}</td><td className="py-2.5 pr-3 font-semibold text-navy">{r.member.name}</td>
                <td className="py-2.5 pr-3 text-navy-2">{r.member.email}</td><td className="py-2.5 pr-3"><Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge></td>
                <td className="py-2.5 pr-3 tabular-nums text-navy">{time(r.checkedIn)}</td>
                <td className="py-2.5"><form method="post" action={act} className="flex items-center gap-2"><input type="hidden" name="action" value="status" /><input type="hidden" name="student_id" value={r.member.id} />
                  <select name="status" defaultValue={r.status === 'belum' ? 'hadir' : r.status} disabled={cls.archived} aria-label={`Status ${r.member.name}`} className="rounded-lg border border-navy/15 bg-white px-2 py-1.5 text-sm">
                    <option value="hadir">Hadir</option><option value="izin">Izin</option><option value="sakit">Sakit</option><option value="alpa">Alpa</option></select>
                  <button disabled={cls.archived} className="rounded-lg bg-sky-light px-3 py-1.5 text-sm font-bold text-navy transition hover:bg-sky/40 disabled:opacity-50">Simpan</button></form></td></tr>))}</tbody></table></div>)}
      </Card>
    </>
  );
}
