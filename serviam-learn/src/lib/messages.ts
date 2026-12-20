// Flash messages are addressed by KEY (query string `?ok=` / `?error=`); arbitrary text is never reflected.
export const OK: Record<string, string> = {
  dibuat: 'Kelas berhasil dibuat. Bagikan kode kelas ke siswa.',
  gabung: 'Berhasil bergabung ke kelas.',
  diperbarui: 'Perubahan disimpan.',
  diarsipkan: 'Kelas diarsipkan. Kelas kini hanya-baca.',
  diaktifkan: 'Kelas diaktifkan kembali.',
  kode: 'Kode kelas baru dibuat. Kode lama tidak berlaku lagi; anggota tidak terpengaruh.',
  keluar: 'Siswa dikeluarkan dari kelas.',
  sesi: 'Sesi presensi dibuat.',
  buka: 'Presensi dibuka.',
  tutup: 'Presensi ditutup. Siswa yang belum presensi ditandai Alpa.',
  checkin: 'Presensi berhasil dicatat.',
  status: 'Status presensi disimpan.',
  // Forum
  post: 'Postingan berhasil diterbitkan.',
  post_hapus: 'Postingan berhasil dihapus.',
  komentar: 'Komentar berhasil ditambahkan.',
  komentar_hapus: 'Komentar dihapus.',
  // Materi
  topik_buat: 'Topik berhasil ditambahkan.',
  topik_edit: 'Topik diperbarui.',
  topik_hapus: 'Topik dan materinya dihapus.',
  materi_buat: 'Materi berhasil ditambahkan.',
  materi_edit: 'Materi berhasil diperbarui.',
  materi_hapus: 'Materi dihapus.',
  // Tugas
  tugas_buat: 'Tugas berhasil dibuat.',
  tugas_edit: 'Tugas diperbarui.',
  tugas_hapus: 'Tugas dihapus.',
  tugas_status: 'Status tugas diperbarui.',
  kumpul: 'Tugas berhasil dikumpulkan.',
  nilai: 'Nilai dan komentar berhasil disimpan.',
  buka_nilai: 'Kunci penilaian dibuka. Siswa kini dapat mengumpulkan ulang.',
  // Kuis
  kuis_buat: 'Kuis berhasil dibuat. Tambahkan soal di bawah ini.',
  kuis_edit: 'Pengaturan kuis disimpan.',
  kuis_hapus: 'Kuis dihapus.',
  soal_tambah: 'Soal ditambahkan.',
  soal_edit: 'Soal diperbarui.',
  soal_hapus: 'Soal dihapus.',
  kuis_kirim: 'Kuis berhasil dikirim dan dinilai!',
};

export const ERR: Record<string, string> = {
  notfound: 'Kode tidak ditemukan',
  joined: 'Kamu sudah tergabung di kelas ini',
  archived: 'Kelas diarsipkan dan hanya-baca.',
  forbidden: 'Kamu tidak memiliki izin untuk aksi ini.',
  invalid: 'Data tidak valid. Periksa kembali isian.',
  closed: 'Presensi belum dibuka atau sudah ditutup.',
  dup: 'Kamu sudah melakukan presensi untuk sesi ini.',
  set: 'Status presensimu sudah ditetapkan oleh guru.',
  file_size: 'Ukuran file melebihi batas maksimal 10 MB.',
  file_type: 'Format file tidak didukung.',
  url_invalid: 'Tautan harus diawali http:// atau https://.',
  upload_failed: 'Gagal mengunggah file. Coba lagi.',
  locked: 'Pengumpulan sudah dinilai dan terkunci.',
  tugas_tutup: 'Tugas sudah ditutup oleh guru.',
  nilai_max: 'Nilai tidak boleh melebihi poin maksimal.',
  soal_terkunci: 'Soal terkunci karena sudah ada siswa yang mengerjakan kuis ini.',
  kuis_sekali: 'Kuis hanya bisa dikerjakan sekali.',
  kuis_belum: 'Kuis belum tersedia.',
  kuis_tutup: 'Batas waktu kuis telah berakhir.',
  kuis_kosong: 'Kuis belum memiliki soal.',
  failed: 'Aksi gagal. Coba lagi.',
};

/** Maps a database/RPC error message to a flash key. */
export function errKey(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('kode tidak ditemukan')) return 'notfound';
  if (m.includes('sudah tergabung')) return 'joined';
  if (m.includes('hanya-baca')) return 'archived';
  if (m.includes('belum dibuka') || m.includes('sudah ditutup')) return m.includes('tugas') ? 'tugas_tutup' : 'closed';
  if (m.includes('ditetapkan oleh guru')) return 'set';
  if (m.includes('sudah melakukan')) return 'dup';
  if (m.includes('sudah dinilai dan terkunci')) return 'locked';
  if (m.includes('melebihi poin maksimal')) return 'nilai_max';
  if (m.includes('soal terkunci')) return 'soal_terkunci';
  if (m.includes('hanya bisa dikerjakan sekali')) return 'kuis_sekali';
  if (m.includes('kuis belum tersedia')) return 'kuis_belum';
  if (m.includes('batas waktu kuis')) return 'kuis_tutup';
  if (m.includes('belum memiliki soal')) return 'kuis_kosong';
  if (/tidak diizinkan|row-level security|permission denied|hanya guru|hanya siswa|hanya dapat mengeluarkan/.test(m)) return 'forbidden';
  if (/text_len|title_len|check constraint|invalid input/.test(m)) return 'invalid';
  return 'failed';
}
