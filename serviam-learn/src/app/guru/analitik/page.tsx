import Link from 'next/link';
import AppShell from '@/components/app-shell';
import BarChart from '@/components/bar-chart';
import { Avatar, Badge, Bar, Card, Empty, PageTitle, Stat, fmtNum } from '@/components/ui';
import { requireProfile } from '@/lib/auth';
import { loadTeacherAnalytics } from '@/lib/data/lms';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Analitik Guru — Serviam Learn' };
export const dynamic = 'force-dynamic';

export default async function TeacherAnalyticsPage({ searchParams }: { searchParams: Promise<{ kelas?: string }> }) {
  const sp = await searchParams;
  const profile = await requireProfile('teacher');
  const a = await loadTeacherAnalytics(await createClient(), sp.kelas);
  const maxBucket = Math.max(1, ...a.quizDistribution.map((b) => b.count));

  return (
    <AppShell profile={profile}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Analitik Pembelajaran" subtitle="Gambaran performa kelas, progres belajar Karya Ilmiah, kuis, tugas, dan kehadiran siswa Anda." />
        <Link href="/guru" className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-navy ring-1 ring-navy/10 hover:bg-sky-light">
          ← Dashboard Guru
        </Link>
      </div>

      {/* Class filter pills */}
      {a.classes.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          <Link
            href="/guru/analitik"
            className={`rounded-full px-4 py-2 text-xs font-bold transition ${!a.selectedClassId ? 'bg-navy text-white shadow' : 'bg-white text-navy-2 ring-1 ring-navy/10 hover:bg-sky-light'}`}
          >
            Semua kelas ({a.classes.length})
          </Link>
          {a.classes.map((c) => (
            <Link
              key={c.id}
              href={`/guru/analitik?kelas=${c.id}`}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${a.selectedClassId === c.id ? 'bg-navy text-white shadow' : 'bg-white text-navy-2 ring-1 ring-navy/10 hover:bg-sky-light'}`}
            >
              {c.name}{c.archived ? ' (Arsip)' : ''}
            </Link>
          ))}
        </div>
      )}

      {/* Overview Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Stat icon="🧑‍🎓" tone="navy" label="Siswa aktif" value={a.overview.students} hint={a.selectedClassId ? 'di kelas terpilih' : 'di semua kelas Anda'} />
        <Stat icon="🗓️" tone="green" label="Rata-rata kehadiran" value={a.overview.avgAttendance === null ? '—' : `${a.overview.avgAttendance}%`} hint="status hadir dari sesi tercatat" />
        <Stat icon="📚" tone="sky" label="Rata-rata progres belajar" value={a.overview.avgProgress === null ? '—' : `${Math.round(a.overview.avgProgress)}%`} hint="7 bagian Karya Ilmiah" />
        <Stat icon="🎯" tone="amber" label="Rata-rata nilai kuis" value={fmtNum(a.overview.avgQuizScore)} hint="kuis kelas & Karya Ilmiah" />
        <Stat icon="📝" tone="sky" label="Ketercapaian tugas" value={a.overview.assignmentCompletionRate === null ? '—' : `${a.overview.assignmentCompletionRate}%`} hint="rasio pengumpulan tugas" />
        <Stat icon="🏆" tone="green" label="Rata-rata nilai akademik" value={fmtNum(a.overview.avgGrade)} hint="hanya item yang sudah dinilai" />
      </div>

      {/* Charts Row 1: Attendance Trend + Class Performance Comparison */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Tren kehadiran (sesi terbaru)">
          {a.attendanceTrend.length === 0 ? (
            <Empty icon="🗓️" title="Belum ada data presensi">Grafik tren kehadiran muncul setelah sesi presensi dibuat.</Empty>
          ) : (
            <BarChart data={a.attendanceTrend} label="Persentase kehadiran per sesi" />
          )}
        </Card>

        <Card title="Perbandingan performa antar kelas">
          {a.classComparison.length === 0 ? (
            <Empty icon="🏫" title="Belum ada kelas">Buat kelas untuk membandingkan performa antar kelas.</Empty>
          ) : (
            <div className="space-y-4">
              {a.classComparison.map((c) => (
                <div key={c.classId} className="rounded-2xl bg-brand-bg p-3.5 ring-1 ring-navy/5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Link href={`/kelas/${c.classId}`} className="truncate text-sm font-bold text-navy hover:underline">{c.label}</Link>
                    <span className="text-xs font-semibold text-navy-2/70">Kuis avg: {fmtNum(c.quizAvg)}</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                    <div>
                      <div className="mb-1 text-navy-2/70">Kehadiran</div>
                      <Bar value={c.attendance} color="bg-brand-green" />
                    </div>
                    <div>
                      <div className="mb-1 text-navy-2/70">Progres modul</div>
                      <Bar value={c.progress === null ? null : Math.round(c.progress)} color="bg-sky" />
                    </div>
                    <div>
                      <div className="mb-1 text-navy-2/70">Pengumpulan tugas</div>
                      <Bar value={c.assignmentCompletion} color="bg-navy-2" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Charts Row 2: Learning Progress Breakdown + Quiz Distribution */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Progres 7 bagian Karya Ilmiah">
          {a.overview.students === 0 ? (
            <Empty icon="📚" title="Belum ada siswa" />
          ) : (
            <ul className="space-y-3">
              {a.sectionProgress.map((s) => (
                <li key={s.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-navy">
                    <span>{s.icon} {s.label}</span>
                    <span className="text-navy-2/70">{s.count}/{a.overview.students} siswa</span>
                  </div>
                  <Bar value={s.percent} color="bg-brand-green" label={`${s.label} ${s.percent}%`} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Distribusi nilai kuis">
          {a.quizDistribution.every((b) => b.count === 0) ? (
            <Empty icon="🎯" title="Belum ada nilai kuis">Distribusi nilai muncul setelah siswa menyelesaikan kuis kelas atau kuis Karya Ilmiah.</Empty>
          ) : (
            <ul className="space-y-4">
              {a.quizDistribution.map((b) => {
                const w = Math.round((b.count / maxBucket) * 100);
                return (
                  <li key={b.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold text-navy">
                      <span>{b.label}</span>
                      <span>{b.count} hasil</span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-sky-light">
                      <div className={`h-full rounded-full ${b.tone} transition-all`} style={{ width: `${w}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Assignment Completion Table */}
      <Card title="Penyelesaian tugas" className="mt-6">
        {a.assignmentStats.length === 0 ? (
          <Empty icon="📝" title="Belum ada tugas">Tugas yang dibuat di kelas Anda akan terpantau di sini.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-navy/10 text-xs uppercase tracking-wide text-navy-2/70">
                  <th className="py-2 pr-3">Tugas</th>
                  <th className="py-2 pr-3">Kelas</th>
                  <th className="py-2 pr-3">Dikumpulkan</th>
                  <th className="py-2 pr-3">Dinilai</th>
                  <th className="py-2 pr-3">Terlambat</th>
                  <th className="w-40 py-2">Persentase</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy/5">
                {a.assignmentStats.map((st) => (
                  <tr key={st.id} className="hover:bg-sky-light/30">
                    <td className="py-2.5 pr-3 font-semibold text-navy">
                      <Link href={`/kelas/${st.classId}/tugas/${st.id}`} className="hover:underline">{st.title}</Link>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-navy-2">{st.className}</td>
                    <td className="py-2.5 pr-3 font-semibold text-navy">{st.submitted}/{st.total}</td>
                    <td className="py-2.5 pr-3 text-navy-2">{st.graded}</td>
                    <td className="py-2.5 pr-3">{st.late > 0 ? <Badge tone="rose">{st.late}</Badge> : <span className="text-navy-2/50">0</span>}</td>
                    <td className="py-2.5"><Bar value={st.rate} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Individual Student Performance */}
      <Card title="Performa individu siswa" className="mt-6">
        {a.studentPerformance.length === 0 ? (
          <Empty icon="🧑‍🎓" title="Belum ada siswa aktif" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-navy/10 text-xs uppercase tracking-wide text-navy-2/70">
                  <th className="py-2 pr-3">Siswa</th>
                  <th className="py-2 pr-3">Kehadiran</th>
                  <th className="w-36 py-2 pr-3">Progres Karya</th>
                  <th className="py-2 pr-3">Kuis Karya</th>
                  <th className="py-2 pr-3">Kuis Kelas</th>
                  <th className="py-2 pr-3">Rata Tugas</th>
                  <th className="py-2 pr-3">Rata Nilai</th>
                  <th className="py-2 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy/5">
                {a.studentPerformance.map((s) => (
                  <tr key={s.studentId} className="hover:bg-sky-light/30">
                    <td className="py-2.5 pr-3">
                      <Link href={`/guru/siswa/${s.studentId}`} className="flex items-center gap-2.5 font-semibold text-navy hover:underline">
                        <Avatar name={s.name} size={32} tone="sky" />
                        <div>
                          <div className="truncate">{s.name}</div>
                          <div className="truncate text-xs font-normal text-navy-2/70">{s.classNames.join(', ')}</div>
                        </div>
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-navy">{s.attendance === null ? '—' : `${s.attendance}%`}</td>
                    <td className="py-2.5 pr-3"><Bar value={s.progress} /></td>
                    <td className="py-2.5 pr-3 font-semibold text-navy">{fmtNum(s.karyaScore)}</td>
                    <td className="py-2.5 pr-3 font-semibold text-navy">{fmtNum(s.classQuizAvg)}</td>
                    <td className="py-2.5 pr-3 font-semibold text-navy">{fmtNum(s.assignmentAvg)}</td>
                    <td className="py-2.5 pr-3">
                      {s.overallAvg !== null ? <Badge tone={s.overallAvg >= 75 ? 'green' : 'amber'}>{fmtNum(s.overallAvg)}</Badge> : <span className="text-navy-2/50">—</span>}
                    </td>
                    <td className="py-2.5 text-right">
                      <Link href={`/guru/siswa/${s.studentId}`} className="rounded-lg bg-sky-light px-3 py-1 text-xs font-bold text-navy hover:bg-sky/40">
                        Tinjau →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AppShell>
  );
}
