import Link from 'next/link';
import { Avatar, Badge, Card, Empty, Stat, fmtDateTime, fmtNum } from '@/components/ui';
import { getClassPage } from '@/lib/class-context';
import { loadStudentGrades, loadTeacherGradeBook } from '@/lib/data/lms';

export const metadata = { title: 'Nilai — Serviam Learn' };
export const dynamic = 'force-dynamic';

export default async function GradesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb, profile, cls } = await getClassPage(id);

  if (cls.role === 'student') {
    const g = await loadStudentGrades(sb, id, profile.id);
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Stat icon="🏆" tone="green" label="Rata-rata nilai kelas" value={fmtNum(g.average)} hint="skala 0–100" />
          <Stat icon="✅" tone="sky" label="Item dinilai" value={g.gradedCount} hint={`dari ${g.items.length} tugas & kuis`} />
          <Stat icon="📘" tone="navy" label="Total item" value={g.items.length} hint="tugas & kuis kelas" />
        </div>

        <Card title="Daftar nilaiku">
          {g.items.length === 0 ? (
            <Empty icon="📊" title="Belum ada tugas atau kuis">Nilai tugas dan kuis kelasmu akan tampil di sini.</Empty>
          ) : (
            <>
              <ul className="divide-y divide-navy/5">
                {g.items.map((it) => (
                  <li key={`${it.kind}-${it.id}`} className="py-3.5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={it.href} className="truncate font-bold text-navy hover:underline">{it.title}</Link>
                          <Badge tone={it.kind === 'quiz' ? 'sky' : 'slate'}>{it.kind === 'quiz' ? 'Kuis' : 'Tugas'}</Badge>
                        </div>
                        {it.date && (
                          <div className="mt-0.5 text-xs text-navy-2/70">
                            {it.status === 'graded' ? 'Dinilai / selesai' : it.status === 'missing' ? 'Tenggat / dibuat' : 'Dikumpulkan'}: {fmtDateTime(it.date)}
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {it.status === 'graded' && it.rawScore !== null ? (
                          <Badge tone={(it.normalized ?? 0) >= 75 ? 'green' : 'amber'}>
                            {it.maxPoints === 100 ? `${fmtNum(it.rawScore)}/100` : `${fmtNum(it.rawScore)}/${it.maxPoints} (${fmtNum(it.normalized)})`}
                          </Badge>
                        ) : it.status === 'late' ? (
                          <Badge tone="rose">Terlambat · Menunggu nilai</Badge>
                        ) : it.status === 'submitted' ? (
                          <Badge tone="amber">Dikumpulkan · Menunggu nilai</Badge>
                        ) : (
                          <Badge tone="slate">Belum</Badge>
                        )}
                      </div>
                    </div>
                    {it.comment && (
                      <p className="mt-2 rounded-xl bg-sky-light/40 px-3 py-2 text-xs text-navy-2">
                        <b className="text-navy">Catatan guru:</b> {it.comment}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-navy/5 pt-3 text-xs text-navy-2/70">
                Rata-rata hanya menghitung item yang sudah dinilai. Nilai tugas dinormalisasi ke skala 100 (nilai / poin maks × 100).
              </p>
            </>
          )}
        </Card>
      </div>
    );
  }

  const gb = await loadTeacherGradeBook(sb, id);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat icon="🧑‍🎓" tone="navy" label="Siswa aktif" value={gb.rows.length} hint="dalam kelas ini" />
        <Stat icon="📝" tone="sky" label="Item penilaian" value={gb.columns.length} hint="tugas & kuis kelas" />
        <Stat icon="📈" tone="green" label="Rata-rata kelas" value={fmtNum(gb.classAverage)} hint="item yang sudah dinilai" />
      </div>

      <Card title="Rekap nilai kelas">
        {gb.rows.length === 0 ? (
          <Empty icon="🧑‍🎓" title="Belum ada siswa di kelas ini" />
        ) : gb.columns.length === 0 ? (
          <Empty icon="📊" title="Belum ada tugas atau kuis">Buat tugas atau kuis terlebih dahulu untuk melihat rekap nilai siswa.</Empty>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-navy/10 text-xs uppercase tracking-wide text-navy-2/70">
                    <th className="py-2.5 pr-4">Siswa</th>
                    {gb.columns.map((c) => (
                      <th key={c.id} className="px-3 py-2.5 text-center">
                        <Link href={c.href} className="block max-w-[140px] truncate text-navy hover:underline" title={c.title}>
                          {c.kind === 'quiz' ? '🎯 ' : '📝 '}{c.title}
                        </Link>
                        <span className="text-[10px] font-normal text-navy-2/60">maks {c.maxPoints}</span>
                      </th>
                    ))}
                    <th className="py-2.5 pl-4 text-right text-navy">Rata-rata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy/5">
                  {gb.rows.map((r) => (
                    <tr key={r.member.id} className="hover:bg-sky-light/30">
                      <td className="py-2.5 pr-4">
                        <Link href={`/guru/siswa/${r.member.id}`} className="flex items-center gap-2.5 font-semibold text-navy hover:underline">
                          <Avatar name={r.member.name} size={30} tone="sky" />
                          <span className="truncate">{r.member.name}</span>
                        </Link>
                      </td>
                      {gb.columns.map((c) => {
                        const cell = r.cells[c.id]!;
                        const tone =
                          cell.status === 'graded'
                            ? (cell.normalized ?? 0) >= 75 ? 'text-green-800 bg-green-50' : 'text-amber-800 bg-amber-50'
                            : cell.status === 'late'
                              ? 'text-rose-700 bg-rose-50'
                              : cell.status === 'submitted'
                                ? 'text-sky-800 bg-sky-light/70'
                                : 'text-navy-2/50';
                        return (
                          <td key={c.id} className="px-2 py-2.5 text-center">
                            <Link href={cell.href} className={`inline-block rounded-lg px-2.5 py-1 text-xs font-semibold transition hover:ring-1 hover:ring-navy/20 ${tone}`}>
                              {cell.display}
                            </Link>
                          </td>
                        );
                      })}
                      <td className="py-2.5 pl-4 text-right font-extrabold text-navy">{fmtNum(r.average)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-navy/10 bg-brand-bg font-bold text-navy">
                    <td className="py-2.5 pr-4 text-xs uppercase tracking-wide text-navy-2">Rata-rata per item</td>
                    {gb.columns.map((c) => (
                      <td key={c.id} className="px-3 py-2.5 text-center text-xs">{fmtNum(c.average)}</td>
                    ))}
                    <td className="py-2.5 pl-4 text-right text-sm text-brand-green">{fmtNum(gb.classAverage)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="mt-4 text-xs text-navy-2/70">
              Rata-rata hanya menghitung item yang sudah dinilai. Klik sel untuk membuka pengumpulan tugas atau review jawaban kuis siswa.
            </p>
          </>
        )}
      </Card>
    </div>
  );
}
