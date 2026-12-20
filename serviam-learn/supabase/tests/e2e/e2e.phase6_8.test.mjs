// Phase 6-8 end-to-end: Forum & Discussions, Learning Materials (PDF/PPT/DOC/DOCX 10MB + YouTube + links),
// Assignments & Grading/Unlock, Teacher Quizzes (A-D, weights, single-attempt, answer-key secrecy, lock),
// Grades (Nilai), Teacher Analytics, Individual Original-Quiz Answer Review, and Teacher Preview of /belajar.
import { APP, Browser, ID, check, finish, has, login, q, rest, text, token } from './lib.mjs';

const [t1, t2, s1, s2, s4, s5] = await Promise.all(['guru1', 'guru2', 'siswa1', 'siswa2', 'siswa4', 'siswa5'].map((n) => login(`${n}@demo.com`)));
const anon = new Browser();

/** Multipart FormData upload helper over real HTTP with session cookies + CSRF Origin header. */
async function upload(browser, path, fields, fileSpec) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  if (fileSpec) {
    const blob = new Blob([fileSpec.bytes], { type: fileSpec.type ?? 'application/pdf' });
    fd.append(fileSpec.field ?? 'file', blob, fileSpec.name);
  }
  const cookie = [...browser.jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const res = await fetch(APP + path, {
    method: 'POST',
    headers: { cookie, origin: APP, accept: 'application/json' },
    body: fd,
    redirect: 'manual',
  });
  let j = {};
  try { j = await res.json(); } catch {}
  return { status: res.status, ...j };
}

// Create a fresh class owned by t1 with students s1 and s2 enrolled (s4 is NOT a member; t2 is another teacher).
const mk = await t1.json('/kelas/buat', { name: 'Kelas Lengkap P6-8', subject: 'Bahasa Indonesia', description: 'Uji fitur lengkap' });
const CID = mk.redirect.match(/kelas\/([0-9a-f-]{36})/)[1];
const CODE = (await q('select class_code from classes where id=$1', [CID]))[0].class_code;
await s1.json('/kelas/gabung', { code: CODE });
await s2.json('/kelas/gabung', { code: CODE });

