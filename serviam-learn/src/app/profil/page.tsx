import AppShell from '@/components/app-shell';
import { Alert, Avatar, Badge, Card, PageTitle } from '@/components/ui';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Profil — Serviam Learn' };
export const dynamic = 'force-dynamic';
const OK: Record<string, string> = { nama: 'Nama berhasil diperbarui.', password: 'Password berhasil diubah.' };
const ERR: Record<string, string> = {
  nama: 'Nama harus 2–80 karakter.', pendek: 'Password baru minimal 8 karakter.', beda: 'Konfirmasi password tidak sama.',
  sama: 'Password baru harus berbeda dari yang lama.', lama: 'Password saat ini salah.', gagal: 'Perubahan gagal disimpan. Coba lagi.',
};
const input = 'w-full rounded-xl border border-navy/15 bg-white px-4 py-3 text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30';

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [profile, sp] = [await requireProfile(), await searchParams];
  const supabase = await createClient();
  const { data: mem } = profile.role === 'student'
    ? await supabase.from('classes').select('id, name') : await supabase.from('my_taught_classes').select('id, name');
  const classes = (mem ?? []) as { id: string; name: string }[];

  return (
    <AppShell profile={profile}>
      <PageTitle title="Profil" subtitle="Kelola nama dan password akunmu." />
      <div className="mb-4 space-y-3">{sp.ok && OK[sp.ok] && <Alert kind="ok">{OK[sp.ok]}</Alert>}{sp.error && <Alert kind="error">{ERR[sp.error] ?? ERR.gagal}</Alert>}</div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <div className="flex flex-col items-center text-center"><Avatar name={profile.full_name} size={88} tone={profile.role === 'teacher' ? 'navy' : 'green'} />
            <div className="mt-3 text-lg font-extrabold text-navy">{profile.full_name}</div><div className="text-sm text-navy-2/80">{profile.email}</div>
            <div className="mt-2"><Badge tone={profile.role === 'teacher' ? 'sky' : 'green'}>{profile.role === 'teacher' ? 'Guru' : 'Siswa'}</Badge></div></div>
          <div className="mt-5 border-t border-navy/5 pt-4"><div className="mb-2 text-sm font-semibold text-navy">{profile.role === 'teacher' ? 'Kelas yang dikelola' : 'Kelas yang diikuti'}</div>
            {classes.length ? <ul className="space-y-1 text-sm text-navy-2">{classes.map((c) => <li key={c.id}>• {c.name}</li>)}</ul> : <p className="text-sm text-navy-2/70">Belum ada kelas.</p>}</div>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          <Card title="Informasi akun">
            <form method="post" action="/profil/nama" className="space-y-4">
              <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Nama lengkap</span>
                <input name="full_name" defaultValue={profile.full_name} required minLength={2} maxLength={80} className={input} /></label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Email</span><input value={profile.email} readOnly disabled className={`${input} bg-slate-50 text-navy-2/70`} /></label>
                <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Peran</span><input value={profile.role === 'teacher' ? 'Guru' : 'Siswa'} readOnly disabled className={`${input} bg-slate-50 text-navy-2/70`} /></label></div>
              <button type="submit" className="rounded-xl bg-navy px-5 py-2.5 font-bold text-white transition hover:bg-navy-2">Simpan nama</button>
            </form>
          </Card>
          <Card title="Ubah password">
            <form method="post" action="/profil/password" className="space-y-4">
              <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Password saat ini</span><input name="current" type="password" required autoComplete="current-password" className={input} /></label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Password baru</span><input name="next" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className={input} /></label>
                <label className="block"><span className="mb-1 block text-sm font-semibold text-navy">Ulangi password baru</span><input name="confirm" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className={input} /></label></div>
              <button type="submit" className="rounded-xl bg-brand-green px-5 py-2.5 font-bold text-white transition hover:brightness-110">Ubah password</button>
            </form>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
