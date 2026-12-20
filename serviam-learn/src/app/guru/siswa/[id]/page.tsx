import Link from 'next/link';
import { notFound } from 'next/navigation';
import AppShell from '@/components/app-shell';
import { Avatar, Badge, Card, Empty, Ring, fmtDate, fmtDateTime, fmtNum } from '@/components/ui';
import { KARYA_QUESTIONS } from '@/content/generated/karya-questions';
import { CHECKS, MOODS, REFLECTION_PROMPTS, SECTIONS } from '@/content/reflection';
import { requireProfile } from '@/lib/auth';
import { loadStudentDetail } from '@/lib/data/teacher';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Perkembangan Siswa — Serviam Learn' };
export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS: Record<string, 'green' | 'sky' | 'amber' | 'rose' | 'slate'> = { hadir: 'green', izin: 'sky', sakit: 'amber', alpa: 'rose', belum: 'slate' };
const OPT_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

export default async function StudentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireProfile('teacher');
  if (!UUID.test(id)) notFound();
  const d = await loadStudentDetail(await createClient(), id);
  if (!d) notFound(); // not a student of one of this teacher's classes (also enforced by RLS)

  const attended = d.attendance.filter((a) => a.status === 'hadir').length;
  const recorded = d.attendance.filter((a) => a.status !== 'belum').length;
  const progress = Math.round((d.progressDone.length / SECTIONS.length) * 100);
  const r = d.reflection;
  const correctCount = d.karyaReview.filter((x) => x.chosen !== null && x.chosen === x.correctOption).length;

  return (
    <AppShell profile={profile}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/guru" className="text-sm font-semibold text-navy-2 hover:underline">← Kembali ke dashboard</Link>
        <Link href="/guru/analitik" className="text-sm font-semibold text-navy-2 hover:underline">Lihat Analitik →</Link>
      </div>

      <section className="mt-3 flex flex-col gap-5 rounded-card bg-white p-5 shadow-card ring-1 ring-navy/5 sm:flex-row sm:items-center">
        <Avatar name={d.profile.full_name} size={72} tone="navy" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-extrabold text-navy">{d.profile.full_name}</h1>
          <p className="text-navy-2/80">{d.profile.email}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {d.classes.map((c) => (
              <Link key={c.id} href={`/kelas/${c.id}`}><Badge>{c.name}</Badge></Link>
            ))}
          </div>
        </div>
        <Ring value={progress} size={92} label={`Progres ${progress}%`} />
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Progres belajar Karya Ilmiah">
          <ul className="space-y-2">
            {SECTIONS.map((s) => {
              const ok = d.progressDone.includes(s.key);
              return (
                <li key={s.key} className="flex items-center justify-between rounded-xl bg-sky-light/40 px-3 py-2">
                  <span>{s.icon} {s.label}</span>
                  <Badge tone={ok ? 'green' : 'slate'}>{ok ? '✓ Selesai' : 'Belum'}</Badge>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-white p-3 ring-1 ring-navy/10">
            <span className="font-semibold text-navy">Kuis Karya Ilmiah</span>
            {d.karya?.finished ? <Badge tone="green">Selesai · nilai {fmtNum(d.karya.score)}</Badge> : <Badge tone="slate">Belum diselesaikan</Badge>}
          </div>
        </Card>

        <Card title="Refleksi siswa" action={<Badge tone="slate">Hanya-baca</Badge>}>
          {!r || !r.saved_at ? (
            <Empty icon="🌱" title="Belum ada refleksi">Siswa belum menyimpan refleksi.</Empty>
          ) : (
            <div className="space-y-4 text-sm">
              <div>
                <div className="font-semibold text-navy">Perasaan setelah belajar</div>
                <div className="mt-1">{r.mood !== null && MOODS[r.mood] ? `${MOODS[r.mood]![0]} ${MOODS[r.mood]![1]}` : '—'}</div>
              </div>
              <div>
                <div className="font-semibold text-navy">Aku sudah bisa…</div>
                <ul className="mt-1 space-y-1">
                  {CHECKS.map((c, i) => <li key={c} className={r.checks?.[i] ? 'text-navy' : 'text-navy-2/50'}>{r.checks?.[i] ? '☑' : '☐'} {c}</li>)}
                </ul>
              </div>
              {REFLECTION_PROMPTS.map((q, i) => (
                <div key={q}>
                  <div className="font-semibold text-navy">{q}</div>
                  <p className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-sky-light/40 p-3 text-navy-2">{r.answers?.[i]?.trim() ? r.answers[i] : '—'}</p>
                </div>
              ))}
              <p className="text-xs text-navy-2/60">Disimpan {fmtDateTime(r.saved_at)}</p>
            </div>
          )}
        </Card>

        <Card title="Riwayat presensi">
          {d.attendance.length === 0 ? (
            <Empty icon="🗓️" title="Belum ada sesi presensi" />
          ) : (
            <>
              <p className="mb-3 text-sm text-navy-2/80">Hadir {attended} dari {recorded} sesi tercatat.</p>
              <ul className="divide-y divide-navy/5">
                {d.attendance.map((a, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-navy">{a.title}</div>
                      <div className="truncate text-xs text-navy-2/70">{a.className} · {fmtDate(a.date)}{a.checkedIn ? ` · check-in ${fmtDateTime(a.checkedIn)}` : ''}</div>
                    </div>
                    <Badge tone={STATUS[a.status] ?? 'slate'}>{a.status === 'belum' ? 'Belum' : a.status[0]!.toUpperCase() + a.status.slice(1)}</Badge>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card title="Tugas & kuis kelas">
          {d.assignments.length === 0 && d.quizzes.length === 0 ? (
            <Empty icon="📝" title="Belum ada tugas atau kuis" />
          ) : (
            <>
              {d.assignments.length > 0 && (
                <ul className="divide-y divide-navy/5">
                  {d.assignments.map((a) => (
                    <li key={a.id} className="py-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <Link href={`/kelas/${a.classId}/tugas/${a.id}`} className="truncate font-semibold text-navy hover:underline">{a.title}</Link>
                          <div className="truncate text-xs text-navy-2/70">{a.className} · tenggat {fmtDate(a.deadline)}</div>
                        </div>
                        {a.score !== null ? <Badge tone="green">{fmtNum(a.score)}/{a.max}</Badge>
                          : a.submittedAt ? <Badge tone={a.late ? 'rose' : 'amber'}>{a.late ? 'Terlambat' : 'Dikumpulkan'}</Badge>
                            : <Badge tone="slate">Belum</Badge>}
                      </div>
                      {a.comment && <p className="mt-1 text-xs italic text-navy-2/80">“{a.comment}”</p>}
                    </li>
                  ))}
                </ul>
              )}

              {d.quizzes.length > 0 && (
                <div className="mt-4 border-t border-navy/5 pt-3">
                  <div className="mb-2 text-sm font-semibold text-navy">Kuis kelas</div>
                  <ul className="space-y-2">
                    {d.quizzes.map((q) => (
                      <li key={`${q.id}-${q.at}`} className="flex items-center justify-between gap-3 rounded-xl bg-sky-light/40 px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <Link href={`/kelas/${q.classId}/kuis/${q.id}?siswa=${d.profile.id}`} className="truncate font-semibold text-navy hover:underline">{q.title}</Link>
                          <div className="text-xs text-navy-2/70">{q.className} · {fmtDateTime(q.at)}</div>
                        </div>
                        <Badge tone={q.score >= 75 ? 'green' : 'amber'}>{fmtNum(q.score)}/100</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </Card>
      </div>

      {/* Individual Student Original Karya Ilmiah Quiz-Answer Review */}
      <Card
        title="Review jawaban Kuis Karya Ilmiah (15 soal)"
        className="mt-6"
        action={d.karya?.finished ? <Badge tone="green">{correctCount}/15 benar · nilai {fmtNum(d.karya.score)}</Badge> : <Badge tone="slate">Belum selesai</Badge>}
      >
        {!d.karya?.finished || d.karyaReview.length === 0 ? (
          <Empty icon="🏆" title="Belum ada hasil kuis Karya Ilmiah">
            Rincian jawaban 15 soal akan tampil di sini setelah siswa menyelesaikan kuis Karya Ilmiah.
          </Empty>
        ) : (
          <details className="group" open>
            <summary className="mb-4 cursor-pointer text-sm font-bold text-navy-2 hover:text-navy">
              Tampilkan / sembunyikan rincian 15 jawaban ({correctCount} benar, {15 - correctCount} salah)
            </summary>
            <ol className="space-y-3">
              {d.karyaReview.map((row) => {
                const meta = KARYA_QUESTIONS[row.questionNo - 1];
                const isRight = row.chosen !== null && row.chosen === row.correctOption;
                const chosenText = row.chosen !== null && meta?.options[row.chosen] ? `${OPT_LETTERS[row.chosen]}. ${meta.options[row.chosen]}` : 'Tidak dijawab';
                const correctText = meta?.options[row.correctOption] ? `${OPT_LETTERS[row.correctOption]}. ${meta.options[row.correctOption]}` : String(row.correctOption);
                return (
                  <li key={row.questionNo} className="rounded-2xl bg-brand-bg p-4 text-sm ring-1 ring-navy/5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="font-bold text-navy">{row.questionNo}. {meta?.question ?? `Soal ${row.questionNo}`}</div>
                      <Badge tone={isRight ? 'green' : 'rose'}>{isRight ? '✓ Benar' : '✕ Salah'}</Badge>
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-navy-2/90">
                      <div>Jawaban siswa: <b className={isRight ? 'text-green-700' : 'text-rose-700'}>{chosenText}</b></div>
                      {!isRight && <div>Kunci jawaban: <b className="text-green-800">{correctText}</b></div>}
                      {row.explanation && <p className="mt-1.5 rounded-lg bg-white px-3 py-2 text-navy-2 ring-1 ring-navy/5"><b>Pembahasan:</b> {row.explanation}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </details>
        )}
      </Card>
    </AppShell>
  );
}