// ================= A. FORUM & ANNOUNCEMENTS =================
{
  const def = await s1.req(`/kelas/${CID}`);
  check('default class route redirects to /forum', def.status >= 300 && def.location === `/kelas/${CID}/forum`, `${def.status} ${def.location}`);
  const emptyForum = text((await s1.req(`/kelas/${CID}/forum`)).text);
  check('forum empty state shown cleanly', has(emptyForum, 'Belum ada pengumuman'));

  // Student cannot post teacher announcement
  let r = await s1.json(`/kelas/${CID}/forum/post`, { post_type: 'announcement', body: 'Palsu pengumuman' });
  check('student cannot publish announcement (403)', r.status === 403);

  // Teacher publishes announcement with PDF attachment
  r = await upload(t1, `/kelas/${CID}/forum/post`, { post_type: 'announcement', body: 'Selamat datang di kelas Karya Ilmiah!' }, {
    name: 'silabus.pdf', bytes: Buffer.from('%PDF-1.4 silabus test content'), type: 'application/pdf',
  });
  check('teacher publishes announcement with PDF attachment', r.status === 200 && r.ok, JSON.stringify(r));

  const [ann] = await q('select * from announcements where class_id=$1 and post_type=$2 order by created_at desc limit 1', [CID, 'announcement']);
  check('announcement stored with attachment_kind=file', ann && ann.attachment_kind === 'file' && ann.attachment_name === 'silabus.pdf');

  // Student downloads forum attachment via /api/files; non-member blocked (404 via real storage RLS)
  const dlOk = await s1.req(`/api/files?path=${encodeURIComponent(ann.attachment_ref)}&name=silabus.pdf&download=1`);
  check('active student downloads forum attachment (200, real bytes)', dlOk.status === 200 && dlOk.text.includes('silabus test content'));
  const dlNonMember = await s4.req(`/api/files?path=${encodeURIComponent(ann.attachment_ref)}&name=silabus.pdf`);
  check('non-member cannot download forum file (404 via storage RLS)', dlNonMember.status === 404);
  const dlOtherTeacher = await t2.req(`/api/files?path=${encodeURIComponent(ann.attachment_ref)}&name=silabus.pdf`);
  check('other teacher cannot download forum file (404 via storage RLS)', dlOtherTeacher.status === 404);
  const dlAnon = await anon.req(`/api/files?path=${encodeURIComponent(ann.attachment_ref)}`);
  check('anonymous cannot access /api/files (401)', dlAnon.status === 401);
  const dlTraversal = await s1.req('/api/files?path=../../etc/passwd');
  check('path traversal rejected (404)', dlTraversal.status === 404);

  // Student creates discussion post + comments
  r = await s1.json(`/kelas/${CID}/forum/post`, { post_type: 'discussion', body: 'Apakah bab 2 perlu minimal 5 referensi?', link: 'https://example.com/panduan' });
  check('active student creates discussion post with link', r.status === 200 && r.ok, JSON.stringify(r));
  const [disc] = await q('select * from announcements where class_id=$1 and post_type=$2', [CID, 'discussion']);
  check('discussion stored with student author', disc && disc.author_id === ID('b1') && disc.post_type === 'discussion');

  // Non-member cannot post discussion or comment
  check('non-member cannot post discussion (403)', (await s4.json(`/kelas/${CID}/forum/post`, { post_type: 'discussion', body: 'spam' })).status === 403);
  check('non-member cannot comment (403)', (await s4.json(`/kelas/${CID}/forum/post/${ann.id}/komentar`, { body: 'spam' })).status === 403);
  check('other teacher cannot post in class (403)', (await t2.json(`/kelas/${CID}/forum/post`, { post_type: 'announcement', body: 'hijack' })).status === 403);

  // Student s2 comments on s1's discussion; s2 cannot delete s1's discussion; teacher CAN moderate
  r = await s2.json(`/kelas/${CID}/forum/post/${disc.id}/komentar`, { body: 'Biasanya minimal 5 sumber ilmiah!' });
  check('classmate comments on discussion', r.status === 200 && r.ok);
  const [com] = await q('select * from comments where announcement_id=$1', [disc.id]);
  check('student s1 cannot delete s2 comment (403)', (await s1.json(`/kelas/${CID}/forum/komentar/${com.id}/hapus`)).status === 403);
  check('student s2 cannot delete s1 discussion (403)', (await s2.json(`/kelas/${CID}/forum/post/${disc.id}/hapus`)).status === 403);

  const forumHtml = text((await s1.req(`/kelas/${CID}/forum`)).text);
  check('forum renders announcement, student discussion, comment, author names', has(forumHtml, 'Selamat datang di kelas Karya Ilmiah!') && has(forumHtml, 'Apakah bab 2 perlu minimal 5 referensi?') && has(forumHtml, 'Biasanya minimal 5 sumber ilmiah!'));

  // Teacher deletes comment and keeps/moderates discussion
  check('teacher moderates/deletes student comment', (await t1.json(`/kelas/${CID}/forum/komentar/${com.id}/hapus`)).status === 200);
  check('comment deleted from DB', (await q('select count(*)::int n from comments where id=$1', [com.id]))[0].n === 0);
}

