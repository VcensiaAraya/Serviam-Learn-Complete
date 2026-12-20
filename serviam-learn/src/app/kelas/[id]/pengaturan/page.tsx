import { notFound } from 'next/navigation';
import { Badge, Card } from '@/components/ui';
import { ConfirmButton, CopyButton } from '@/components/client-bits';
import Flash from '@/components/flash';
import { getClassPage } from '@/lib/class-context';

export const metadata = { title: 'Pengaturan Kelas — Serviam Learn' };
export const dynamic = 'force-dynamic';
const input = 'w-full rounded-xl border border-navy/15 bg-white px-4 py-3 text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30 disabled:bg-slate-50 disabled:text-navy-2/60';

export default async function SettingsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [{ id }, sp] = [await params, await searchParams];
  const { cls } = await getClassPage(id);
  if (cls.role !== 'teacher') notFound();
  const a = cls.archived;
  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Informasi kelas">
          <form method="post" action={`/kelas/${id}/edit`} className="space-y-4">
            <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Nama kelas</span><input name="name" defaultValue={cls.name} required maxLength={100} disabled={a} className={input} /></label>
            <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Mata pelajaran</span><input name="subject" defaultValue={cls.subject} required maxLength={100} disabled={a} className={input} /></label>
            <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Deskripsi</span><textarea name="description" defaultValue={cls.description ?? ''} rows={3} maxLength={1000} disabled={a} className={input} /></label>
            <button type="submit" disabled={a} className="rounded-xl bg-navy px-5 py-2.5 font-bold text-white transition hover:bg-navy-2 disabled:cursor-not-allowed disabled:opacity-50">Simpan perubahan</button>
            {a && <p className="text-sm text-amber-700">Kelas diarsipkan — aktifkan kembali untuk mengedit.</p>}
          </form>
        </Card>
        <div className="space-y-6">
          <Card title="Kode kelas">
            <div className="flex flex-wrap items-center gap-3"><span className="rounded-xl bg-sky-light px-4 py-2 font-mono text-2xl font-extrabold tracking-[0.3em] text-navy">{cls.code}</span>{cls.code && <CopyButton text={cls.code} />}</div>
            <p className="mt-3 text-sm text-navy-2/80">Membuat ulang kode mengganti kode ini. Kode lama tidak berlaku lagi; anggota yang sudah bergabung tidak terpengaruh.</p>
            <form method="post" action={`/kelas/${id}/kode`} className="mt-4"><ConfirmButton disabled={a} message="Buat ulang kode kelas? Kode lama tidak akan berlaku lagi."
              className="rounded-xl bg-white px-4 py-2 font-bold text-navy ring-1 ring-navy/20 transition hover:bg-sky-light disabled:cursor-not-allowed disabled:opacity-50">🔄 Buat ulang kode</ConfirmButton></form>
          </Card>
          <Card title={a ? 'Kelas diarsipkan' : 'Arsipkan kelas'}>
            <p className="mb-4 text-sm text-navy-2/80">{a ? 'Kelas ini hanya-baca. Aktifkan kembali untuk membuka sesi presensi dan mengubah data.'
              : 'Kelas yang diarsipkan pindah ke daftar arsip dan menjadi hanya-baca (tidak bisa dihapus). Kamu bisa mengaktifkannya kembali kapan saja.'}</p>
            <form method="post" action={`/kelas/${id}/arsip`}><input type="hidden" name="archived" value={a ? 'false' : 'true'} />
              {a ? <button type="submit" className="rounded-xl bg-brand-green px-5 py-2.5 font-bold text-white transition hover:brightness-110">♻️ Aktifkan kembali</button>
                : <ConfirmButton message="Arsipkan kelas ini? Semua aksi tulis akan dikunci sampai kelas diaktifkan kembali." className="rounded-xl bg-amber-500 px-5 py-2.5 font-bold text-white transition hover:brightness-110">🗄️ Arsipkan kelas</ConfirmButton>}
            </form>
            {a && <p className="mt-3"><Badge tone="amber">Status: diarsipkan</Badge></p>}
          </Card>
        </div>
      </div>
    </>
  );
}
