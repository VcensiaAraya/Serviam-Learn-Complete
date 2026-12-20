import type { ReactNode } from 'react';
import AppShell from '@/components/app-shell';
import ClassTabs from '@/components/class-tabs';
import { CopyButton } from '@/components/client-bits';
import { Badge } from '@/components/ui';
import { getClassPage } from '@/lib/class-context';

export default async function ClassLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, cls } = await getClassPage(id);
  const teacher = cls.role === 'teacher';
  const tabs = [
    { href: `/kelas/${id}/forum`, label: 'Forum' },
    { href: `/kelas/${id}/materi`, label: 'Materi' },
    { href: `/kelas/${id}/tugas`, label: 'Tugas' },
    { href: `/kelas/${id}/kuis`, label: 'Kuis' },
    { href: `/kelas/${id}/presensi`, label: 'Presensi' },
    { href: `/kelas/${id}/anggota`, label: 'Anggota' },
    { href: `/kelas/${id}/nilai`, label: 'Nilai' },
    ...(teacher ? [{ href: `/kelas/${id}/pengaturan`, label: 'Pengaturan' }] : []),
  ];
  return (
    <AppShell profile={profile}>
      <header className="rounded-card bg-gradient-to-br from-navy via-navy to-navy-2 p-5 text-white shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-widest text-sky">{cls.subject}</div>
            <h1 className="mt-1 break-words text-2xl font-extrabold sm:text-3xl">{cls.name}</h1>
            <p className="mt-1 text-white/80">Guru: {cls.teacherName}</p>
            {cls.description && <p className="mt-2 max-w-2xl whitespace-pre-wrap break-words text-sm text-white/70">{cls.description}</p>}
          </div>
          <div className="flex flex-col items-end gap-2">
            {cls.archived && <Badge tone="amber">Diarsipkan · hanya-baca</Badge>}
            {teacher && cls.code && (
              <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2">
                <span className="text-xs text-white/70">Kode kelas</span>
                <span className="font-mono text-lg font-extrabold tracking-[0.25em]">{cls.code}</span>
                <CopyButton text={cls.code} />
              </div>
            )}
          </div>
        </div>
      </header>
      <div className="mt-4"><ClassTabs tabs={tabs} /></div>
      <div className="mt-5">{children}</div>
    </AppShell>
  );
}
