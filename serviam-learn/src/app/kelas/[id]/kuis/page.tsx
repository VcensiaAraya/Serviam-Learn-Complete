import Link from 'next/link';
import Flash from '@/components/flash';
import { Alert, Badge, Card, Empty, fmtDateTime, fmtNum } from '@/components/ui';
import { getClassPage } from '@/lib/class-context';
import { loadQuizzes } from '@/lib/data/lms';

export const metadata = { title: 'Kuis — Serviam Learn' };
export const dynamic = 'force-dynamic';

const input = 'w-full rounded-xl border border-navy/15 bg-white px-3.5 py-2.5 text-sm text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30 disabled:bg-slate-50';

export default async function QuizzesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const [{ id }, sp] = [await params, await searchParams];
  const { sb, profile, cls } = await getClassPage(id);
  const teacher = cls.role === 'teacher';
  const quizzes = await loadQuizzes(sb, id, cls.role, profile.id);
  const now = Date.now();

  return (
    <div className="space-y-6">
      <Flash ok={sp.ok} error={sp.error} />
      {cls.archived && <Alert kind="info">Kelas diarsipkan (hanya-baca). Kuis dan hasilnya tetap dapat dilihat.</Alert>}

      {teacher && !cls.archived && (
        <Card title="Buat kuis baru">
          <form method="post" action={`/kelas/${id}/kuis/buat`} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-navy">Judul kuis</span>
              <input name="title" required maxLength={150} placeholder="mis. Evaluasi Bab 1 — Struktur Karya Ilmiah" className={input} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-navy">Deskripsi <span className="font-normal text-navy-2/60">(opsional)</span></span>
              <textarea name="description" rows={2} maxLength={1000} placeholder="Petunjuk singkat untuk siswa…" className={input} />
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-navy">Tampilkan mulai (WIB) <span className="font-normal text-navy-2/60">(opsional)</span></span>
                <input name="visible_from" type="datetime-local" className={input} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-navy">Batas waktu pengerjaan (WIB) <span className="font-normal text-navy-2/60">(opsional)</span></span>
                <input name="deadline" type="datetime-local" className={input} />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold text-navy">
              <input type="checkbox" name="hidden" className="h-4 w-4 accent-[#0b2559]" />
              Sembunyikan dulu (baru tampil ke siswa setelah Anda klik Tampilkan)
            </label>
            <div className="flex justify-end">
              <button type="submit" className="rounded-xl bg-brand-green px-5 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110">
                + Buat kuis & tambah soal
              </button>
            </div>
          </form>
        </Card>
      )}

      <Card title={`Daftar kuis kelas (${quizzes.length})`}>
        {quizzes.length === 0 ? (
          <Empty icon="🎯" title="Belum ada kuis kelas">
            {teacher ? 'Buat kuis pilihan ganda (opsi A–D) dengan bobot soal menggunakan formulir di atas.' : 'Belum ada kuis yang tersedia di kelas ini.'}
          </Empty>
        ) : (
          <ul className="divide-y divide-navy/5">
            {quizzes.map((q) => {
              const scheduled = !q.hidden && q.visibleFrom && +new Date(q.visibleFrom) > now;
              const expired = !!q.deadline && +new Date(q.deadline) < now;
              return (
                <li key={q.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <Link href={`/kelas/${id}/kuis/${q.id}`} className="min-w-0 flex-1 group">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-base font-bold text-navy group-hover:underline">{q.title}</span>
                      {teacher && (
                        q.hidden ? <Badge tone="slate">Tersembunyi</Badge>
                          : scheduled ? <Badge tone="amber">Dijadwalkan: {fmtDateTime(q.visibleFrom!)}</Badge>
                            : <Badge tone="green">Tampil</Badge>
                      )}
                      {expired && <Badge tone="rose">Batas waktu berakhir</Badge>}
                    </div>
                    {q.description && <p className="mt-1 line-clamp-2 text-xs text-navy-2/80">{q.description}</p>}
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-navy-2/70">
                      {teacher ? (
                        <>
                          <span>📝 {q.questionCount} soal</span>
                          <span>🧑‍🎓 {q.resultCount}/{q.totalStudents} siswa selesai</span>
                          {q.averageScore !== null && <span>📊 Rata-rata: <b className="text-navy">{fmtNum(q.averageScore)}</b></span>}
                        </>
                      ) : (
                        <>
                          <span>Hanya 1 kali pengerjaan</span>
                          {q.deadline && <span>⏰ Batas waktu: {fmtDateTime(q.deadline)}</span>}
                        </>
                      )}
                    </div>
                  </Link>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {teacher ? (
                      <>
                        {!cls.archived && (
                          <form method="post" action={`/kelas/${id}/kuis/${q.id}/edit`}>
                            <input type="hidden" name="action" value={q.hidden || scheduled ? 'show' : 'hide'} />
                            <button type="submit" className="rounded-xl bg-sky-light px-3 py-1.5 text-xs font-bold text-navy hover:bg-sky/40">
                              {q.hidden || scheduled ? 'Tampilkan' : 'Sembunyikan'}
                            </button>
                          </form>
                        )}
                        <Link href={`/kelas/${id}/kuis/${q.id}`} className="rounded-xl bg-navy px-3.5 py-1.5 text-xs font-bold text-white hover:bg-navy-2">
                          Kelola & hasil →
                        </Link>
                      </>
                    ) : q.myResult ? (
                      <Link href={`/kelas/${id}/kuis/${q.id}`} className="rounded-xl bg-green-100 px-3.5 py-1.5 text-xs font-bold text-green-800 hover:bg-green-200">
                        ✓ Selesai ({fmtNum(q.myResult.score)}/100)
                      </Link>
                    ) : (
                      <Link href={`/kelas/${id}/kuis/${q.id}`} className="rounded-xl bg-brand-green px-4 py-2 text-xs font-bold text-white shadow hover:brightness-110">
                        {expired ? 'Lihat info' : 'Kerjakan kuis →'}
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
