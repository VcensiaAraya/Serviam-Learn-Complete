// EDIT THIS FILE to replace the demo identities with real people, then run `npm run seed`.
// The shared password comes from SEED_DEMO_PASSWORD in .env.local (never hard-code real passwords here).
export const teachers = [
  { email: 'guru1@demo.com', name: 'Guru Demo 1' },
  { email: 'guru2@demo.com', name: 'Guru Demo 2' },
];
export const students = [
  { email: 'siswa1@demo.com', name: 'Siswa Demo 1' },
  { email: 'siswa2@demo.com', name: 'Siswa Demo 2' },
  { email: 'siswa3@demo.com', name: 'Siswa Demo 3' },
  { email: 'siswa4@demo.com', name: 'Siswa Demo 4' },
  { email: 'siswa5@demo.com', name: 'Siswa Demo 5' },
];
// One class per teacher. `members` = students already enrolled. siswa5 (and siswa4 in class A)
// are deliberately NOT enrolled so the "Gabung kelas" (join by code) flow can be demonstrated.
export const classes = [
  { teacher: 'guru1@demo.com', name: 'Karya Ilmiah — Kelas Demo A', subject: 'Bahasa Indonesia',
    description: 'Kelas demo milik Guru Demo 1.', members: ['siswa1@demo.com', 'siswa2@demo.com', 'siswa3@demo.com'] },
  { teacher: 'guru2@demo.com', name: 'Karya Ilmiah — Kelas Demo B', subject: 'Bahasa Indonesia',
    description: 'Kelas demo milik Guru Demo 2.', members: ['siswa3@demo.com', 'siswa4@demo.com'] },
];
