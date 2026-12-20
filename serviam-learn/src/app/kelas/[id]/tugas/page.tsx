import Link from 'next/link';
import Flash from '@/components/flash';
import { AttachmentToggle } from '@/components/lms-forms';
import { Alert, Badge, Card, Empty, fmtDateTime, fmtNum } from '@/components/ui';
import { getClassPage } from '@/lib/class-context';
import { loadAssignments } from '@/lib/data/lms';

export const metadata = { title: 'Tugas — Serviam Learn' };
export const dynamic = 'force-dynamic';

const input = 'w-full rounded-xl border border-navy/15 bg-white px-3.5 py-2.5 text-sm text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30 disabled:bg-slate-50';

function defaultDeadlineJakarta(): string {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d);
  return parts.replace(' ', 'T');
}

export default async function AssignmentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const [{ id }, sp] = [await params, await searchParams];
  const { sb, profile, cls } = await getClassPage(id);
  const teacher = cls.role === 'teacher';
  const { topics, assignments } = await loadAssignments(sb, id, cls.role, profile.id);
  const now = Date.now();

  return (
    <div className="space-y-6">
      <Flash ok={sp.ok} error={sp.error} />
      {cls.archived && <Alert kind="info">Kelas diarsipkan (hanya-baca). Tugas dan pengumpulan tetap dapat dilihat.</Alert>}

      {teacher && !cls.archived && (
        <Card title="Buat tugas baru">
          <form method="post" action={`/kelas/${id}/tugas/buat`} encType="multipart/form-data" className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-navy">Judul tugas</span>
                <input name="title" required maxLength={150} placeholder="mis. Menyusun Rumusan Masalah" className={input} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-navy">Topik <span className="font-normal text-navy-2/60">(opsional)</span></span>
                <select name="topic_id" defaultValue="" className={input}>
                  <option value="">— Tanpa topik —</option>
                  {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-navy">Instruksi tugas</span>
              <textarea name="instructions" required rows={3} maxLength={5000} placeholder="Tuliskan petunjuk pengerjaan dan kriteria penilaian…" className={input} />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-navy">Tenggat waktu (WIB)</span>
                <input name="deadline" type="datetime-local" required defaultValue={defaultDeadlineJakarta()} className={input} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-navy">Poin maksimal</span>
                <input name="max_points" type="number" min={1} max={1000} step="any" required defaultValue={100} className={input} />
              </label>
            </div>

            <div>
              <div className="mb-1.5 text-sm font-semibold text-navy">Lampiran pendukung <span className="font-normal text-navy-2/60">(opsional)</span></div>
              <AttachmentToggle fileHint="Format dokumen/gambar/arsip, maksimal 10 MB." linkPlaceholder="https://... (tautan dokumen atau referensi)" />
            </div>

            <div className="flex justify-end">
              <button type="submit" className="rounded-xl bg-brand-green px-5 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110">
                + Buat tugas
              </button>
            </div>
          </form>
        </Card>
      )}

      <Card title={`Daftar tugas (${assignments.length})`}>
        {assignments.length === 0 ? (
          <Empty icon="📝" title="Belum ada tugas">
            {teacher ? 'Buat tugas pertama menggunakan formulir di atas.' : 'Gurumu belum memberikan tugas untuk kelas ini.'}
          </Empty>
        ) : (
          <ul className="divide-y divide-navy/5">
            {assignments.map((a) => {
              const pastDue = +new Date(a.deadline) < now;
              const sub = a.mySubmission;
              return (
                <li key={a.id}>
                  <Link href={`/kelas/${id}/tugas/${a.id}`} className="flex flex-col gap-3 py-4 transition hover:bg-sky-light/30 sm:flex-row sm:items-center sm:justify-between sm:px-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-base font-bold text-navy">{a.title}</span>
                        {a.topicName && <Badge tone="sky">{a.topicName}</Badge>}
                        {a.status === 'closed' && <Badge tone="slate">Ditutup</Badge>}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-navy-2/70">
                        <span>⏰ Tenggat: <b className={pastDue ? 'text-rose-700' : 'text-navy'}>{fmtDateTime(a.deadline)}</b></span>
                        <span>🎯 Poin maks: {a.maxPoints}</span>
                        {teacher && (
                          <span>
                            📥 <b className="text-navy">{a.submittedCount} dari {a.totalStudents}</b> sudah mengumpulkan
                            {a.gradedCount > 0 ? ` · ${a.gradedCount} dinilai` : ''}
                            {a.lateCount > 0 ? ` · ${a.lateCount} terlambat` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {teacher ? (
                        <Badge tone={a.submittedCount > a.gradedCount ? 'amber' : 'green'}>
                          {a.submittedCount > a.gradedCount ? `${a.submittedCount - a.gradedCount} perlu dinilai` : 'Buka detail →'}
                        </Badge>
                      ) : sub?.gradedAt && sub.score !== null ? (
                        <Badge tone="green">Dinilai ({fmtNum(sub.score)}/{a.maxPoints})</Badge>
                      ) : sub ? (
                        <Badge tone={sub.isLate ? 'rose' : 'sky'}>{sub.isLate ? 'Terlambat' : 'Dikumpulkan'}</Badge>
                      ) : (
                        <Badge tone={pastDue ? 'rose' : 'amber'}>{pastDue ? 'Belum dikumpulkan · Lewat tenggat' : 'Belum dikumpulkan'}</Badge>
                      )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
