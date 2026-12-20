import AppShell from '@/components/app-shell';
import KaryaFrame from '@/components/karya-frame';
import { Alert, Badge } from '@/components/ui';
import { requireProfile } from '@/lib/auth';

export const metadata = { title: 'Belajar Karya Ilmiah — Serviam Learn' };
export const dynamic = 'force-dynamic';

export default async function LearnPage() {
  const profile = await requireProfile();
  const isPreview = profile.role === 'teacher';
  return (
    <AppShell profile={profile}>
      {isPreview && (
        <div className="mb-4">
          <Alert kind="info">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-navy">Mode Pratinjau Guru (Hanya-Baca)</span>
                <span className="ml-2 text-navy-2/80">
                  Anda dapat meninjau seluruh materi, video, simulasi, latihan, soal kuis, dan refleksi Karya Ilmiah tanpa mengubah progres atau data siswa.
                </span>
              </div>
              <Badge tone="sky">Hanya-baca</Badge>
            </div>
          </Alert>
        </div>
      )}
      <div className="overflow-hidden rounded-card bg-white shadow-card ring-1 ring-navy/5">
        <KaryaFrame />
      </div>
    </AppShell>
  );
}
