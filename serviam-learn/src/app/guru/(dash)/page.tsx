import Link from 'next/link';
import AppShell from '@/components/app-shell';
import Flash from '@/components/flash';
import { Avatar, Badge, Bar, Card, Empty, PageTitle, Stat, fmtNum } from '@/components/ui';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadTeacherDashboard } from '@/lib/data/teacher';

export const metadata = { title: 'Dashboard Guru — Serviam Learn' };
export const dynamic = 'force-dynamic';

export default async function TeacherDashboardPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const profile = await requireProfile('teacher');
  const { summary: s, classes, rows } = await loadTeacherDashboard(await createClient());

  return (
    <AppShell profile={profile}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle title={`Halo, ${profile.full_name}`} subtitle="Ringkasan kelas, kehadiran, dan perkembangan belajar siswa Anda." />
        <div className="flex flex-wrap gap-2">
          <Link href="/guru/analitik" className="rounded-xl bg-navy px-4 py-2 text-sm font-bold text-white shadow transition hover:bg-navy-2">📈 Analitik</Link>
          <Link href="/belajar" className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-navy ring-1 ring-navy/10 transition hover:bg-sky-light">👁️ Pratinjau Belajar</Link>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Stat icon="🏫" tone="navy" label="Kelas dikelola" value={s.classes} hint={`${s.activeClasses} aktif`} />
        <Stat icon="🧑‍🎓" tone="sky" label="Siswa terdaftar" value={s.students} hint="di semua kelas Anda" />
        <Stat icon="🗓️" tone="green" label="Rata-rata kehadiran" value={s.avgAttendance === null ? '—' : `${s.avgAttendance}%`} hint={s.avgAttendance === null ? 'Belum ada presensi' : 'status hadir'} />
        <Stat icon="🎯" tone="amber" label="Rata-rata nilai kuis" value={fmtNum(s.avgQuiz)} hint="kuis yang sudah dikerjakan" />
        <Stat icon="✅" tone="green" label="Tugas selesai dinilai" value={s.gradedSubmissions} hint={`${s.assignments} tugas dibuat`} />
        <Stat icon="⏳" tone="rose" label="Menunggu penilaian" value={s.pendingGrading} hint="pengumpulan belum dinilai" />
      </div>

      <Card title="Kelas saya" className="mt-6">
        {classes.filter((c) => !c.archived).length === 0 ? <Empty icon="🏫" title="Belum ada kelas. Buat kelas pertamamu">Gunakan tombol “+ Buat kelas” di pojok kanan atas.</Empty> : (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">{classes.filter((c) => !c.archived).map((c) => <ClassCard key={c.id} c={c} />)}</ul>)}
      </Card>
      {classes.some((c) => c.archived) && (
        <Card title="Kelas diarsipkan" className="mt-6">
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">{classes.filter((c) => c.archived).map((c) => <ClassCard key={c.id} c={c} />)}</ul>
          <p className="mt-3 text-xs text-navy-2/70">Buka kelas → Pengaturan untuk mengaktifkannya kembali.</p>
        </Card>)}

      <Card title="Siswa" className="mt-6">
        {rows.length === 0 ? <Empty icon="🧑‍🎓" title="Belum ada siswa">Siswa yang bergabung dengan kelas Anda akan tampil di sini.</Empty> : (<>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead><tr className="border-b border-navy/10 text-xs uppercase tracking-wide text-navy-2/70">
                <th className="py-2 pr-3">Siswa</th><th className="py-2 pr-3">Kelas</th><th className="py-2 pr-3">Kehadiran</th><th className="w-44 py-2 pr-3">Progres belajar</th><th className="py-2 pr-3">Kuis</th><th className="py-2">Tugas</th></tr></thead>
              <tbody className="divide-y divide-navy/5">{rows.map((r) => (
                <tr key={`${r.classId}-${r.studentId}`} className="transition hover:bg-sky-light/40">
                  <td className="py-3 pr-3"><Link href={`/guru/siswa/${r.studentId}`} className="flex items-center gap-3 font-semibold text-navy hover:underline">
                    <Avatar name={r.name} size={34} tone="sky" /><span><span className="block">{r.name}</span><span className="block text-xs font-normal text-navy-2/70">{r.email}</span></span></Link></td>
                  <td className="py-3 pr-3 text-navy-2">{r.className}</td>
                  <td className="py-3 pr-3 font-semibold text-navy">{r.attendance === null ? '—' : `${r.attendance}%`}</td>
                  <td className="py-3 pr-3"><Bar value={r.progress} /></td>
                  <td className="py-3 pr-3 font-semibold text-navy">{r.quizFinished ? fmtNum(r.quiz) : '—'}</td>
                  <td className="py-3">{r.assignmentsTotal === 0 ? <span className="text-navy-2/60">—</span> : <Badge tone={r.submitted === r.assignmentsTotal ? 'green' : 'amber'}>{r.submitted}/{r.assignmentsTotal}</Badge>}</td></tr>))}</tbody>
            </table></div>
          <ul className="space-y-3 md:hidden">{rows.map((r) => (
            <li key={`${r.classId}-${r.studentId}`}><Link href={`/guru/siswa/${r.studentId}`} className="block rounded-2xl bg-white p-4 ring-1 ring-navy/10 active:bg-sky-light/50">
              <div className="flex items-center gap-3"><Avatar name={r.name} size={38} tone="sky" /><div className="min-w-0"><div className="truncate font-bold text-navy">{r.name}</div><div className="truncate text-xs text-navy-2/70">{r.className}</div></div></div>
              <div className="mt-3"><Bar value={r.progress} /></div>
              <div className="mt-2 flex justify-between text-xs text-navy-2/80"><span>Hadir {r.attendance === null ? '—' : `${r.attendance}%`}</span><span>Kuis {r.quizFinished ? fmtNum(r.quiz) : '—'}</span><span>Tugas {r.submitted}/{r.assignmentsTotal}</span></div></Link></li>))}</ul>
        </>)}
      </Card>
    </AppShell>
  );
}

function ClassCard({ c }: { c: { id: string; name: string; subject: string; archived: boolean; code: string; studentCount: number; sessions: number } }) {
  return (
    <li><Link href={`/kelas/${c.id}`} className="block rounded-2xl bg-white p-4 ring-1 ring-navy/10 transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><div className="truncate font-bold text-navy">{c.name}</div><div className="truncate text-sm text-navy-2/80">{c.subject}</div></div>
        {c.archived ? <Badge tone="slate">Diarsipkan</Badge> : <Badge tone="green">Aktif</Badge>}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-navy-2/80">
        <span><b className="text-navy">{c.studentCount}</b> siswa</span><span><b className="text-navy">{c.sessions}</b> sesi presensi</span>
        <span className="ml-auto rounded-lg bg-sky-light px-2.5 py-1 font-mono text-xs font-bold tracking-widest text-navy">Kode {c.code}</span>
      </div></Link></li>
  );
}
