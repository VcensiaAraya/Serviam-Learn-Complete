import Link from 'next/link';
import { ConfirmButton } from '@/components/client-bits';
import Flash from '@/components/flash';
import { AttachmentToggle } from '@/components/lms-forms';
import { Alert, Avatar, Badge, Card, Empty, fmtDateTime } from '@/components/ui';
import { getClassPage } from '@/lib/class-context';
import { loadForum } from '@/lib/data/lms';
import { fileAccessUrl } from '@/lib/storage';

export const metadata = { title: 'Forum — Serviam Learn' };
export const dynamic = 'force-dynamic';

const input = 'w-full rounded-xl border border-navy/15 bg-white px-3.5 py-2.5 text-sm text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30 disabled:bg-slate-50';

export default async function ForumPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string; filter?: string }>;
}) {
  const [{ id }, sp] = [await params, await searchParams];
  const { sb, profile, cls } = await getClassPage(id);
  const teacher = cls.role === 'teacher';
  const posts = await loadForum(sb, id);
  const filter = sp.filter === 'announcement' || sp.filter === 'discussion' ? sp.filter : 'all';
  const visible = filter === 'all' ? posts : posts.filter((p) => p.postType === filter);

  return (
    <div className="space-y-5">
      <Flash ok={sp.ok} error={sp.error} />
      {cls.archived && <Alert kind="info">Kelas ini diarsipkan (hanya-baca). Anda tetap dapat membaca pengumuman dan diskusi, tetapi tidak dapat mengirim atau menghapus postingan.</Alert>}

      {/* Composer */}
      {!cls.archived && (
        <Card title={teacher ? 'Umumkan sesuatu atau mulai diskusi' : 'Mulai diskusi kelas'}>
          <form method="post" action={`/kelas/${id}/forum/post`} encType="multipart/form-data" className="space-y-4">
            {teacher ? (
              <div className="flex flex-wrap gap-3 text-sm font-semibold text-navy">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-sky-light/70 px-3 py-2">
                  <input type="radio" name="post_type" value="announcement" defaultChecked className="accent-[#0b2559]" />
                  <span>📢 Pengumuman Guru</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-sky-light/40 px-3 py-2">
                  <input type="radio" name="post_type" value="discussion" className="accent-[#19a862]" />
                  <span>💬 Diskusi Kelas</span>
                </label>
              </div>
            ) : (
              <input type="hidden" name="post_type" value="discussion" />
            )}

            <label className="block">
              <span className="sr-only">Isi postingan</span>
              <textarea
                name="body"
                rows={3}
                required
                maxLength={5000}
                placeholder={teacher ? 'Tulis pengumuman atau topik diskusi untuk kelas…' : 'Ajukan pertanyaan atau mulai diskusi dengan teman sekelas dan gurumu…'}
                className={input}
              />
            </label>

            <AttachmentToggle
              allowFile={teacher}
              fileHint="Format dokumen/gambar (PDF, PPT, DOC, PNG, JPG, ZIP), maksimal 10 MB."
              linkPlaceholder="https://... (tautan referensi atau YouTube)"
            />

            <div className="flex justify-end">
              <button type="submit" className="rounded-xl bg-brand-green px-5 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110">
                {teacher ? 'Terbitkan' : 'Kirim diskusi'}
              </button>
            </div>
          </form>
        </Card>
      )}

      {/* Filter pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          {([
            ['all', `Semua (${posts.length})`],
            ['announcement', `📢 Pengumuman (${posts.filter((p) => p.postType === 'announcement').length})`],
            ['discussion', `💬 Diskusi (${posts.filter((p) => p.postType === 'discussion').length})`],
          ] as const).map(([key, label]) => (
            <Link
              key={key}
              href={key === 'all' ? `/kelas/${id}/forum` : `/kelas/${id}/forum?filter=${key}`}
              className={`rounded-full px-3.5 py-1.5 transition ${filter === key ? 'bg-navy text-white shadow' : 'bg-white text-navy-2 ring-1 ring-navy/10 hover:bg-sky-light'}`}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>

      {/* Posts list */}
      {visible.length === 0 ? (
        <Card>
          <Empty icon="💬" title={filter === 'announcement' ? 'Belum ada pengumuman.' : filter === 'discussion' ? 'Belum ada diskusi.' : 'Belum ada pengumuman.'}>
            {cls.archived
              ? 'Tidak ada postingan di kelas arsip ini.'
              : teacher
                ? 'Gunakan kotak di atas untuk mengumumkan informasi atau memulai diskusi kelas.'
                : 'Belum ada postingan. Kamu bisa memulai diskusi kelas lewat kotak di atas.'}
          </Empty>
        </Card>
      ) : (
        <div className="space-y-4">
          {visible.map((p) => {
            const canDeletePost = !cls.archived && (teacher || (p.postType === 'discussion' && p.authorId === profile.id));
            return (
              <article key={p.id} className="rounded-card bg-white p-5 shadow-card ring-1 ring-navy/5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={p.authorName} size={40} tone={p.authorRole === 'teacher' ? 'navy' : 'green'} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-bold text-navy">{p.authorName}</span>
                        <Badge tone={p.postType === 'announcement' ? 'sky' : 'green'}>
                          {p.postType === 'announcement' ? '📢 Pengumuman' : '💬 Diskusi'}
                        </Badge>
                      </div>
                      <div className="text-xs text-navy-2/70">
                        {p.authorRole === 'teacher' ? 'Guru' : 'Siswa'} · {fmtDateTime(p.createdAt)}
                      </div>
                    </div>
                  </div>
                  {canDeletePost && (
                    <form method="post" action={`/kelas/${id}/forum/post/${p.id}/hapus`}>
                      <ConfirmButton
                        message="Hapus postingan ini beserta seluruh komentarnya?"
                        className="rounded-lg px-2.5 py-1 text-xs font-bold text-rose-700 transition hover:bg-rose-50"
                      >
                        Hapus
                      </ConfirmButton>
                    </form>
                  )}
                </div>

                <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-navy">{p.body}</p>

                {/* Attachment */}
                {p.attachmentKind === 'file' && p.attachmentRef && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sky-light/50 px-3.5 py-2.5 text-sm">
                    <span className="truncate font-semibold text-navy">📎 {p.attachmentName || 'Lampiran file'}</span>
                    <div className="flex gap-2">
                      <a href={fileAccessUrl(p.attachmentRef, p.attachmentName)} target="_blank" rel="noopener noreferrer"
                        className="rounded-lg bg-white px-3 py-1 text-xs font-bold text-navy ring-1 ring-navy/10 hover:bg-sky-light">
                        Buka
                      </a>
                      <a href={fileAccessUrl(p.attachmentRef, p.attachmentName, true)}
                        className="rounded-lg bg-navy px-3 py-1 text-xs font-bold text-white hover:bg-navy-2">
                        Unduh
                      </a>
                    </div>
                  </div>
                )}

                {p.attachmentKind === 'link' && p.attachmentRef && (
                  <div className="mt-4 space-y-2">
                    {p.youtubeId && (
                      <div className="aspect-video w-full max-w-2xl overflow-hidden rounded-xl bg-navy/5 ring-1 ring-navy/10">
                        <iframe
                          src={`https://www.youtube-nocookie.com/embed/${p.youtubeId}`}
                          title={p.attachmentName || 'Video YouTube'}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="h-full w-full border-0"
                        />
                      </div>
                    )}
                    <a
                      href={p.attachmentRef}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-2 rounded-xl bg-sky-light/50 px-3.5 py-2 text-sm font-semibold text-navy-2 hover:bg-sky-light"
                    >
                      <span>🔗</span>
                      <span className="truncate underline">{p.attachmentName || p.attachmentRef}</span>
                    </a>
                  </div>
                )}

                {/* Comments */}
                <div className="mt-5 border-t border-navy/5 pt-4">
                  <div className="mb-3 text-xs font-bold uppercase tracking-wide text-navy-2/70">
                    Komentar ({p.comments.length})
                  </div>
                  {p.comments.length > 0 && (
                    <ul className="mb-3 space-y-2.5">
                      {p.comments.map((c) => {
                        const canDelC = !cls.archived && (teacher || c.authorId === profile.id);
                        return (
                          <li key={c.id} className="flex items-start gap-2.5 rounded-xl bg-brand-bg px-3 py-2.5 text-sm">
                            <Avatar name={c.authorName} size={28} tone={c.authorRole === 'teacher' ? 'navy' : 'sky'} />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="font-bold text-navy">{c.authorName}</span>
                                {c.authorRole === 'teacher' && <Badge tone="sky">Guru</Badge>}
                                <span className="text-xs text-navy-2/60">{fmtDateTime(c.createdAt)}</span>
                              </div>
                              <p className="mt-0.5 whitespace-pre-wrap break-words text-navy-2">{c.body}</p>
                            </div>
                            {canDelC && (
                              <form method="post" action={`/kelas/${id}/forum/komentar/${c.id}/hapus`}>
                                <ConfirmButton message="Hapus komentar ini?" className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50">
                                  Hapus
                                </ConfirmButton>
                              </form>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {!cls.archived && (
                    <form method="post" action={`/kelas/${id}/forum/post/${p.id}/komentar`} className="flex flex-col gap-2 sm:flex-row">
                      <input
                        name="body"
                        required
                        maxLength={2000}
                        placeholder="Tulis komentar…"
                        className={`${input} flex-1`}
                      />
                      <button type="submit" className="shrink-0 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white transition hover:bg-navy-2">
                        Kirim
                      </button>
                    </form>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