// ================= B. LEARNING MATERIALS MANAGEMENT =================
let TOPIC_ID;
{
  // Student cannot create topics or materials
  check('student cannot create topic (403)', (await s1.json(`/kelas/${CID}/materi/topik`, { action: 'create', name: 'Hack' })).status === 403);
  check('other teacher cannot create topic (403)', (await t2.json(`/kelas/${CID}/materi/topik`, { action: 'create', name: 'Hack' })).status === 403);

  let r = await t1.json(`/kelas/${CID}/materi/topik`, { action: 'create', name: 'Topik 1: Metodologi Penelitian' });
  check('teacher creates topic', r.status === 200 && r.ok);
  TOPIC_ID = (await q('select id from topics where class_id=$1', [CID]))[0].id;

  // Reject disallowed file type (.html) and >10 MB upload
  r = await upload(t1, `/kelas/${CID}/materi/item`, { action: 'create', topic_id: TOPIC_ID, title: 'XSS', kind: 'file' }, {
    name: 'evil.html', bytes: Buffer.from('<script>alert(1)</script>'), type: 'text/html',
  });
  check('disallowed material extension (.html) rejected (400)', r.status === 400 && r.error === 'file_type', JSON.stringify(r));

  r = await upload(t1, `/kelas/${CID}/materi/item`, { action: 'create', topic_id: TOPIC_ID, title: 'Terlalu Besar', kind: 'file' }, {
    name: 'huge.pdf', bytes: Buffer.alloc(10 * 1024 * 1024 + 5, 65), type: 'application/pdf',
  });
  check('material file > 10 MB rejected (400)', r.status === 400 && r.error === 'file_size', JSON.stringify(r));

  // Upload valid DOCX and PDF materials
  r = await upload(t1, `/kelas/${CID}/materi/item`, { action: 'create', topic_id: TOPIC_ID, title: 'Panduan Penulisan PDF', description: 'Baca sebelum kelas', kind: 'file' }, {
    name: 'panduan.pdf', bytes: Buffer.from('%PDF-1.4 panduan karya ilmiah'), type: 'application/pdf',
  });
  check('teacher uploads PDF material (<= 10MB)', r.status === 200 && r.ok, JSON.stringify(r));

  r = await upload(t1, `/kelas/${CID}/materi/item`, { action: 'create', topic_id: TOPIC_ID, title: 'Template Makalah DOCX', kind: 'file' }, {
    name: 'template.docx', bytes: Buffer.from('PK\x03\x04 docx sample bytes'), type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  check('teacher uploads DOCX material', r.status === 200 && r.ok, JSON.stringify(r));

  // Add YouTube video + external link material; reject javascript: URL
  r = await t1.json(`/kelas/${CID}/materi/item`, { action: 'create', topic_id: TOPIC_ID, title: 'Bad URL', kind: 'link', url: 'javascript:alert(1)' });
  check('javascript: URL rejected (400)', r.status === 400 && r.error === 'url_invalid');

  r = await t1.json(`/kelas/${CID}/materi/item`, { action: 'create', topic_id: TOPIC_ID, title: 'Video Metodologi', kind: 'link', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  check('teacher adds YouTube material', r.status === 200 && r.ok);

  r = await t1.json(`/kelas/${CID}/materi/item`, { action: 'create', topic_id: TOPIC_ID, title: 'Referensi KBBI', kind: 'link', url: 'https://kbbi.kemdikbud.go.id' });
  check('teacher adds external link material', r.status === 200 && r.ok);

  // Student views materials page (YouTube iframe embed + download links), downloads PDF, cannot delete
  const matPage = await s1.req(`/kelas/${CID}/materi`);
  check('student sees materials + embedded YouTube nocookie iframe', matPage.status === 200 && has(matPage.text, 'youtube-nocookie.com/embed/dQw4w9WgXcQ') && has(text(matPage.text), 'Panduan Penulisan PDF') && has(text(matPage.text), 'Template Makalah DOCX'));

  const [pdfMat] = await q('select * from materials where topic_id=$1 and title=$2', [TOPIC_ID, 'Panduan Penulisan PDF']);
  const dlMat = await s1.req(`/api/files?path=${encodeURIComponent(pdfMat.content)}&name=panduan.pdf&download=1`);
  check('student downloads material PDF via /api/files', dlMat.status === 200 && dlMat.text.includes('panduan karya ilmiah'));
  check('student cannot delete material (403)', (await s1.json(`/kelas/${CID}/materi/item`, { action: 'delete', material_id: pdfMat.id })).status === 403);

  // Teacher edits material title
  r = await t1.json(`/kelas/${CID}/materi/item`, { action: 'edit', material_id: pdfMat.id, topic_id: TOPIC_ID, title: 'Panduan Penulisan (Revisi)', description: 'Updated', kind: 'file' });
  check('teacher edits material metadata without replacing file', r.status === 200 && (await q('select title from materials where id=$1', [pdfMat.id]))[0].title === 'Panduan Penulisan (Revisi)');
}

// ================= C. ASSIGNMENTS & GRADING / LOCK / UNLOCK =================
let ASG_ID, ASG_LATE_ID;
{
  const futureIso = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
  const pastIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

  check('student cannot create assignment (403)', (await s1.json(`/kelas/${CID}/tugas/buat`, { title: 'Hack', instructions: 'x', deadline: futureIso, max_points: '100' })).status === 403);

  let r = await upload(t1, `/kelas/${CID}/tugas/buat`, { title: 'Tugas Proposal Bab 1', instructions: 'Buat latar belakang dan rumusan masalah.', deadline: futureIso, max_points: '50', topic_id: TOPIC_ID }, {
    name: 'rubrik.pdf', bytes: Buffer.from('%PDF-1.4 rubrik penilaian'), type: 'application/pdf',
  });
  check('teacher creates assignment with max_points=50 and attachment', r.status === 200 && /\/tugas\/[0-9a-f-]{36}/.test(r.redirect ?? ''), JSON.stringify(r));
  ASG_ID = r.redirect.match(/tugas\/([0-9a-f-]{36})/)[1];

  r = await t1.json(`/kelas/${CID}/tugas/buat`, { title: 'Tugas Tenggat Lewat', instructions: 'Kumpulkan segera.', deadline: pastIso, max_points: '100' });
  ASG_LATE_ID = r.redirect.match(/tugas\/([0-9a-f-]{36})/)[1];

  // Student s1 submits PDF file; s1 can download own submission; s2 CANNOT download s1's submission (Storage RLS!)
  r = await upload(s1, `/kelas/${CID}/tugas/${ASG_ID}/kumpul`, { content_kind: 'file' }, {
    name: 'proposal-s1.pdf', bytes: Buffer.from('%PDF-1.4 proposal rahasia siswa 1'), type: 'application/pdf',
  });
  check('student s1 uploads PDF submission', r.status === 200 && r.ok, JSON.stringify(r));
  const [sub1] = await q('select * from submissions where assignment_id=$1 and student_id=$2', [ASG_ID, ID('b1')]);
  check('on-time submission marked is_late=false', sub1 && sub1.is_late === false && sub1.file_name === 'proposal-s1.pdf');

  check('s1 downloads own submission file (200)', (await s1.req(`/api/files?path=${encodeURIComponent(sub1.content)}&name=proposal-s1.pdf`)).status === 200);
  check('class teacher t1 downloads s1 submission file (200)', (await t1.req(`/api/files?path=${encodeURIComponent(sub1.content)}&name=proposal-s1.pdf`)).status === 200);
  check('classmate s2 BLOCKED from downloading s1 submission file (404 via storage RLS)', (await s2.req(`/api/files?path=${encodeURIComponent(sub1.content)}`)).status === 404);
  check('other teacher t2 BLOCKED from downloading s1 submission file (404)', (await t2.req(`/api/files?path=${encodeURIComponent(sub1.content)}`)).status === 404);

  // Student replaces ungraded submission
  r = await s1.json(`/kelas/${CID}/tugas/${ASG_ID}/kumpul`, { content_kind: 'link', link: 'https://docs.example.com/proposal-s1-v2' });
  check('student replaces ungraded submission with link', r.status === 200 && (await q('select content from submissions where id=$1', [sub1.id]))[0].content === 'https://docs.example.com/proposal-s1-v2');

  // Late submission automatically flagged is_late=true
  r = await s1.json(`/kelas/${CID}/tugas/${ASG_LATE_ID}/kumpul`, { content_kind: 'link', link: 'https://docs.example.com/terlambat' });
  check('late submission accepted and flagged is_late=true', r.status === 200 && (await q('select is_late from submissions where assignment_id=$1 and student_id=$2', [ASG_LATE_ID, ID('b1')]))[0].is_late === true);

  // Teacher closes assignment -> s2 blocked; re-opens -> s2 allowed
  await t1.json(`/kelas/${CID}/tugas/${ASG_ID}/edit`, { action: 'status', status: 'closed' });
  check('closed assignment rejects new submission from s2', (await s2.json(`/kelas/${CID}/tugas/${ASG_ID}/kumpul`, { content_kind: 'link', link: 'https://x.id' })).status === 400);
  await t1.json(`/kelas/${CID}/tugas/${ASG_ID}/edit`, { action: 'status', status: 'open' });

  // Teacher grades s1: rejects > max_points (51 > 50); accepts 40/50 (= 80 normalized) + feedback
  check('student cannot grade own submission (403)', (await s1.json(`/kelas/${CID}/tugas/${ASG_ID}/nilai`, { submission_id: sub1.id, score: '50', teacher_comment: 'hack' })).status === 403);
  r = await t1.json(`/kelas/${CID}/tugas/${ASG_ID}/nilai`, { submission_id: sub1.id, score: '51', teacher_comment: 'kebesaran' });
  check('score > max_points rejected (400)', r.status === 400 && r.error === 'nilai_max', JSON.stringify(r));

  r = await t1.json(`/kelas/${CID}/tugas/${ASG_ID}/nilai`, { submission_id: sub1.id, score: '40', teacher_comment: 'Struktur sudah sangat baik!' });
  check('teacher grades submission (40/50) with feedback', r.status === 200 && Number((await q('select score from submissions where id=$1', [sub1.id]))[0].score) === 40);

  // Graded submission is LOCKED against student resubmission
  r = await s1.json(`/kelas/${CID}/tugas/${ASG_ID}/kumpul`, { content_kind: 'link', link: 'https://tamper.id' });
  check('graded submission locked against student resubmission', r.status === 400 && r.error === 'locked', JSON.stringify(r));
  const asgStudentHtml = text((await s1.req(`/kelas/${CID}/tugas/${ASG_ID}`)).text);
  check('student sees score, teacher feedback, and locked notice', has(asgStudentHtml, '40 / 50') && has(asgStudentHtml, 'Struktur sudah sangat baik!') && has(asgStudentHtml, 'terkunci'));

  // Teacher explicitly unlocks -> student can resubmit -> teacher re-grades 45/50 (= 90 normalized)
  r = await t1.json(`/kelas/${CID}/tugas/${ASG_ID}/nilai`, { submission_id: sub1.id, action: 'unlock' });
  check('teacher explicitly unlocks graded submission', r.status === 200 && (await q('select graded_at from submissions where id=$1', [sub1.id]))[0].graded_at === null);
  r = await s1.json(`/kelas/${CID}/tugas/${ASG_ID}/kumpul`, { content_kind: 'link', link: 'https://docs.example.com/proposal-s1-v3' });
  check('student resubmits after explicit teacher unlock', r.status === 200);
  await t1.json(`/kelas/${CID}/tugas/${ASG_ID}/nilai`, { submission_id: sub1.id, score: '45', teacher_comment: 'Revisi sangat memuaskan!' });
}

// ================= D. TEACHER-CREATED QUIZZES =================
let QZ_ID;
{
  let r = await t1.json(`/kelas/${CID}/kuis/buat`, { title: 'Kuis Struktur Karya Ilmiah', description: 'Pilih satu jawaban paling tepat.', hidden: 'on' });
  check('teacher creates hidden quiz', r.status === 200 && /\/kuis\/[0-9a-f-]{36}/.test(r.redirect ?? ''));
  QZ_ID = r.redirect.match(/kuis\/([0-9a-f-]{36})/)[1];

  // Add 2 questions with different weights (1 and 3 -> total weight 4)
  r = await t1.json(`/kelas/${CID}/kuis/${QZ_ID}/soal`, {
    action: 'create', question_text: 'Bagian awal karya ilmiah disebut?',
    option_a: 'Pendahuluan', option_b: 'Lampiran', option_c: 'Daftar Pustaka', option_d: 'Penutup',
    correct_option: 'A', weight: '1',
  });
  check('teacher adds question 1 (weight 1, key A)', r.status === 200);
  r = await t1.json(`/kelas/${CID}/kuis/${QZ_ID}/soal`, {
    action: 'create', question_text: 'Daftar rujukan di akhir makalah disebut?',
    option_a: 'Abstrak', option_b: 'Daftar Pustaka', option_c: 'Kata Pengantar', option_d: 'Hipotesis',
    correct_option: 'B', weight: '3',
  });
  check('teacher adds question 2 (weight 3, key B)', r.status === 200);
  const qs = await q('select id, position from questions where quiz_id=$1 order by position', [QZ_ID]);

  // Hidden quiz invisible & inaccessible to student
  check('hidden quiz invisible on student quiz list', !has(text((await s1.req(`/kelas/${CID}/kuis`)).text), 'Kuis Struktur Karya Ilmiah'));
  check('hidden quiz detail returns 404 to student', (await s1.req(`/kelas/${CID}/kuis/${QZ_ID}`)).status === 404);

  // Teacher shows quiz manually
  await t1.json(`/kelas/${CID}/kuis/${QZ_ID}/edit`, { action: 'show' });
  const preQuiz = await s1.req(`/kelas/${CID}/kuis/${QZ_ID}`);
  check('visible quiz renders for student WITHOUT exposing answer keys', preQuiz.status === 200 && has(text(preQuiz.text), 'Bagian awal karya ilmiah disebut?') && !has(preQuiz.text, '✓ Kunci') && !has(preQuiz.text, 'Kunci:'));

  // Student submits quiz: Q1 wrong (C), Q2 right (B, weight 3/4 = 75)
  r = await s1.json(`/kelas/${CID}/kuis/${QZ_ID}/kirim`, { [`q_${qs[0].id}`]: 'C', [`q_${qs[1].id}`]: 'B' });
  check('student submits quiz and server computes weighted score 75 (3/4)', r.status === 200 && Number((await q('select score from quiz_results where quiz_id=$1 and student_id=$2', [QZ_ID, ID('b1')]))[0].score) === 75);

  // Single-attempt enforced
  r = await s1.json(`/kelas/${CID}/kuis/${QZ_ID}/kirim`, { [`q_${qs[0].id}`]: 'A', [`q_${qs[1].id}`]: 'B' });
  check('second quiz attempt blocked (single-attempt policy)', r.status === 400 && r.error === 'kuis_sekali', JSON.stringify(r));

  // Review & answer key visible ONLY after submission
  const postQuiz = text((await s1.req(`/kelas/${CID}/kuis/${QZ_ID}`)).text);
  check('post-submission page shows score 75 and answer key review', has(postQuiz, '75') && has(postQuiz, 'Pembahasan & kunci jawaban') && has(postQuiz, '✓ Kunci'));

  // Questions are now LOCKED for teacher edits/deletes
  r = await t1.json(`/kelas/${CID}/kuis/${QZ_ID}/soal`, { action: 'delete', question_id: qs[0].id });
  check('questions locked once a student submits', r.status === 400 && r.error === 'soal_terkunci', JSON.stringify(r));

  // Teacher inspects individual student quiz answers
  const tReview = text((await t1.req(`/kelas/${CID}/kuis/${QZ_ID}?siswa=${ID('b1')}`)).text);
  check('teacher reviews individual student quiz answers', has(tReview, 'Review jawaban: Siswa Demo 1') && has(tReview, '75/100') && has(tReview, '✓ Benar (+3)'));
}

// ================= E. GRADES (NILAI) =================
{
  // s1 has: Tugas Proposal = 45/50 -> normalized 90; Tugas Tenggat Lewat = ungraded (excluded!); Kuis = 75 -> avg = (90 + 75)/2 = 82.5
  const sg = text((await s1.req(`/kelas/${CID}/nilai`)).text);
  check('student grade overview shows normalized average 82.5 (graded items only) + teacher feedback', has(sg, '82.5') && has(sg, '45/50') && has(sg, 'Revisi sangat memuaskan!') && has(sg, 'Kuis Struktur Karya Ilmiah'));
  check('student grade page leaks NO other student names', !has(sg, 'Siswa Demo 2'));

  const tg = text((await t1.req(`/kelas/${CID}/nilai`)).text);
  check('teacher gradebook shows matrix, normalized 82.5 for s1, "Belum" for s2, and policy note', has(tg, 'Siswa Demo 1') && has(tg, 'Siswa Demo 2') && has(tg, '82.5') && has(tg, 'Belum') && has(tg, 'Rata-rata hanya menghitung item yang sudah dinilai'));
  check('other teacher cannot view gradebook (404)', (await t2.req(`/kelas/${CID}/nilai`)).status === 404);
}

// ================= F. TEACHER ANALYTICS & INDIVIDUAL ORIGINAL-QUIZ REVIEW =================
{
  const an1 = await t1.req('/guru/analitik');
  const at1 = text(an1.text);
  check('teacher1 analytics renders overview, charts, class comparison, and student performance', an1.status === 200 && has(at1, 'Analitik Pembelajaran') && has(at1, 'Kelas Lengkap P6-8') && has(at1, 'Progres 7 bagian Karya Ilmiah') && has(at1, 'Distribusi nilai kuis') && has(at1, 'Siswa Demo 1'));
  check('teacher1 analytics excludes teacher2 class (Kelas Demo B)', !has(at1, 'Kelas Demo B'));

  const anFiltered = text((await t1.req(`/guru/analitik?kelas=${CID}`)).text);
  check('teacher1 analytics class filter works and excludes non-member s4', has(anFiltered, 'Siswa aktif 2') && has(anFiltered, 'Tugas Proposal Bab 1') && !has(anFiltered, 'Siswa Demo 4'));

  const an2 = text((await t2.req('/guru/analitik')).text);
  check('teacher2 analytics strictly isolated (no Kelas Lengkap P6-8 or s1)', !has(an2, 'Kelas Lengkap P6-8') && !has(an2, 'Siswa Demo 1') && has(an2, 'Kelas Demo B'));

  check('student blocked from /guru/analitik', (await s1.req('/guru/analitik')).location === '/siswa');

  // Individual Student Original Karya Ilmiah Quiz-Answer Review on /guru/siswa/[id]
  // Note: s5 finished the original 15-question quiz in e2e.phase5.test.mjs with score 100 and is in t1's class!
  const s5Det = await t1.req(`/guru/siswa/${ID('b5')}`);
  const s5Text = text(s5Det.text);
  check('teacher1 sees individual student 15-question original quiz answer review + explanations', s5Det.status === 200 && has(s5Text, 'Review jawaban Kuis Karya Ilmiah (15 soal)') && has(s5Text, '15/15 benar') && has(s5Text, 'Pembahasan:'));
  check('teacher2 gets 404 for teacher1 student s5 review page', (await t2.req(`/guru/siswa/${ID('b5')}`)).status === 404);

  // Direct REST security check on get_student_karya_quiz_review RPC
  const tkS1 = await token('siswa1@demo.com'), tkT2 = await token('guru2@demo.com');
  const rpcS1 = await rest(tkS1, 'rpc/get_student_karya_quiz_review', { method: 'POST', body: JSON.stringify({ p_student_id: ID('b5') }) });
  check('student cannot call get_student_karya_quiz_review via REST', !rpcS1.ok);
  const rpcT2 = await rest(tkT2, 'rpc/get_student_karya_quiz_review', { method: 'POST', body: JSON.stringify({ p_student_id: ID('b5') }) });
  check('other teacher cannot call get_student_karya_quiz_review for unrelated student via REST', !rpcT2.ok);
}

// ================= G. ARCHIVED CLASS READ-ONLY ACROSS ALL NEW FEATURES =================
{
  await t1.json(`/kelas/${CID}/arsip`, { archived: 'true' });
  check('archived: teacher cannot post forum announcement', (await t1.json(`/kelas/${CID}/forum/post`, { post_type: 'announcement', body: 'x' })).error === 'archived');
  check('archived: student cannot post discussion', (await s1.json(`/kelas/${CID}/forum/post`, { post_type: 'discussion', body: 'x' })).error === 'archived');
  check('archived: teacher cannot create topic', (await t1.json(`/kelas/${CID}/materi/topik`, { action: 'create', name: 'x' })).error === 'archived');
  check('archived: teacher cannot create quiz', (await t1.json(`/kelas/${CID}/kuis/buat`, { title: 'x' })).error === 'archived');
  check('archived: student can still read forum, materials, assignments, quizzes, grades',
    (await s1.req(`/kelas/${CID}/forum`)).status === 200
    && (await s1.req(`/kelas/${CID}/materi`)).status === 200
    && (await s1.req(`/kelas/${CID}/tugas`)).status === 200
    && (await s1.req(`/kelas/${CID}/kuis`)).status === 200
    && (await s1.req(`/kelas/${CID}/nilai`)).status === 200);
  await t1.json(`/kelas/${CID}/arsip`, { archived: 'false' });
}

await finish('PHASE 6-8 COMPLETE LMS E2E');
