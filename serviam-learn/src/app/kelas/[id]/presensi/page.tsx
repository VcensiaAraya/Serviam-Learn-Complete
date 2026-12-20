import Link from 'next/link';
import BarChart from '@/components/bar-chart';
import Flash from '@/components/flash';
import { Badge, Bar, Card, Empty, Ring, Stat, fmtDate, fmtDateTime } from '@/components/ui';
import { getClassPage } from '@/lib/class-context';
import { loadStudentAttendance, loadTeacherAttendance } from '@/lib/data/classroom';

export const metadata = { title: 'Presensi — Serviam Learn' };
export const dynamic = 'force-dynamic';
const input = 'w-full rounded-xl border border-navy/15 bg-white px-3 py-2.5 text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30 disabled:bg-slate-50';
const TONE = { hadir: 'green', izin: 'sky', sakit: 'amber', alpa: 'rose' } as const;
const LABEL = { hadir: 'Hadir', izin: 'Izin', sakit: 'Sakit', alpa: 'Alpa' } as const;
const dayLabel = (d: string) => fmtDate(`${d}T12:00:00Z`);
const todayJakarta = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());

export default async function AttendancePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string; dari?: string; sampai?: string }> }) {
  const [{ id }, sp] = [await params, await searchParams];
  const { sb, profile, cls } = await getClassPage(id);

  if (cls.role === 'student') {
    const a = await loadStudentAttendance(sb, id, profile.id);
    return (
      <>
        <Flash ok={sp.ok} error={sp.error} />
        {a.open.map((s) => (
          <div key={s.id} className="mb-4 flex flex-col gap-3 rounded-card bg-gradient-to-r from-brand-green to-emerald-500 p-5 text-white shadow-card sm:flex-row sm:items-center sm:justify-between">
            <div><div className="text-xs font-bold uppercase tracking-widest text-white/80">Presensi dibuka</div><div className="text-xl font-extrabold">{s.title}</div><div className="text-sm text-white/90">{dayLabel(s.date)}</div></div>
            <form method="post" action={`/kelas/${id}/presensi/${s.id}/aksi`}><input type="hidden" name="action" value="checkin" />
              <button type="submit" className="w-full rounded-xl bg-white px-6 py-3 font-extrabold text-navy shadow transition hover:bg-sky-light sm:w-auto">✋ Hadir sekarang</button></form>
          </div>))}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card title="Kehadiranku" className="lg:col-span-1">
            {a.tally.total === 0 ? <Empty icon="🗓️" title="Belum ada catatan presensi">Presensi akan muncul setelah gurumu membuka sesi.</Empty> : (
              <div className="flex flex-col items-center gap-4"><Ring value={a.tally.percent} size={120} label={`Kehadiran ${a.tally.percent}%`} />
                <div className="grid w-full grid-cols-2 gap-2">{(['hadir', 'izin', 'sakit', 'alpa'] as const).map((k) => (
                  <div key={k} className="rounded-xl bg-sky-light/50 p-2 text-center"><div className="text-xl font-extrabold text-navy">{a.tally[k]}</div><Badge tone={TONE[k]}>{LABEL[k]}</Badge></div>))}</div>
                <p className="text-xs text-navy-2/70">{a.tally.hadir} hadir dari {a.tally.total} sesi tercatat</p></div>)}
          </Card>
          <Card title="Riwayat presensi" className="lg:col-span-2">
            {a.history.length === 0 ? <Empty icon="🗂️" title="Belum ada riwayat" /> : (
              <ul className="divide-y divide-navy/5">{a.history.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><div className="truncate font-semibold text-navy">{h.title}</div>
                  <div className="truncate text-xs text-navy-2/70">{dayLabel(h.date)}{h.checkedIn ? ` · check-in ${fmtDateTime(h.checkedIn)}` : ''}</div></div>
                  <Badge tone={TONE[h.status]}>{LABEL[h.status]}</Badge></li>))}</ul>)}
          </Card>
        </div>
      </>
    );
  }

  const t = await loadTeacherAttendance(sb, id, { from: sp.dari, to: sp.sampai });
  const chart = [...t.sessions].reverse().slice(-12).map((s) => ({ label: s.date.slice(5).replace('-', '/'), value: s.percent }));
  const L = t.latest;
  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat icon="🧑‍🎓" tone="navy" label="Total siswa" value={t.members.length} hint={L ? `sesi terbaru: ${L.title}` : 'belum ada sesi'} />
        <Stat icon="✅" tone="green" label="Hadir" value={L ? L.hadir : '—'} hint="sesi terbaru" />
        <Stat icon="📝" tone="sky" label="Izin / Sakit" value={L ? `${L.izin} / ${L.sakit}` : '—'} hint="sesi terbaru" />
        <Stat icon="❌" tone="rose" label="Alpa" value={L ? L.alpa : '—'} hint={L && L.belum ? `${L.belum} belum presensi` : 'sesi terbaru'} />
        <Stat icon="📈" tone="amber" label="Persentase hadir" value={L?.percent == null ? '—' : `${L.percent}%`} hint="sesi terbaru" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="Tren kehadiran" className="lg:col-span-2">
          {chart.length === 0 ? <Empty icon="📊" title="Belum ada data">Grafik muncul setelah ada sesi presensi.</Empty> : <BarChart data={chart} label="Persentase hadir per sesi" />}
        </Card>
        <Card title="Buat sesi presensi">
          <form method="post" action={`/kelas/${id}/presensi/buat`} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Judul sesi</span><input name="title" required maxLength={120} placeholder="mis. Pertemuan 1" disabled={cls.archived} className={input} /></label>
            <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Tanggal</span><input name="date" type="date" required defaultValue={todayJakarta()} disabled={cls.archived} className={input} /></label>
            <label className="flex items-center gap-2 text-sm font-semibold text-navy"><input type="checkbox" name="open" defaultChecked disabled={cls.archived} className="h-4 w-4 accent-[#19a862]" /> Buka presensi sekarang</label>
            <button type="submit" disabled={cls.archived} className="w-full rounded-xl bg-brand-green px-4 py-2.5 font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">Buat sesi</button>
            {cls.archived && <p className="text-xs text-amber-700">Kelas diarsipkan (hanya-baca).</p>}
          </form>
        </Card>
      </div>

      <Card title="Riwayat sesi" className="mt-6" action={
        <form method="get" className="flex flex-wrap items-end gap-2 text-xs">
          <label className="text-navy-2">Dari<input type="date" name="dari" defaultValue={t.filter.from} className="mt-1 block rounded-lg border border-navy/15 px-2 py-1.5" /></label>
          <label className="text-navy-2">Sampai<input type="date" name="sampai" defaultValue={t.filter.to} className="mt-1 block rounded-lg border border-navy/15 px-2 py-1.5" /></label>
          <button className="rounded-lg bg-navy px-3 py-2 font-bold text-white">Filter</button>
          {(t.filter.from || t.filter.to) && <Link href={`/kelas/${id}/presensi`} className="px-2 py-2 font-bold text-navy-2 underline">Reset</Link>}</form>}>
        {t.sessions.length === 0 ? <Empty icon="🗓️" title={t.filter.from || t.filter.to ? 'Tidak ada sesi pada rentang ini' : 'Belum ada sesi presensi'}>{cls.archived ? '' : 'Buat sesi pertama di formulir di atas.'}</Empty> : (
          <ul className="divide-y divide-navy/5">{t.sessions.map((s) => (
            <li key={s.id}><Link href={`/kelas/${id}/presensi/${s.id}`} className="flex items-center justify-between gap-3 py-3 transition hover:bg-sky-light/40 sm:px-2">
              <div className="min-w-0"><div className="truncate font-semibold text-navy">{s.title}</div><div className="text-xs text-navy-2/70">{dayLabel(s.date)} · {s.hadir}/{s.total} hadir</div></div>
              <div className="flex items-center gap-3"><span className="hidden w-32 sm:block"><Bar value={s.percent} /></span><Badge tone={s.isOpen ? 'green' : 'slate'}>{s.isOpen ? 'Dibuka' : s.closedAt ? 'Ditutup' : 'Belum dibuka'}</Badge></div></Link></li>))}</ul>)}
      </Card>

      <Card title="Rekap per siswa" className="mt-6">
        {t.perStudent.length === 0 ? <Empty icon="🧑‍🎓" title="Belum ada siswa" /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><thead><tr className="border-b border-navy/10 text-xs uppercase tracking-wide text-navy-2/70"><th className="py-2 pr-3">Siswa</th><th className="py-2 pr-3">Hadir / sesi terhitung</th><th className="w-48 py-2">Persentase</th></tr></thead>
            <tbody className="divide-y divide-navy/5">{t.perStudent.map((p) => (<tr key={p.member.id}><td className="py-2.5 pr-3"><div className="font-semibold text-navy">{p.member.name}</div><div className="text-xs text-navy-2/70">{p.member.email}</div></td>
              <td className="py-2.5 pr-3 font-semibold text-navy">{p.hadir}/{p.sessions}</td><td className="py-2.5"><Bar value={p.percent} /></td></tr>))}</tbody></table></div>)}
      </Card>
    </>
  );
}
