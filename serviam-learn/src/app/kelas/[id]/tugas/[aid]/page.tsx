import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ConfirmButton } from '@/components/client-bits';
import Flash from '@/components/flash';
import { AttachmentToggle } from '@/components/lms-forms';
import { Alert, Avatar, Badge, Card, Empty, fmtDateTime, fmtNum } from '@/components/ui';
import { UUID } from '@/lib/actions';
import { getClassPage } from '@/lib/class-context';
import { loadAssignmentDetail } from '@/lib/data/lms';
import { fileAccessUrl, fmtBytes } from '@/lib/storage';

export const metadata = { title: 'Detail Tugas — Serviam Learn' };
export const dynamic = 'force-dynamic';

const input = 'w-full rounded-xl border border-navy/15 bg-white px-3.5 py-2.5 text-sm text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30 disabled:bg-slate-50';

function toJakartaInput(iso: string): string {
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  return parts.replace(' ', 'T');
}

export default async function AssignmentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; aid: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const [{ id, aid }, sp] = [await params, await searchParams];
  if (!UUID.test(aid)) notFound();
  const { sb, profile, cls } = await getClassPage(id);
  const detail = await loadAssignmentDetail(sb, id, aid, cls.role, profile.id);
  if (!detail) notFound();

  const { assignment: a, topics, mySubmission: sub, studentRows } = detail;
  const teacher = cls.role === 'teacher';
  const pastDue = +new Date(a.deadline) < Date.now();
  const isLocked = !!sub?.gradedAt;
  const canSubmit = !teacher && !cls.archived && a.status === 'open' && !isLocked;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/kelas/${id}/tugas`} className="text-sm font-semibold text-navy-2 hover:underline">← Kembali ke daftar tugas</Link>
        {teacher && !cls.archived && (
          <div className="flex flex-wrap items-center gap-2">
            <form method="post" action={`/kelas/${id}/tugas/${aid}/edit`}>
              <input type="hidden" name="action" value="status" />
              <input type="hidden" name="status" value={a.status === 'open' ? 'closed' : 'open'} />
              <button type="submit" className="rounded-xl bg-sky-light px-3.5 py-2 text-xs font-bold text-navy hover:bg-sky/40">
                {a.status === 'open' ? '🔒 Tutup pengumpulan' : '🔓 Buka pengumpulan'}
              </button>
            </form>
            <form method="post" action={`/kelas/${id}/tugas/${aid}/edit`}>
              <input type="hidden" name="action" value="delete" />
              <ConfirmButton message={`Hapus tugas "${a.title}" beserta seluruh pengumpulannya?`} className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">
                Hapus tugas
              </ConfirmButton>
            </form>
          </div>
        )}
      </div>

      <Flash ok={sp.ok} error={sp.error} />
      {cls.archived && <Alert kind="info">Kelas diarsipkan (hanya-baca).</Alert>}

      {/* Assignment info */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-words text-xl font-extrabold text-navy">{a.title}</h2>
              {a.topicName && <Badge tone="sky">{a.topicName}</Badge>}
              <Badge tone={a.status === 'open' ? 'green' : 'slate'}>{a.status === 'open' ? 'Aktif' : 'Ditutup'}</Badge>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-navy-2/80">
              <span>⏰ Tenggat: <b className={pastDue ? 'text-rose-700' : 'text-navy'}>{fmtDateTime(a.deadline)}</b>{pastDue ? ' (Lewat tenggat)' : ''}</span>
              <span>🎯 Poin maksimal: <b className="text-navy">{a.maxPoints}</b></span>
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-2xl bg-brand-bg p-4 text-sm leading-relaxed text-navy">
          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-navy-2/70">Instruksi</div>
          <p className="whitespace-pre-wrap break-words">{a.instructions}</p>
        </div>

        {a.attachmentKind === 'file' && a.attachmentRef && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sky-light/50 px-4 py-3 text-sm">
            <span className="truncate font-semibold text-navy">📎 Lampiran: {a.attachmentName || 'File tugas'}</span>
            <div className="flex gap-2">
              <a href={fileAccessUrl(a.attachmentRef, a.attachmentName)} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-navy ring-1 ring-navy/10 hover:bg-sky-light">Buka</a>
              <a href={fileAccessUrl(a.attachmentRef, a.attachmentName, true)} className="rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-2">⬇ Unduh</a>
            </div>
          </div>
        )}
        {a.attachmentKind === 'link' && a.attachmentRef && (
          <div className="mt-4">
            <a href={a.attachmentRef} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-2 rounded-xl bg-sky-light/60 px-4 py-2.5 text-sm font-semibold text-navy hover:bg-sky-light">
              <span>🔗</span><span className="truncate underline">{a.attachmentName || a.attachmentRef}</span>
            </a>
          </div>
        )}

        {/* Teacher edit collapsible */}
        {teacher && !cls.archived && (
          <details className="mt-5 border-t border-navy/5 pt-4">
            <summary className="cursor-pointer text-sm font-bold text-navy-2 hover:text-navy">✏️ Edit detail & tenggat tugas</summary>
            <form method="post" action={`/kelas/${id}/tugas/${aid}/edit`} encType="multipart/form-data" className="mt-4 space-y-3.5 rounded-2xl bg-brand-bg p-4">
              <input type="hidden" name="action" value="edit" />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Judul</span>
                  <input name="title" defaultValue={a.title} required maxLength={150} className={input} /></label>
                <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Topik</span>
                  <select name="topic_id" defaultValue={a.topicId ?? ''} className={input}>
                    <option value="">— Tanpa topik —</option>
                    {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select></label>
              </div>
              <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Instruksi</span>
                <textarea name="instructions" defaultValue={a.instructions} required rows={3} maxLength={5000} className={input} /></label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Tenggat (WIB)</span>
                  <input name="deadline" type="datetime-local" defaultValue={toJakartaInput(a.deadline)} required className={input} /></label>
                <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Poin maksimal</span>
                  <input name="max_points" type="number" min={1} max={1000} step="any" defaultValue={a.maxPoints} required className={input} /></label>
              </div>
              <AttachmentToggle fileHint="Ganti lampiran (opsional, maks 10 MB)." linkPlaceholder="https://... (ganti tautan)" />
              {a.attachmentKind && (
                <label className="flex items-center gap-2 text-xs font-semibold text-rose-700">
                  <input type="checkbox" name="clear_attachment" /> Hapus lampiran saat ini
                </label>
              )}
              <div className="flex justify-end">
                <button type="submit" className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-navy-2">Simpan perubahan</button>
              </div>
            </form>
          </details>
        )}
      </Card>

      {/* STUDENT SUBMISSION VIEW */}
      {!teacher && (
        <Card
          title="Pengumpulan saya"
          action={
            sub?.gradedAt && sub.score !== null ? (
              <Badge tone="green">Dinilai · {fmtNum(sub.score)}/{a.maxPoints}</Badge>
            ) : sub ? (
              <Badge tone={sub.isLate ? 'rose' : 'sky'}>{sub.isLate ? 'Dikumpulkan (Terlambat)' : 'Dikumpulkan'}</Badge>
            ) : (
              <Badge tone="amber">Belum dikumpulkan</Badge>
            )
          }
        >
          {sub && (
            <div className="mb-5 space-y-3 rounded-2xl bg-sky-light/40 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-navy">
                    {sub.contentKind === 'file' ? `📄 ${sub.fileName || 'File pengumpulan'}` : '🔗 Tautan pengumpulan'}
                    {sub.fileSizeBytes ? ` (${fmtBytes(sub.fileSizeBytes)})` : ''}
                  </div>
                  <div className="text-xs text-navy-2/70">
                    Dikumpulkan pada {fmtDateTime(sub.submittedAt)}
                    {sub.isLate && <span className="ml-2 font-bold text-rose-700">· Terlambat</span>}
                  </div>
                </div>
                {sub.contentKind === 'file' ? (
                  <div className="flex gap-2">
                    <a href={fileAccessUrl(sub.content, sub.fileName)} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-navy ring-1 ring-navy/10 hover:bg-sky-light">Buka</a>
                    <a href={fileAccessUrl(sub.content, sub.fileName, true)} className="rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-2">⬇ Unduh</a>
                  </div>
                ) : (
                  <a href={sub.content} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-2">Buka tautan ↗</a>
                )}
              </div>

              {sub.gradedAt && sub.score !== null && (
                <div className="rounded-xl bg-white p-3.5 ring-1 ring-green-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-green-800">Nilai: {fmtNum(sub.score)} / {a.maxPoints}</span>
                    <span className="text-xs text-navy-2/70">Dinilai {fmtDateTime(sub.gradedAt)} · 🔒 Terkunci</span>
                  </div>
                  {sub.teacherComment && (
                    <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-green-50 p-2.5 text-sm text-navy">
                      <span className="font-semibold text-green-900">Catatan guru:</span> {sub.teacherComment}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {isLocked ? (
            <Alert kind="ok">Tugas ini sudah dinilai dan terkunci. Hubungi gurumu jika diperlukan revisi.</Alert>
          ) : a.status === 'closed' ? (
            <Alert kind="info">Pengumpulan tugas ini sudah ditutup oleh guru.</Alert>
          ) : canSubmit ? (
            <form method="post" action={`/kelas/${id}/tugas/${aid}/kumpul`} encType="multipart/form-data" className="space-y-4">
              {pastDue && (
                <Alert kind="info">Tenggat sudah lewat. Pengumpulan tetap diterima namun akan ditandai sebagai <b>Terlambat</b>.</Alert>
              )}
              <div className="text-sm font-semibold text-navy">{sub ? 'Ganti / kumpulkan ulang tugas' : 'Kumpulkan tugas'}</div>
              <AttachmentToggle
                required
                defaultKind={sub?.contentKind === 'link' ? 'link' : 'file'}
                defaultUrl={sub?.contentKind === 'link' ? sub.content : ''}
                kindFieldName="content_kind"
                linkFieldName="link"
                fileHint="Format dokumen/gambar/arsip (PDF, DOC, DOCX, PPT, PPTX, PNG, JPG, ZIP), maksimal 10 MB."
                linkPlaceholder="https://docs.google.com/... atau tautan hasil tugas"
              />
              <div className="flex justify-end">
                <button type="submit" className="rounded-xl bg-brand-green px-5 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110">
                  {sub ? 'Kumpulkan ulang' : 'Kumpulkan tugas'}
                </button>
              </div>
            </form>
          ) : null}
        </Card>
      )}

      {/* TEACHER SUBMISSIONS & GRADING TABLE */}
      {teacher && (
        <Card title={`Pengumpulan siswa (${studentRows.filter((r) => r.submission).length}/${studentRows.length})`}>
          {studentRows.length === 0 ? (
            <Empty icon="🧑‍🎓" title="Belum ada siswa di kelas ini" />
          ) : (
            <div className="space-y-4">
              {studentRows.map(({ member, submission: s }, idx) => (
                <div key={member.id} className="rounded-2xl bg-brand-bg p-4 ring-1 ring-navy/5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="text-xs font-bold text-navy-2/60">{idx + 1}.</span>
                      <Avatar name={member.name} size={36} tone="sky" />
                      <div className="min-w-0">
                        <Link href={`/guru/siswa/${member.id}`} className="truncate font-bold text-navy hover:underline">{member.name}</Link>
                        <div className="truncate text-xs text-navy-2/70">{member.email}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!s ? (
                        <Badge tone="slate">Belum mengumpulkan</Badge>
                      ) : s.gradedAt && s.score !== null ? (
                        <>
                          {s.isLate && <Badge tone="rose">Terlambat</Badge>}
                          <Badge tone="green">Sudah dinilai · {fmtNum(s.score)}/{a.maxPoints}</Badge>
                        </>
                      ) : (
                        <Badge tone={s.isLate ? 'rose' : 'amber'}>{s.isLate ? 'Terlambat · Belum dinilai' : 'Dikumpulkan · Belum dinilai'}</Badge>
                      )}
                    </div>
                  </div>

                  {s && (
                    <div className="mt-3 space-y-3 border-t border-navy/5 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-navy-2/80">
                        <span>
                          Dikumpulkan: <b className="text-navy">{fmtDateTime(s.submittedAt)}</b>
                          {s.contentKind === 'file' ? ` · 📄 ${s.fileName || 'File'} ${fmtBytes(s.fileSizeBytes)}` : ` · 🔗 ${s.content}`}
                        </span>
                        {s.contentKind === 'file' ? (
                          <div className="flex gap-2">
                            <a href={fileAccessUrl(s.content, s.fileName)} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-white px-3 py-1 font-bold text-navy ring-1 ring-navy/10 hover:bg-sky-light">Lihat file</a>
                            <a href={fileAccessUrl(s.content, s.fileName, true)} className="rounded-lg bg-navy px-3 py-1 font-bold text-white hover:bg-navy-2">⬇ Unduh</a>
                          </div>
                        ) : (
                          <a href={s.content} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-navy px-3 py-1 font-bold text-white hover:bg-navy-2">Buka tautan ↗</a>
                        )}
                      </div>

                      {!cls.archived ? (
                        <div className="flex flex-col gap-2 lg:flex-row lg:items-end">
                          <form method="post" action={`/kelas/${id}/tugas/${aid}/nilai`} className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-end">
                            <input type="hidden" name="submission_id" value={s.id} />
                            <label className="w-full sm:w-32">
                              <span className="mb-1 block text-xs font-semibold text-navy">Nilai (0–{a.maxPoints})</span>
                              <input name="score" type="number" min={0} max={a.maxPoints} step="any" required defaultValue={s.score ?? ''} className={input} />
                            </label>
                            <label className="flex-1">
                              <span className="mb-1 block text-xs font-semibold text-navy">Komentar guru</span>
                              <input name="teacher_comment" maxLength={2000} defaultValue={s.teacherComment ?? ''} placeholder="Masukan untuk siswa…" className={input} />
                            </label>
                            <button type="submit" className="shrink-0 rounded-xl bg-brand-green px-4 py-2.5 text-xs font-bold text-white transition hover:brightness-110">
                              {s.gradedAt ? 'Perbarui nilai' : 'Simpan nilai'}
                            </button>
                          </form>
                          {s.gradedAt && (
                            <form method="post" action={`/kelas/${id}/tugas/${aid}/nilai`}>
                              <input type="hidden" name="submission_id" value={s.id} />
                              <input type="hidden" name="action" value="unlock" />
                              <ConfirmButton
                                message={`Buka kunci penilaian untuk ${member.name}? Nilai saat ini akan dihapus sementara agar siswa dapat mengumpulkan ulang.`}
                                className="w-full rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100 lg:w-auto"
                              >
                                🔓 Buka kunci
                              </ConfirmButton>
                            </form>
                          )}
                        </div>
                      ) : (
                        s.teacherComment && <p className="text-xs italic text-navy-2/80">Catatan guru: “{s.teacherComment}”</p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
