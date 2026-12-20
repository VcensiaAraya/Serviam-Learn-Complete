import type { ReactNode } from 'react';
import type { Profile } from '@/lib/auth';
import ShellFrame, { type NavItem } from './shell-frame';

const STUDENT: NavItem[] = [
  { href: '/siswa', label: 'Dashboard', icon: '🏠' },
  { href: '/belajar', label: 'Belajar', icon: '📚' },
  { href: '/profil', label: 'Profil', icon: '👤' },
];
const TEACHER: NavItem[] = [
  { href: '/guru', label: 'Dashboard', icon: '📊' },
  { href: '/guru/analitik', label: 'Analitik', icon: '📈' },
  { href: '/belajar', label: 'Pratinjau Belajar', icon: '👁️' },
  { href: '/profil', label: 'Profil', icon: '👤' },
];

export default function AppShell({ profile, children }: { profile: Profile; children: ReactNode }) {
  const teacher = profile.role === 'teacher';
  return <ShellFrame items={teacher ? TEACHER : STUDENT} teacher={teacher} name={profile.full_name} email={profile.email}>{children}</ShellFrame>;
}
