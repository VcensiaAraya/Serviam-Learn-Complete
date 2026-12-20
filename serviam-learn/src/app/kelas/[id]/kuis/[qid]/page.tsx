import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ConfirmButton } from '@/components/client-bits';
import Flash from '@/components/flash';
import { Alert, Avatar, Badge, Card, Empty, Stat, fmtDateTime, fmtNum } from '@/components/ui';
import { UUID } from '@/lib/actions';
import { getClassPage } from '@/lib/class-context';
import { loadQuizDetail } from '@/lib/data/lms';

export const metadata = { title: 'Detail Kuis — Serviam Learn' };
export const dynamic = 'force-dynamic';

const input = 'w-full rounded-xl border border-navy/15 bg-white px-3.5 py-2.5 text-sm text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30 disabled:bg-slate-50';
const LETTERS = ['A', 'B', 'C', 'D'] as const;

function toJakartaInput(iso: string | null): string {
  if (!iso) return '';
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  return parts.replace(' ', 'T');
}

export default async function QuizDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; qid: string }>;
  searchParams: Promise<{ ok?: string; error?: string; siswa?: string }>;
}) {
  const [{ id, qid }, sp] = [await params, await searchParams];
  if (!UUID.test(qid)) notFound();
  const { sb, profile, cls } = await getClassPage(id);
  const detail = await loadQuizDetail(sb, id, qid, cls.role, profile.id);
  if (!detail) notFound();

  const { quiz: qz, questions, totalWeight, locked, myResult, myAnswers, results, unsubmittedMembers, averageScore } = detail;
  const teacher = cls.role === 'teacher';
  const now = Date.now();
  const scheduled = !qz.hidden && qz.visibleFrom && +new Date(qz.visibleFrom) > now;
  const expired = !!qz.deadline && +new Date(qz.deadline) < now;

  // ==================== STUDENT VIEW ====================
  if (!teacher) {
    return (
      <div className="space-y-6">
        <Link href={`/kelas/${id}/kuis`} className="text-sm font-semibold text-navy-2 hover:underline">← Kembali ke daftar kuis</Link>
        <Flash ok={sp.ok} error={sp.error} />
        {cls.archived && <Alert kind="info">Kelas diarsipkan (hanya-baca).</Alert>}

        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-navy">{qz.title}</h2>
              {qz.description && <p className="mt-1 whitespace-pre-wrap text-sm text-navy-2/80">{qz.description}</p>}
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-navy-2/70">
                <span>📝 {questions.length} soal</span>
                <span>⚖️ Total bobot: {totalWeight}</span>
                {qz.deadline && <span>⏰ Batas waktu: <b className={expired ? 'text-rose-700' : 'text-navy'}>{fmtDateTime(qz.deadline)}</b></span>}
              </div>
            </div>
            {myResult ? <Badge tone="green">Selesai · Nilai {fmtNum(myResult.score)}/100</Badge> : <Badge tone="amber">Belum dikerjakan</Badge>}
          </div>
        </Card>

        {myResult ? (
          /* Post-submission result & answer key review */
          <div className="space-y-4">
            <div className="rounded-card bg-gradient-to-r from-navy to-navy-2 p-6 text-white shadow-card">
              <div className="text-xs font-bold uppercase tracking-widest text-sky">Hasil kuis</div>
              <div className="mt-1 flex flex-wrap items-baseline gap-4">
                <span className="text-4xl font-extrabold">{fmtNum(myResult.score)}</span>
                <span className="text-sm text-white/80">dari 100 · Dikirim {fmtDateTime(myResult.submittedAt)}</span>
              </div>
            </div>

            <Card title="Pembahasan & kunci jawaban">
              <ol className="space-y-4">
                {questions.map((q, i) => {
                  const chosen = myAnswers[q.id] ?? null;
                  const right = chosen !== null && chosen === q.correctOption;
                  const opts = { A: q.optionA, B: q.optionB, C: q.optionC, D: q.optionD };
                  return (
                    <li key={q.id} className="rounded-2xl bg-brand-bg p-4 ring-1 ring-navy/5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="font-bold text-navy">{i + 1}. {q.questionText}</div>
                        <div className="flex items-center gap-2">
                          <Badge tone="sky">Bobot {q.weight}</Badge>
                          <Badge tone={right ? 'green' : 'rose'}>{right ? '✓ Benar' : chosen ? '✕ Salah' : 'Tidak dijawab'}</Badge>
                        </div>
                      </div>
                      <ul className="mt-3 space-y-1.5 text-sm">
                        {LETTERS.map((L) => {
                          const isKey = q.correctOption === L;
                          const isMine = chosen === L;
                          const clsRow = isKey
                            ? 'bg-green-50 text-green-900 ring-1 ring-green-300 font-semibold'
                            : isMine
                              ? 'bg-rose-50 text-rose-900 ring-1 ring-rose-300'
                              : 'bg-white text-navy-2 ring-1 ring-navy/5';
                          return (
                            <li key={L} className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 ${clsRow}`}>
                              <span><b>{L}.</b> {opts[L]}</span>
                              <span className="text-xs font-bold">
                                {isKey && '✓ Kunci'}{isKey && isMine ? ' · ' : ''}{isMine && 'Jawabanmu'}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  );
                })}
              </ol>
            </Card>
          </div>
        ) : questions.length === 0 ? (
          <Card><Empty icon="📝" title="Soal belum tersedia">Gurumu belum menambahkan soal pada kuis ini.</Empty></Card>
        ) : expired ? (
          <Alert kind="error">Batas waktu pengerjaan kuis telah berakhir.</Alert>
        ) : cls.archived ? (
          <Alert kind="info">Kelas diarsipkan sehingga kuis tidak dapat dikerjakan.</Alert>
        ) : (
          /* Single-page student quiz form (NO answer keys present anywhere!) */
          <form method="post" action={`/kelas/${id}/kuis/${qid}/kirim`} className="space-y-4">
            {questions.map((q, i) => {
              const opts = { A: q.optionA, B: q.optionB, C: q.optionC, D: q.optionD };
              return (
                <Card key={q.id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="font-bold text-navy">{i + 1}. {q.questionText}</div>
                    <Badge tone="sky">Bobot {q.weight}</Badge>
                  </div>
                  <div className="mt-3 space-y-2">
                    {LETTERS.map((L) => (
                      <label key={L} className="flex cursor-pointer items-start gap-3 rounded-xl bg-brand-bg px-3.5 py-2.5 text-sm text-navy ring-1 ring-navy/10 transition hover:bg-sky-light/60">
                        <input type="radio" name={`q_${q.id}`} value={L} className="mt-0.5 h-4 w-4 accent-[#19a862]" />
                        <span><b>{L}.</b> {opts[L]}</span>
                      </label>
                    ))}
                  </div>
                </Card>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-white p-5 shadow-card ring-1 ring-navy/5">
              <p className="text-sm text-navy-2/80">Periksa kembali semua jawabanmu. Soal yang kosong dihitung salah.</p>
              <ConfirmButton
                message="Yakin mau kirim? Kuis hanya bisa dikerjakan sekali."
                className="rounded-xl bg-brand-green px-6 py-3 text-sm font-extrabold text-white shadow transition hover:brightness-110"
              >
                Kirim jawaban kuis
              </ConfirmButton>
            </div>
          </form>
        )}
      </div>
    );
  }

  // ==================== TEACHER VIEW ====================
  const inspected = sp.siswa ? results.find((r) => r.student.id === sp.siswa) ?? null : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/kelas/${id}/kuis`} className="text-sm font-semibold text-navy-2 hover:underline">← Kembali ke daftar kuis</Link>
        {!cls.archived && (
          <div className="flex flex-wrap gap-2">
            <form method="post" action={`/kelas/${id}/kuis/${qid}/edit`}>
              <input type="hidden" name="action" value={qz.hidden || scheduled ? 'show' : 'hide'} />
              <button type="submit" className="rounded-xl bg-sky-light px-3.5 py-2 text-xs font-bold text-navy hover:bg-sky/40">
                {qz.hidden || scheduled ? '👁️ Tampilkan sekarang' : '🙈 Sembunyikan kuis'}
              </button>
            </form>
            <form method="post" action={`/kelas/${id}/kuis/${qid}/edit`}>
              <input type="hidden" name="action" value="delete" />
              <ConfirmButton message={`Hapus kuis "${qz.title}" beserta seluruh soal dan hasilnya?`} className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">
                Hapus kuis
              </ConfirmButton>
            </form>
          </div>
        )}
      </div>

      <Flash ok={sp.ok} error={sp.error} />
      {cls.archived && <Alert kind="info">Kelas diarsipkan (hanya-baca).</Alert>}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon="📝" tone="navy" label="Jumlah soal" value={questions.length} hint={`Total bobot ${totalWeight}`} />
        <Stat icon="🧑‍🎓" tone="sky" label="Sudah mengerjakan" value={`${results.length}/${results.length + unsubmittedMembers.length}`} hint="siswa aktif" />
        <Stat icon="📊" tone="green" label="Rata-rata kelas" value={fmtNum(averageScore)} hint="skala 0–100" />
        <Stat icon="👁️" tone={qz.hidden ? 'amber' : 'green'} label="Status tayang" value={qz.hidden ? 'Tersembunyi' : scheduled ? 'Dijadwalkan' : 'Tampil'} hint={qz.deadline ? `Tutup ${fmtDateTime(qz.deadline)}` : 'Tanpa batas waktu'} />
      </div>

      {/* Quiz settings collapsible */}
      <Card title={qz.title} action={qz.hidden ? <Badge tone="slate">Tersembunyi</Badge> : scheduled ? <Badge tone="amber">Dijadwalkan: {fmtDateTime(qz.visibleFrom!)}</Badge> : <Badge tone="green">Tampil ke siswa</Badge>}>
        {qz.description && <p className="text-sm text-navy-2/80">{qz.description}</p>}
        {!cls.archived && (
          <details className="mt-4 border-t border-navy/5 pt-3">
            <summary className="cursor-pointer text-sm font-bold text-navy-2 hover:text-navy">⚙️ Pengaturan & jadwal kuis</summary>
            <form method="post" action={`/kelas/${id}/kuis/${qid}/edit`} className="mt-3 space-y-3 rounded-2xl bg-brand-bg p-4">
              <input type="hidden" name="action" value="edit" />
              <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Judul</span>
                <input name="title" defaultValue={qz.title} required maxLength={150} className={input} /></label>
              <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Deskripsi</span>
                <textarea name="description" defaultValue={qz.description ?? ''} rows={2} maxLength={1000} className={input} /></label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Tampilkan mulai (WIB)</span>
                  <input name="visible_from" type="datetime-local" defaultValue={toJakartaInput(qz.visibleFrom)} className={input} /></label>
                <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Batas waktu (WIB)</span>
                  <input name="deadline" type="datetime-local" defaultValue={toJakartaInput(qz.deadline)} className={input} /></label>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-navy">
                <input type="checkbox" name="hidden" defaultChecked={qz.hidden} className="h-4 w-4 accent-[#0b2559]" /> Sembunyikan dari siswa
              </label>
              <div className="flex justify-end">
                <button type="submit" className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-navy-2">Simpan pengaturan</button>
              </div>
            </form>
          </details>
        )}
      </Card>

      {/* Teacher Results & Individual Student Answer Review */}
      <Card title={`Hasil siswa (${results.length})`}>
        {results.length === 0 ? (
          <Empty icon="📊" title="Belum ada siswa yang mengerjakan">Hasil dan rata-rata kelas akan muncul setelah siswa mengirimkan jawaban.</Empty>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead>
                  <tr className="border-b border-navy/10 text-xs uppercase tracking-wide text-navy-2/70">
                    <th className="py-2 pr-3">Siswa</th>
                    <th className="py-2 pr-3">Nilai</th>
                    <th className="py-2 pr-3">Waktu kirim</th>
                    <th className="py-2 text-right">Jawaban</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy/5">
                  {results.map((r) => (
                    <tr key={r.resultId} className={inspected?.resultId === r.resultId ? 'bg-sky-light/50' : 'hover:bg-sky-light/30'}>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={r.student.name} size={30} tone="sky" />
                          <div>
                            <Link href={`/guru/siswa/${r.student.id}`} className="font-semibold text-navy hover:underline">{r.student.name}</Link>
                            <div className="text-xs text-navy-2/70">{r.student.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3"><Badge tone={r.score >= 75 ? 'green' : 'amber'}>{fmtNum(r.score)}/100</Badge></td>
                      <td className="py-2.5 pr-3 text-xs text-navy-2/80">{fmtDateTime(r.submittedAt)}</td>
                      <td className="py-2.5 text-right">
                        <Link href={`/kelas/${id}/kuis/${qid}?siswa=${r.student.id}`} className="rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-2">
                          Lihat jawaban
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {inspected && (
              <div className="rounded-2xl border border-sky bg-sky-light/30 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-navy">Review jawaban: {inspected.student.name}</div>
                    <div className="text-xs text-navy-2/70">Nilai {fmtNum(inspected.score)}/100 · Dikirim {fmtDateTime(inspected.submittedAt)}</div>
                  </div>
                  <Link href={`/kelas/${id}/kuis/${qid}`} className="rounded-lg bg-white px-3 py-1 text-xs font-bold text-navy ring-1 ring-navy/10">Tutup review</Link>
                </div>
                <ol className="space-y-2.5 text-sm">
                  {questions.map((q, i) => {
                    const ch = inspected.answers[q.id] ?? null;
                    const right = ch !== null && ch === q.correctOption;
                    const opts = { A: q.optionA, B: q.optionB, C: q.optionC, D: q.optionD };
                    return (
                      <li key={q.id} className="rounded-xl bg-white p-3 ring-1 ring-navy/10">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <span className="font-semibold text-navy">{i + 1}. {q.questionText}</span>
                          <Badge tone={right ? 'green' : 'rose'}>{right ? `✓ Benar (+${q.weight})` : '✕ Salah (0)'}</Badge>
                        </div>
                        <div className="mt-1.5 text-xs text-navy-2/80">
                          Jawaban siswa: <b className={right ? 'text-green-700' : 'text-rose-700'}>{ch ? `${ch}. ${opts[ch]}` : 'Tidak dijawab'}</b>
                          {' · '}Kunci: <b className="text-green-800">{q.correctOption}. {q.correctOption ? opts[q.correctOption] : ''}</b>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}

            {unsubmittedMembers.length > 0 && (
              <div className="text-xs text-navy-2/70">
                Belum mengerjakan ({unsubmittedMembers.length}): {unsubmittedMembers.map((m) => m.name).join(', ')}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Questions Bank & Builder */}
      <Card
        title={`Daftar soal (${questions.length})`}
        action={locked ? <Badge tone="amber">🔒 Soal terkunci (sudah ada hasil siswa)</Badge> : <Badge tone="green">Dapat diedit</Badge>}
      >
        {locked && (
          <div className="mb-4">
            <Alert kind="info">Soal terkunci karena sudah ada siswa yang mengerjakan kuis ini. Nilai siswa tetap aman dan konsisten.</Alert>
          </div>
        )}

        {!locked && !cls.archived && (
          <form method="post" action={`/kelas/${id}/kuis/${qid}/soal`} className="mb-6 space-y-3 rounded-2xl bg-brand-bg p-4 ring-1 ring-navy/5">
            <input type="hidden" name="action" value="create" />
            <div className="text-sm font-bold text-navy">+ Tambah soal pilihan ganda (4 opsi A–D)</div>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-navy">Pertanyaan</span>
              <textarea name="question_text" required rows={2} maxLength={2000} placeholder="Tulis pertanyaan di sini…" className={input} />
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Opsi A</span><input name="option_a" required maxLength={500} className={input} /></label>
              <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Opsi B</span><input name="option_b" required maxLength={500} className={input} /></label>
              <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Opsi C</span><input name="option_c" required maxLength={500} className={input} /></label>
              <label className="block"><span className="mb-1 block text-xs font-semibold text-navy">Opsi D</span><input name="option_d" required maxLength={500} className={input} /></label>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-navy">Jawaban benar</span>
                <select name="correct_option" required defaultValue="A" className={input}>
                  {LETTERS.map((L) => <option key={L} value={L}>Opsi {L}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-navy">Bobot soal (default 1)</span>
                <input name="weight" type="number" min={0.5} max={100} step="any" required defaultValue={1} className={input} />
              </label>
            </div>
            <div className="flex justify-end">
              <button type="submit" className="rounded-xl bg-brand-green px-5 py-2 text-xs font-bold text-white shadow hover:brightness-110">
                Tambah soal
              </button>
            </div>
          </form>
        )}

        {questions.length === 0 ? (
          <Empty icon="❓" title="Belum ada soal">Tambahkan minimal 1 soal agar siswa dapat mengerjakan kuis ini.</Empty>
        ) : (
          <ol className="space-y-4">
            {questions.map((q, i) => {
              const opts = { A: q.optionA, B: q.optionB, C: q.optionC, D: q.optionD };
              return (
                <li key={q.id} className="rounded-2xl bg-brand-bg p-4 ring-1 ring-navy/5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="font-bold text-navy">{i + 1}. {q.questionText}</div>
                    <div className="flex items-center gap-2">
                      <Badge tone="sky">Bobot {q.weight}</Badge>
                      <Badge tone="green">Kunci: {q.correctOption}</Badge>
                      {!locked && !cls.archived && (
                        <form method="post" action={`/kelas/${id}/kuis/${qid}/soal`}>
                          <input type="hidden" name="action" value="delete" />
                          <input type="hidden" name="question_id" value={q.id} />
                          <ConfirmButton message={`Hapus soal nomor ${i + 1}?`} className="rounded-lg px-2 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50">
                            Hapus
                          </ConfirmButton>
                        </form>
                      )}
                    </div>
                  </div>
                  <ul className="mt-2.5 grid grid-cols-1 gap-1.5 text-sm sm:grid-cols-2">
                    {LETTERS.map((L) => (
                      <li key={L} className={`rounded-xl px-3 py-1.5 ${q.correctOption === L ? 'bg-green-50 font-semibold text-green-900 ring-1 ring-green-200' : 'bg-white text-navy-2 ring-1 ring-navy/5'}`}>
                        <b>{L}.</b> {opts[L]}
                      </li>
                    ))}
                  </ul>
                  {!locked && !cls.archived && (
                    <details className="mt-3 border-t border-navy/5 pt-2">
                      <summary className="cursor-pointer text-xs font-bold text-navy-2 hover:text-navy">✏️ Edit soal</summary>
                      <form method="post" action={`/kelas/${id}/kuis/${qid}/soal`} className="mt-3 space-y-2.5 rounded-xl bg-white p-3 ring-1 ring-navy/10">
                        <input type="hidden" name="action" value="edit" />
                        <input type="hidden" name="question_id" value={q.id} />
                        <textarea name="question_text" defaultValue={q.questionText} required rows={2} maxLength={2000} className={input} />
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input name="option_a" defaultValue={q.optionA} required maxLength={500} className={input} />
                          <input name="option_b" defaultValue={q.optionB} required maxLength={500} className={input} />
                          <input name="option_c" defaultValue={q.optionC} required maxLength={500} className={input} />
                          <input name="option_d" defaultValue={q.optionD} required maxLength={500} className={input} />
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <select name="correct_option" defaultValue={q.correctOption ?? 'A'} className={input}>
                            {LETTERS.map((L) => <option key={L} value={L}>Kunci: Opsi {L}</option>)}
                          </select>
                          <input name="weight" type="number" min={0.5} max={100} step="any" defaultValue={q.weight} required className={input} />
                        </div>
                        <div className="flex justify-end">
                          <button type="submit" className="rounded-lg bg-navy px-4 py-1.5 text-xs font-bold text-white hover:bg-navy-2">Simpan soal</button>
                        </div>
                      </form>
                    </details>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </div>
  );
}
