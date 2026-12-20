// Copied verbatim from the original Serviam Learn site (reflection page: `M`, `C` and the 5 card headings).
// Used here only to LABEL a student's saved reflection for teachers; Phase 5 reuses it for the ported page.
export const MOODS: [string, string][] = [['🤩', 'Paham banget'], ['🙂', 'Cukup paham'], ['🤔', 'Masih ragu'], ['😵', 'Butuh bantuan']];
export const CHECKS = [
  'Menjelaskan pengertian dan ciri karya ilmiah',
  'Membedakan jenis-jenis karya ilmiah',
  'Menyebutkan sistematika karya ilmiah',
  'Memakai bahasa baku dan kalimat efektif',
  'Menulis kutipan dan daftar pustaka',
];
export const REFLECTION_PROMPTS = [
  'Hal paling menarik yang aku pelajari',
  'Hal yang masih membingungkan',
  'Topik yang ingin aku teliti',
  'Bagaimana karya ilmiahmu nanti bisa bermanfaat bagi sesama?',
];
export const SECTIONS = [
  { key: 'materi', label: 'Materi', icon: '📖' },
  { key: 'video', label: 'Video', icon: '🎬' },
  { key: 'simulasi', label: 'Simulasi', icon: '🧪' },
  { key: 'latihan', label: 'Latihan', icon: '✏️' },
  { key: 'kuis', label: 'Kuis', icon: '🎯' },
  { key: 'pembahasan', label: 'Pembahasan', icon: '💡' },
  { key: 'refleksi', label: 'Refleksi', icon: '🌱' },
] as const;
