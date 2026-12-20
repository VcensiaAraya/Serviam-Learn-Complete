import Link from 'next/link';
import AppShell from '@/components/app-shell';
import Flash from '@/components/flash';
import { Alert, Avatar, Badge, Bar, Card, Empty, PageTitle, Ring, Stat, fmtDate, fmtNum } from '@/components/ui';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadStudentDashboard } from '@/lib/data/student';
import { SECTIONS } from '@/content/reflection';

export const metadata = { title: 'Dashboard Siswa — Serviam Learn' };
export const dynamic = 'force-dynamic';

export default async function StudentDashboardPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const profile = await requireProfile('student');
  const d = await loadStudentDashboard(await createClient(), profile.id);
  const first = profile.full_name.split(' ')[0];

  return (
    <AppShell profile={profile}>
      <Flash ok={sp.ok} error={sp.error} />
      <section className="relative overflow-hidden rounded-card bg-gradient-to-br from-navy via-navy-2 to-[#1f5fbf] p-6 text-white shadow-card sm:p-8">
        <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-sky/25 blur-2xl" aria-hidden />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar name={profile.full_name} size={64} tone="green" />
            <div>
              <h1 className="text-2xl font-extrabold sm:text-3xl">Selamat datang, {first}! 👋</h1>
              <p className="mt-1 text-white/80">{profile.full_name} · {profile.email}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {d.classes.filter((c) => !c.archived).length ? d.classes.filter((c) => !c.archived).map((c) => <span key={c.id} className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{c.name}</span>)
                  : <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Belum tergabung di kelas</span>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4 rounded-2xl bg-white/10 p-4">
            <Ring value={d.progress.percent} size={84} stroke={9} color="#7cc4f5" label={`Progres belajar ${d.progress.percent}%`} />
            <div><div className="text-sm font-semibold text-white/80">Progres belajar</div>
              <div className="text-lg font-extrabold">{d.progress.done.length} dari {d.progress.total} bagian</div></div>
          </div>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon="📚" tone="sky" label="Modul selesai" value={`${d.progress.done.length}/${d.progress.total}`} hint="Karya Ilmiah" />
        <Stat icon="🎯" tone="green" label="Kuis Karya Ilmiah" value={d.karyaQuiz?.finished ? fmtNum(d.karyaQuiz.score) : '—'}
          hint={d.karyaQuiz?.finished ? (d.karyaQuiz.score === null ? 'Selesai' : 'Nilai terakhir') : 'Belum diselesaikan'} />
        <Stat icon="📝" tone="amber" label="Tugas" value={`${d.assignments.submitted}/${d.assignments.total}`} hint={`${d.assignments.graded} sudah dinilai`} />
        <Stat icon="🗓️" tone="rose" label="Presensi" value={d.attendance.percent === null ? '—' : `${d.attendance.percent}%`}
          hint={d.attendance.total ? `${d.attendance.hadir} hadir dari ${d.attendance.total} sesi` : 'Belum ada sesi'} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="Peta belajar Karya Ilmiah" className="lg:col-span-2" action={<Link href="/belajar" className="rounded-full bg-brand-green px-4 py-2 text-sm font-bold text-white shadow transition hover:brightness-110">📚 {d.progress.done.length ? 'Lanjut belajar' : 'Mulai belajar'}</Link>}>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SECTIONS.map((s) => { const done = d.progress.done.includes(s.key);
              return (<li key={s.key} className={`flex items-center gap-3 rounded-2xl p-3 ring-1 ${done ? 'bg-green-50 ring-green-200' : 'bg-white ring-navy/10'}`}>
                <span className="text-2xl" aria-hidden>{s.icon}</span>
                <span className="flex-1 font-semibold text-navy">{s.label}</span>
                <Badge tone={done ? 'green' : 'slate'}>{done ? '✓ Selesai' : 'Belum'}</Badge></li>); })}
          </ul>
          <div className="mt-4"><Bar value={d.progress.percent} label="Progres belajar" /></div>
          <p className="mt-3 text-sm text-navy-2/70">{d.reflectionSaved ? 'Refleksimu sudah tersimpan. 🌱' : 'Refleksi belum disimpan.'}</p>
        </Card>

        <Card title="Nilai & kuis">
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between"><dt className="text-navy-2/80">Rata-rata nilai</dt><dd className="text-xl font-extrabold text-navy">{fmtNum(d.grades.average)}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-2/80">Item dinilai</dt><dd className="font-bold text-navy">{d.grades.items}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-2/80">Kuis tersedia</dt><dd className="font-bold text-navy">{d.quizzes.available}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-2/80">Kuis selesai</dt><dd className="font-bold text-navy">{d.quizzes.completed}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-2/80">Rata-rata kuis</dt><dd className="font-bold text-navy">{fmtNum(d.quizzes.average)}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-navy-2/60">Rata-rata hanya menghitung item yang sudah dinilai.</p>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Kelas saya">
          {d.classes.length === 0 ? (
            <Empty icon="🏫" title="Belum tergabung di kelas manapun">Gabung kelas dengan kode dari gurumu lewat tombol “+ Gabung kelas” di pojok kanan atas.</Empty>
          ) : (
            <ul className="space-y-3">{d.classes.map((c) => (
              <li key={c.id}><Link href={`/kelas/${c.id}`} className="flex items-center gap-4 rounded-2xl bg-sky-light/50 p-4 transition hover:bg-sky-light">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-xl text-white" aria-hidden>📘</span>
                <div className="min-w-0 flex-1"><div className="truncate font-bold text-navy">{c.name}{c.archived && <span className="ml-2 align-middle"><Badge tone="slate">Diarsipkan</Badge></span>}</div>
                  <div className="truncate text-sm text-navy-2/80">{c.subject} · {c.teacherName}</div></div>
                <div className="text-right text-xs text-navy-2/80"><b className="text-base text-navy">{c.studentCount}</b><br />siswa</div></Link></li>))}</ul>
          )}
        </Card>

        <Card title="Tugas mendatang">
          {d.assignments.pending.length === 0 ? (
            <Empty icon="🎉" title="Tidak ada tugas yang menunggu">{d.assignments.total === 0 ? 'Belum ada tugas di kelasmu.' : 'Semua tugas sudah dikumpulkan.'}</Empty>
          ) : (
            <ul className="divide-y divide-navy/5">{d.assignments.pending.map((a) => (
              <li key={a.id}>
                <Link href={`/kelas/${a.classId}/tugas/${a.id}`} className="flex items-center justify-between gap-3 py-3 transition hover:bg-sky-light/40 sm:px-2">
                  <div className="min-w-0"><div className="truncate font-semibold text-navy">{a.title}</div><div className="truncate text-xs text-navy-2/70">{a.className}</div></div>
                  <div className="text-right"><div className="text-xs text-navy-2/80">{fmtDate(a.deadline)}</div>{a.overdue && <Badge tone="rose">Lewat tenggat</Badge>}</div>
                </Link>
              </li>))}</ul>
          )}
        </Card>
      </div>

      <Card title="Presensi" className="mt-6">
        {d.attendance.total === 0 ? <Empty icon="🗓️" title="Belum ada catatan presensi">Presensi muncul setelah gurumu membuka sesi. Check-in dilakukan di tab Presensi pada halaman kelas.</Empty> : (
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <Ring value={d.attendance.percent} size={110} label={`Kehadiran ${d.attendance.percent}%`} />
            <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
              {([['Hadir', d.attendance.hadir, 'green'], ['Izin', d.attendance.izin, 'sky'], ['Sakit', d.attendance.sakit, 'amber'], ['Alpa', d.attendance.alpa, 'rose']] as const).map(([l, n, t]) => (
                <div key={l} className="rounded-2xl bg-sky-light/50 p-3 text-center"><div className="text-2xl font-extrabold text-navy">{n}</div><Badge tone={t}>{l}</Badge></div>))}
            </div>
          </div>)}
      </Card>
      {d.assignments.late > 0 && <div className="mt-6"><Alert kind="info">{d.assignments.late} tugasmu dikumpulkan terlambat.</Alert></div>}
    </AppShell>
  );
}
