import { ConfirmButton } from '@/components/client-bits';
import Flash from '@/components/flash';
import { AttachmentToggle } from '@/components/lms-forms';
import { Alert, Badge, Card, Empty, fmtDate } from '@/components/ui';
import { getClassPage } from '@/lib/class-context';
import { loadMaterials } from '@/lib/data/lms';
import { fileAccessUrl, fmtBytes } from '@/lib/storage';

export const metadata = { title: 'Materi — Serviam Learn' };
export const dynamic = 'force-dynamic';

const input = 'w-full rounded-xl border border-navy/15 bg-white px-3.5 py-2.5 text-sm text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30 disabled:bg-slate-50';

export default async function MaterialsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const [{ id }, sp] = [await params, await searchParams];
  const { sb, cls } = await getClassPage(id);
  const teacher = cls.role === 'teacher';
  const topics = await loadMaterials(sb, id);

  return (
    <div className="space-y-6">
      <Flash ok={sp.ok} error={sp.error} />
      {cls.archived && <Alert kind="info">Kelas diarsipkan (hanya-baca). Materi tetap dapat dilihat dan diunduh.</Alert>}

      {/* Teacher management panels */}
      {teacher && !cls.archived && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card title="Buat topik baru" className="lg:col-span-1">
            <form method="post" action={`/kelas/${id}/materi/topik`} className="space-y-3">
              <input type="hidden" name="action" value="create" />
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-navy">Nama topik</span>
                <input name="name" required maxLength={120} placeholder="mis. Bab 1: Struktur Karya Ilmiah" className={input} />
              </label>
              <button type="submit" className="w-full rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white transition hover:bg-navy-2">
                + Tambah topik
              </button>
              <p className="text-xs text-navy-2/70">Setiap materi wajib dikelompokkan dalam sebuah topik.</p>
            </form>
          </Card>

          <Card title="Tambah materi" className="lg:col-span-2">
            {topics.length === 0 ? (
              <Empty icon="📂" title="Tambahkan topik pertama">Buat minimal satu topik di sebelah kiri sebelum menambahkan materi.</Empty>
            ) : (
              <form method="post" action={`/kelas/${id}/materi/item`} encType="multipart/form-data" className="space-y-3.5">
                <input type="hidden" name="action" value="create" />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-sm font-semibold text-navy">Topik</span>
                    <select name="topic_id" required className={input}>
                      {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-sm font-semibold text-navy">Judul materi</span>
                    <input name="title" required maxLength={150} placeholder="mis. Slide Sistematika Makalah" className={input} />
                  </label>
                </div>
                <label className="block">
                  <span className="mb-1 block text-sm font-semibold text-navy">Deskripsi <span className="font-normal text-navy-2/60">(opsional)</span></span>
                  <textarea name="description" rows={2} maxLength={1000} placeholder="Catatan singkat untuk siswa…" className={input} />
                </label>

                <AttachmentToggle
                  required
                  defaultKind="file"
                  kindFieldName="kind"
                  linkFieldName="url"
                  accept=".pdf,.ppt,.pptx,.doc,.docx"
                  fileHint="Format yang diizinkan: PDF, PPT, PPTX, DOC, DOCX. Maksimal 10 MB."
                  linkPlaceholder="https://youtube.com/watch?v=... atau tautan sumber belajar"
                />

                <div className="flex justify-end">
                  <button type="submit" className="rounded-xl bg-brand-green px-5 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110">
                    Simpan materi
                  </button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}

      {/* Topic & Materials list */}
      {topics.length === 0 ? (
        <Card>
          <Empty icon="📚" title={teacher ? 'Tambahkan topik pertama' : 'Belum ada materi.'}>
            {teacher ? 'Buat topik lalu unggah file (PDF/PPT/DOC/DOCX), tautan eksternal, atau video YouTube.' : 'Gurumu belum menambahkan materi belajar untuk kelas ini.'}
          </Empty>
        </Card>
      ) : (
        <div className="space-y-6">
          {topics.map((topic) => (
            <Card
              key={topic.id}
              title={`📂 ${topic.name}`}
              action={
                teacher && !cls.archived ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <details className="relative">
                      <summary className="cursor-pointer list-none rounded-lg bg-sky-light px-2.5 py-1 text-xs font-bold text-navy hover:bg-sky/40 [&::-webkit-details-marker]:hidden">
                        Ubah topik
                      </summary>
                      <form method="post" action={`/kelas/${id}/materi/topik`} className="mt-2 flex gap-2 rounded-xl bg-white p-2 shadow-lg ring-1 ring-navy/10 sm:absolute sm:right-0 sm:z-20 sm:w-72">
                        <input type="hidden" name="action" value="edit" />
                        <input type="hidden" name="topic_id" value={topic.id} />
                        <input name="name" defaultValue={topic.name} required maxLength={120} className="min-w-0 flex-1 rounded-lg border border-navy/15 px-2.5 py-1.5 text-xs text-navy" />
                        <button type="submit" className="rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white">Simpan</button>
                      </form>
                    </details>
                    <form method="post" action={`/kelas/${id}/materi/topik`}>
                      <input type="hidden" name="action" value="delete" />
                      <input type="hidden" name="topic_id" value={topic.id} />
                      <ConfirmButton
                        message={`Hapus topik "${topic.name}" beserta seluruh materi di dalamnya?`}
                        className="rounded-lg px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50"
                      >
                        Hapus topik
                      </ConfirmButton>
                    </form>
                  </div>
                ) : (
                  <Badge tone="sky">{topic.materials.length} materi</Badge>
                )
              }
            >
              {topic.materials.length === 0 ? (
                <p className="text-sm text-navy-2/70">Belum ada materi pada topik ini.</p>
              ) : (
                <ul className="space-y-4">
                  {topic.materials.map((m) => (
                    <li key={m.id} className="rounded-2xl bg-brand-bg p-4 ring-1 ring-navy/5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-lg" aria-hidden>{m.youtubeId ? '🎬' : m.kind === 'file' ? '📄' : '🔗'}</span>
                            <h3 className="break-words font-bold text-navy">{m.title}</h3>
                            <Badge tone={m.youtubeId ? 'rose' : m.kind === 'file' ? 'sky' : 'green'}>
                              {m.youtubeId ? 'Video YouTube' : m.kind === 'file' ? 'Dokumen' : 'Tautan'}
                            </Badge>
                          </div>
                          {m.description && <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-navy-2/80">{m.description}</p>}
                          <div className="mt-1 text-xs text-navy-2/60">
                            Ditambahkan {fmtDate(m.createdAt)}
                            {m.fileName && ` · ${m.fileName}`}
                            {m.fileSizeBytes ? ` (${fmtBytes(m.fileSizeBytes)})` : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {m.kind === 'file' ? (
                            <>
                              <a href={fileAccessUrl(m.content, m.fileName)} target="_blank" rel="noopener noreferrer"
                                className="rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-navy ring-1 ring-navy/10 hover:bg-sky-light">
                                Buka file
                              </a>
                              <a href={fileAccessUrl(m.content, m.fileName, true)}
                                className="rounded-xl bg-navy px-3.5 py-2 text-xs font-bold text-white hover:bg-navy-2">
                                ⬇ Unduh
                              </a>
                            </>
                          ) : (
                            <a href={m.content} target="_blank" rel="noopener noreferrer"
                              className="rounded-xl bg-navy px-3.5 py-2 text-xs font-bold text-white hover:bg-navy-2">
                              Buka tautan ↗
                            </a>
                          )}

                          {teacher && !cls.archived && (
                            <form method="post" action={`/kelas/${id}/materi/item`}>
                              <input type="hidden" name="action" value="delete" />
                              <input type="hidden" name="material_id" value={m.id} />
                              <ConfirmButton message={`Hapus materi "${m.title}"?`} className="rounded-xl px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">
                                Hapus
                              </ConfirmButton>
                            </form>
                          )}
                        </div>
                      </div>

                      {/* Embedded YouTube player */}
                      {m.youtubeId && (
                        <div className="mt-4 aspect-video w-full max-w-2xl overflow-hidden rounded-xl bg-navy/10 ring-1 ring-navy/10">
                          <iframe
                            src={`https://www.youtube-nocookie.com/embed/${m.youtubeId}`}
                            title={m.title}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="h-full w-full border-0"
                          />
                        </div>
                      )}

                      {/* Inline Edit form for teacher */}
                      {teacher && !cls.archived && (
                        <details className="mt-3 border-t border-navy/5 pt-3">
                          <summary className="cursor-pointer text-xs font-bold text-navy-2 hover:text-navy">✏️ Edit materi</summary>
                          <form method="post" action={`/kelas/${id}/materi/item`} encType="multipart/form-data" className="mt-3 space-y-3 rounded-xl bg-white p-3.5 ring-1 ring-navy/10">
                            <input type="hidden" name="action" value="edit" />
                            <input type="hidden" name="material_id" value={m.id} />
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-navy">Topik</span>
                                <select name="topic_id" defaultValue={m.topicId} className={input}>
                                  {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                                </select>
                              </label>
                              <label className="block">
                                <span className="mb-1 block text-xs font-semibold text-navy">Judul</span>
                                <input name="title" defaultValue={m.title} required maxLength={150} className={input} />
                              </label>
                            </div>
                            <label className="block">
                              <span className="mb-1 block text-xs font-semibold text-navy">Deskripsi</span>
                              <textarea name="description" defaultValue={m.description ?? ''} rows={2} maxLength={1000} className={input} />
                            </label>
                            <div className="space-y-2">
                              <div className="text-xs font-semibold text-navy">Konten ({m.kind === 'file' ? `file saat ini: ${m.fileName || 'dokumen'}` : 'tautan'})</div>
                              <input type="hidden" name="kind" value={m.kind} />
                              {m.kind === 'file' ? (
                                <input type="file" name="file" accept=".pdf,.ppt,.pptx,.doc,.docx" className="block w-full text-xs text-navy" />
                              ) : (
                                <input type="url" name="url" defaultValue={m.content} required className={input} />
                              )}
                            </div>
                            <div className="flex justify-end">
                              <button type="submit" className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-navy-2">
                                Simpan perubahan
                              </button>
                            </div>
                          </form>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
