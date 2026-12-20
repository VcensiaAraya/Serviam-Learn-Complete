import { Avatar, Badge, Card, Empty } from '@/components/ui';
import { ConfirmButton, CopyButton } from '@/components/client-bits';
import Flash from '@/components/flash';
import { getClassPage } from '@/lib/class-context';
import { loadMembers } from '@/lib/data/classroom';

export const metadata = { title: 'Anggota — Serviam Learn' };
export const dynamic = 'force-dynamic';

export default async function MembersPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [{ id }, sp] = [await params, await searchParams];
  const { sb, cls } = await getClassPage(id);
  const students = await loadMembers(sb, id);
  const teacher = cls.role === 'teacher';
  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="Guru" className="lg:col-span-1">
          <div className="flex items-center gap-3"><Avatar name={cls.teacherName} size={44} tone="navy" /><div className="font-bold text-navy">{cls.teacherName}</div></div>
          {teacher && cls.code && (<div className="mt-5 border-t border-navy/5 pt-4"><div className="mb-2 text-sm font-semibold text-navy">Kode kelas</div>
            <div className="flex flex-wrap items-center gap-2"><span className="rounded-lg bg-sky-light px-3 py-1.5 font-mono text-lg font-extrabold tracking-[0.25em] text-navy">{cls.code}</span><CopyButton text={cls.code} /></div>
            <p className="mt-2 text-xs text-navy-2/70">Bagikan kode ini agar siswa dapat bergabung.</p></div>)}
        </Card>
        <Card title={`Siswa (${students.length})`} className="lg:col-span-2">
          {students.length === 0 ? <Empty icon="🧑‍🎓" title="Belum ada siswa">{teacher ? 'Bagikan kode kelas agar siswa bisa bergabung.' : 'Belum ada siswa lain di kelas ini.'}</Empty> : (
            <ul className="divide-y divide-navy/5">{students.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-3">
                <Avatar name={s.name} size={40} tone="sky" />
                <div className="min-w-0 flex-1"><div className="truncate font-semibold text-navy">{s.name}</div><div className="truncate text-sm text-navy-2/70">{s.email}</div></div>
                {teacher && (<form method="post" action={`/kelas/${id}/keluarkan`}><input type="hidden" name="student_id" value={s.id} />
                  <ConfirmButton disabled={cls.archived} message={`Keluarkan ${s.name} dari kelas? Datanya tetap tersimpan dan ia dapat bergabung lagi dengan kode.`}
                    className="rounded-lg px-3 py-1.5 text-sm font-bold text-rose-700 ring-1 ring-rose-200 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40">Keluarkan</ConfirmButton></form>)}
              </li>))}</ul>)}
          {teacher && cls.archived && <p className="mt-3"><Badge tone="amber">Kelas diarsipkan: tidak dapat mengeluarkan siswa</Badge></p>}
        </Card>
      </div>
    </>
  );
}
