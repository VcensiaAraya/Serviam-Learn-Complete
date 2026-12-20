// Phase 5 end-to-end: original Karya Ilmiah content, DB-backed progress/quiz/reflection, security, attendance decisions.
import fs from 'node:fs';
import vm from 'node:vm';
import { ID, check, finish, has, login, q, rest, text, token, Browser } from './lib.mjs';

// ---- ground truth comes from the ORIGINAL file, never retyped here ----
const orig = fs.readFileSync('legacy/Website_Belajar_Karya_Ilmiah.original.html', 'utf8');
const grab = (from, to) => { const i = orig.indexOf(from), j = orig.indexOf(to, i); return vm.runInNewContext('(' + orig.slice(i + from.length, j) + ')'); };
const QQ = vm.runInNewContext('(' + orig.slice(orig.indexOf('const Q=') + 8, orig.indexOf(']];', orig.indexOf('const Q=')) + 2) + ')');
const V = grab('const V=', ";\n$('#vids')"), D = grab('const D=', ';\nlet di'), L = grab('const L=', ';\nfunction renderDrills'), M = grab('const M=', ';\nconst C='), C = grab('const C=', ';\nlet R='), ORDER = grab('const ORDER=', ';\nlet pos');
const NOTE_OLD = 'Catatanmu tersimpan di perangkat ini.', NOTE_NEW = 'Catatanmu tersimpan di akunmu dan dapat dibaca gurumu.';
const stateOf = (html) => JSON.parse(html.match(/const SV=(\{.*?\});\nconst store=\{get\(k,d\)\{return SV/s)[1]);

const [t1, t2, s1, s2, s4, s5] = await Promise.all(['guru1', 'guru2', 'siswa1', 'siswa2', 'siswa4', 'siswa5'].map((n) => login(`${n}@demo.com`)));
const anon = new Browser();
const rows = (sql, p) => q(sql, p);
const count = async (sql, p) => (await q(sql, p))[0].n;

// ================= A. the served page IS the original =================
{ const r = await s5.req('/belajar/konten'); const h = r.text;
  check('learning page served to a student (200, no-store, same-origin framing, strict CSP)', r.status === 200 && r.headers.get('cache-control') === 'no-store' && r.headers.get('x-frame-options') === 'SAMEORIGIN'
    && /frame-ancestors 'self'/.test(r.headers.get('content-security-policy')) && /frame-src https:\/\/www\.youtube-nocookie\.com/.test(r.headers.get('content-security-policy')));
  check('page <title> and 8 sections present', has(h, '<title>Serviam Learn — Karya Ilmiah | Bahasa Indonesia Kelas XI</title>') && ['beranda', 'materi', 'video', 'simulasi', 'latihan', 'kuis', 'pembahasan', 'refleksi'].every((p) => has(h, `id="p-${p}"`)));
  const main = (x) => x.slice(x.indexOf('<main'), x.indexOf('</main>'));
  check('<main> markup (all lessons, tables, examples, prompts) is byte-identical to the original except the documented note', main(h) === main(orig).replace(NOTE_OLD, NOTE_NEW));
  check('6 videos: original IDs + titles + descriptions', V.length === 6 && V.every((v) => has(h, `'${v[0]}'`) && has(h, v[2]) && has(h, v[3])));
  check('simulations: sort order (7), detective cases (8), bibliography form', ORDER.every((o) => has(h, `'${o}'`)) && D.every((d) => has(h, d[0]) && has(h, d[2])) && has(h, 'id="bOut"'));
  check('6 practice drills with hints', L.every((l) => has(h, l.q) && has(h, l.h)));
  check('15 quiz questions + 5 options each present verbatim', QQ.length === 15 && QQ.every((x) => has(h, JSON.stringify(x[0])) && x[1].every((o) => has(h, JSON.stringify(o)))));
  check('reflection: moods, 5-item checklist, 4 text prompts', M.every((m) => has(h, m[1])) && C.every((c) => has(h, c)) && ['id="t1"', 'id="t2"', 'id="t3"', 'id="t4"'].every((x) => has(h, x)));
  const shippedQ = vm.runInNewContext(h.slice(h.indexOf('const Q=') + 8, h.indexOf('];', h.indexOf('const Q=')) + 1));
  check('ANSWER KEY NOT SHIPPED: Q entries are [question, options] only', shippedQ.length === 15 && shippedQ.every((x) => x.length === 2));
  check('ANSWER EXPLANATIONS NOT SHIPPED before finishing', QQ.every((x) => !has(h, x[3])));
  check('no localStorage; no q[2]/q[3] access', !/localStorage/.test(h) && !/\bq\[[23]\]/.test(h));
  const st = stateOf(h); check('fresh student state: nothing done, 15 unanswered, not finished, no review', Object.keys(st.done).length === 0 && st.ans.length === 15 && st.ans.every((x) => x === null) && st.fin === false && st.rev === null);
  check('anonymous cannot get the page (login redirect)', (await anon.req('/belajar/konten')).location === '/login');
  const tp = await t1.req('/belajar'); const tk = await t1.req('/belajar/konten');
  check('teacher opens /belajar in read-only preview mode (no student data, no answer keys)', tp.status === 200 && has(text(tp.text), 'Mode Pratinjau Guru') && tk.status === 200 && stateOf(tk.text).preview === true && stateOf(tk.text).rev === null && QQ.every((x) => !has(tk.text, x[3])));
  const pg = await s5.req('/belajar'); check('student shell page embeds the learning page + has Belajar nav', pg.status === 200 && has(pg.text, 'src="/belajar/konten"') && has(text(pg.text), 'Belajar') && has(pg.headers.get('x-frame-options') ?? '', 'DENY'));
  check('state JSON cannot break out of the script tag', !/<\/script>\s*<script>alert/.test(h));
}

// ================= B. progress API =================
{ const P = (b, o, body) => b.api('/belajar/api/progress', body, o);
  let r = await P(anon, { }, { section: 'materi' }); check('anonymous progress call -> 401', r.status === 401);
  r = await P(t1, {}, { section: 'materi' }); check('teacher cannot record learning progress (403)', r.status === 403);
  r = await P(s5, { origin: 'http://evil.example' }, { section: 'materi' }); check('cross-origin progress call rejected (CSRF)', r.status === 403);
  for (const bad of ['hack', '', 'MATERI', 7, null]) { r = await P(s5, {}, { section: bad }); if (r.status !== 400) check(`invalid section ${JSON.stringify(bad)} rejected`, false, String(r.status)); }
  check('invalid sections rejected (400)', true);
  r = await P(s5, {}, { section: 'materi' }); check('record "materi"', r.status === 200 && r.ok);
  r = await P(s5, {}, { section: 'materi' }); check('recording twice is idempotent (one row)', r.status === 200 && await count('select count(*)::int n from learning_progress where student_id=$1 and section_key=$2', [ID('b5'), 'materi']) === 1);
  for (const sec of ['video', 'simulasi', 'latihan']) { r = await P(s5, {}, { section: sec }); if (r.status !== 200) check(`record ${sec}`, false, JSON.stringify(r)); }
  check('video/simulasi/latihan recorded', await count('select count(*)::int n from learning_progress where student_id=$1', [ID('b5')]) === 4);
  for (const [sec, msg] of [['kuis', 'Selesaikan kuis'], ['pembahasan', 'Selesaikan kuis'], ['refleksi', 'Simpan refleksi']]) { r = await P(s5, {}, { section: sec }); check(`"${sec}" refused until the real activity is done`, r.status === 409 && has(r.message, msg), JSON.stringify(r)); }
}

// ================= C. original quiz: server-side answers, scoring, review, latest-attempt-only =================
const key = QQ.map((x) => x[2]), expl = QQ.map((x) => x[3]);
const wrong = (i) => (key[i] + 1) % 5;
{ const A = (b, body, o) => b.api('/belajar/api/jawaban', body, o);
  let r = await A(s5, { q: 0, choice: 1 }); check('invalid question numbers rejected', r.status === 400 && (await A(s5, { q: 16, choice: 1 })).status === 400 && (await A(s5, { q: 1.5, choice: 1 })).status === 400 && (await A(s5, { q: '1', choice: 1 })).status === 400);
  check('invalid choices rejected', (await A(s5, { q: 1, choice: 5 })).status === 400 && (await A(s5, { q: 1, choice: -1 })).status === 400 && (await A(s5, { q: 1, choice: 'a' })).status === 400);
  check('teacher cannot save answers', (await A(t1, { q: 1, choice: 1 })).status === 403);
  r = await s5.api('/belajar/api/kuis/selesai'); check('finish with no answers refused', r.status === 409 && has(r.message, 'Jawab semua soal'), JSON.stringify(r));
  for (let i = 0; i < 14; i++) { r = await A(s5, { q: i + 1, choice: i < 12 ? key[i] : wrong(i) }); if (r.status !== 200) check(`save answer ${i + 1}`, false, JSON.stringify(r)); }
  r = await s5.api('/belajar/api/kuis/selesai'); check('finish with 14/15 answered refused (original UI rule)', r.status === 409);
  check('attempt exists, unfinished, 14 answers stored', (await rows('select finished from karya_quiz_attempts where student_id=$1', [ID('b5')]))[0]?.finished === false && await count('select count(*)::int n from karya_quiz_answers a join karya_quiz_attempts t on t.id=a.attempt_id where t.student_id=$1', [ID('b5')]) === 14);
  await A(s5, { q: 1, choice: wrong(0) }); await A(s5, { q: 1, choice: key[0] });
  check('changing an answer overwrites (still one row per question)', await count('select count(*)::int n from karya_quiz_answers a join karya_quiz_attempts t on t.id=a.attempt_id where t.student_id=$1 and a.question_no=1', [ID('b5')]) === 1);
  await A(s5, { q: 15, choice: wrong(14) });
  const mid = await s5.req('/belajar/konten'); const ms = stateOf(mid.text);
  check('resume mid-quiz: answers restored from DB, still no review/explanations', ms.ans.filter((x) => x !== null).length === 15 && ms.ans[0] === key[0] && ms.fin === false && ms.rev === null && QQ.every((x) => !has(mid.text, x[3])));
  r = await s5.api('/belajar/api/kuis/selesai');
  check('finish scores on the server: 12 correct of 15 = 80', r.status === 200 && Number(r.score) === 80 && r.review?.length === 15, JSON.stringify(r).slice(0, 200));
  check('review = original key + chosen + ORIGINAL explanation for all 15', r.review.every((x, i) => x.k === key[i] && x.a === (i < 12 ? key[i] : wrong(i)) && x.e === expl[i]));
  const att = (await rows('select * from karya_quiz_attempts where student_id=$1', [ID('b5')]))[0];
  check('attempt row: finished, score 80, finished_at set, exactly one attempt row', att.finished && Number(att.score) === 80 && att.finished_at && await count('select count(*)::int n from karya_quiz_attempts where student_id=$1', [ID('b5')]) === 1);
  r = await s5.api('/belajar/api/kuis/selesai'); check('double submit is idempotent (same score)', r.status === 200 && Number(r.score) === 80);
  r = await A(s5, { q: 1, choice: wrong(0) }); check('answers are locked after finishing', r.status === 409 && has(r.message, 'sudah diselesaikan'));
  check('kuis + pembahasan progress now accepted', (await s5.api('/belajar/api/progress', { section: 'kuis' })).status === 200 && (await s5.api('/belajar/api/progress', { section: 'pembahasan' })).status === 200);
  const fin = await s5.req('/belajar/konten'); const fs_ = stateOf(fin.text);
  check('after finishing, reload restores results + review (explanations appear only now)', fs_.fin === true && fs_.rev.length === 15 && fs_.rev[3].e === expl[3] && has(fin.text, expl[3]));
  const other = await s4.req('/belajar/konten'); const os = stateOf(other.text);
  check('another student (s4) gets NONE of s5\'s state, answers or explanations', os.fin === false && os.rev === null && os.ans.every((x) => x === null) && Object.keys(os.done).length === 0 && QQ.every((x) => !has(other.text, x[3])));
  const dashRaw = (await s5.req('/siswa')).text, dash = text(dashRaw);
  check('student dashboard progress comes from the DB: 6 of 7 sections (86%)', has(dash, '6 dari 7 bagian') && has(dash, '86%') && has(dash, 'Modul selesai 6/7'));
  check('student dashboard shows the original-quiz score (80)', /Kuis Karya Ilmiah\s*80/.test(dash), dash.match(/Kuis Karya Ilmiah.{0,40}/)?.[0]);
  check('dashboard has a working "Lanjut belajar" link to /belajar', has(dash, 'Lanjut belajar') && /href="\/belajar"/.test(dashRaw));
  const det = text((await t1.req(`/guru/siswa/${ID('b5')}`)).text); check('teacher (own class) sees progress + quiz result for that student', has(det, 'Selesai · nilai 80') && /Kuis\s*✓ Selesai/.test(det) && /Pembahasan\s*✓ Selesai/.test(det));
  check('other teacher cannot see this student (404)', (await t2.req(`/guru/siswa/${ID('b5')}`)).status === 404);

  // retry: latest attempt only
  r = await s5.api('/belajar/api/kuis/ulangi'); check('retry accepted', r.status === 200);
  check('retry: answers cleared, unfinished, score cleared, SAME single attempt row', await count('select count(*)::int n from karya_quiz_answers a join karya_quiz_attempts t on t.id=a.attempt_id where t.student_id=$1', [ID('b5')]) === 0
    && (await rows('select finished, score from karya_quiz_attempts where student_id=$1', [ID('b5')]))[0].finished === false && await count('select count(*)::int n from karya_quiz_attempts where student_id=$1', [ID('b5')]) === 1);
  const re = await s5.req('/belajar/konten'); check('after retry: explanations/answers withheld again, previous section progress kept (like the original)', stateOf(re.text).fin === false && stateOf(re.text).rev === null && QQ.every((x) => !has(re.text, x[3])) && stateOf(re.text).done.kuis === 1);
  for (let i = 0; i < 15; i++) await A(s5, { q: i + 1, choice: key[i] });
  r = await s5.api('/belajar/api/kuis/selesai'); check('second attempt scored 100; replaces the first (no history kept)', Number(r.score) === 100 && Number((await rows('select score from karya_quiz_attempts where student_id=$1', [ID('b5')]))[0].score) === 100 && await count('select count(*)::int n from karya_quiz_attempts where student_id=$1', [ID('b5')]) === 1);

  // direct API abuse
  const tk5 = await token('siswa5@demo.com'), tk4 = await token('siswa4@demo.com');
  let rr = await rest(tk4, 'karya_quiz_attempts?select=*'); check('s4 cannot read s5\'s attempt via API', (await rr.json()).length === 0);
  rr = await rest(tk4, `karya_quiz_answers?select=*`); check('s4 cannot read s5\'s answers via API', (await rr.json()).length === 0);
  rr = await rest(tk4, `learning_progress?student_id=eq.${ID('b5')}`); check('s4 cannot read s5\'s progress via API', (await rr.json()).length === 0);
  rr = await rest(tk4, 'rpc/get_karya_quiz_review', { method: 'POST', body: '{}' }); check('s4 cannot get a review without finishing (answers stay locked)', !rr.ok && has(JSON.stringify(await rr.json()), 'Selesaikan kuis'));
  rr = await rest(tk5, 'karya_quiz_answers', { method: 'POST', body: JSON.stringify({ attempt_id: att.id, question_no: 1, choice: 1 }) }); check('direct write to answers table denied', !rr.ok);
  rr = await rest(tk5, `karya_quiz_attempts?student_id=eq.${ID('b5')}`, { method: 'PATCH', body: JSON.stringify({ score: 100, finished: true }) }); check('direct edit of attempt/score denied', !rr.ok);
  rr = await rest(tk4, 'learning_progress', { method: 'POST', body: JSON.stringify({ student_id: ID('b4'), section_key: 'kuis' }) }); check('direct REST insert of "kuis" progress without finishing is rejected', !rr.ok);
  rr = await rest(tk4, 'karya_quiz_key?select=*'); check('answer key table unreadable for students', !rr.ok);
}

// ================= D. reflection =================
{ const R = (b, body, o) => b.api('/belajar/api/refleksi', body, o); const ok5 = { m: 1, c: [true, false, true, false, false], t: ['Ternyata sistematis', 'Kutipan', 'Topik tidur', 'Membantu teman'], saved: true };
  check('reflection validation (mood range, checklist length/type, 4 texts, length cap, saved flag, mood required to save)',
    (await R(s5, { ...ok5, m: 9 })).status === 400 && (await R(s5, { ...ok5, c: [true] })).status === 400 && (await R(s5, { ...ok5, c: [1, 0, 1, 0, 0] })).status === 400 && (await R(s5, { ...ok5, t: ['a'] })).status === 400
    && (await R(s5, { ...ok5, t: ['x'.repeat(5001), '', '', ''] })).status === 400 && (await R(s5, { ...ok5, saved: 'yes' })).status === 400 && (await R(s5, { ...ok5, m: -1 })).status === 400);
  check('teacher cannot use the reflection API', (await R(t1, ok5)).status === 403 && (await R(anon, ok5)).status === 401);
  let r = await R(s5, ok5); const row = (await rows('select * from reflections where student_id=$1', [ID('b5')]))[0];
  check('save reflection: DB row with mood, checks, 4 answers, saved_at', r.status === 200 && row.mood === 1 && row.checks.join() === 'true,false,true,false,false' && row.answers[3] === 'Membantu teman' && row.saved_at);
  check('"refleksi" progress now accepted', (await s5.api('/belajar/api/progress', { section: 'refleksi' })).status === 200);
  const st = stateOf((await s5.req('/belajar/konten')).text); check('reload restores the saved reflection', st.ref.m === 1 && st.ref.c[2] === true && st.ref.t[0] === 'Ternyata sistematis');
  const td = text((await t1.req(`/guru/siswa/${ID('b5')}`)).text); check('teacher of the class reads it read-only', has(td, 'Hanya-baca') && has(td, 'Ternyata sistematis') && has(td, 'Membantu teman') && has(td, M[1][1]));
  check('other teacher cannot', (await t2.req(`/guru/siswa/${ID('b5')}`)).status === 404);
  const tkT = await token('guru1@demo.com'); const pr = await rest(tkT, `reflections?student_id=eq.${ID('b5')}`, { method: 'PATCH', body: JSON.stringify({ answers: ['x', 'x', 'x', 'x'] }) }); check('teacher cannot modify it (0 rows)', pr.ok && (await pr.json()).length === 0);
  r = await R(s5, { m: -1, c: [false, false, false, false, false], t: ['', '', '', ''], saved: false }); const cl = (await rows('select * from reflections where student_id=$1', [ID('b5')]))[0];
  check('"Hapus" = blank update (no delete): mood null, answers blank, saved_at null, one row', r.status === 200 && cl.mood === null && cl.answers.every((x) => x === '') && cl.saved_at === null && await count('select count(*)::int n from reflections where student_id=$1', [ID('b5')]) === 1);
  check('teacher now sees "Belum ada refleksi"; previous section progress kept', has(text((await t1.req(`/guru/siswa/${ID('b5')}`)).text), 'Belum ada refleksi') && stateOf((await s5.req('/belajar/konten')).text).done.refleksi === 1);
  check('s4 cannot read s5 reflection via API', (await (await rest(await token('siswa4@demo.com'), `reflections?student_id=eq.${ID('b5')}`)).json()).length === 0);
}

// ================= E. attendance decisions confirmed by the project owner =================
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
{ const [N] = await q(`select id from classes where name like 'Kelas Uji Aktif'`);
  // (5) manual status keeps the original check-in timestamp
  let r = await t1.json(`/kelas/${N.id}/presensi/buat`, { title: 'Sesi Timestamp', date: today, open: 'on' }); const S = r.redirect.match(/presensi\/([0-9a-f-]{36})/)[1];
  await s5.json(`/kelas/${N.id}/presensi/${S}/aksi`, { action: 'checkin' }); const before = (await q('select checked_in_at from attendance_records where session_id=$1 and student_id=$2', [S, ID('b5')]))[0].checked_in_at;
  await t1.json(`/kelas/${N.id}/presensi/${S}/aksi`, { action: 'status', student_id: ID('b5'), status: 'izin' });
  const after = (await q('select status, checked_in_at from attendance_records where session_id=$1 and student_id=$2', [S, ID('b5')]))[0];
  check('manual status change keeps the ORIGINAL check-in timestamp', before && after.status === 'izin' && +after.checked_in_at === +before);
  const dt = text((await t1.req(`/kelas/${N.id}/presensi/${S}`)).text); check('teacher table still shows the check-in time next to the corrected status', /Izin\s+\d{2}[.:]\d{2}/.test(dt), dt.match(/siswa5@demo.com.{0,60}/)?.[0]);

  // (4) eligible-session denominators
  r = await t1.json('/kelas/buat', { name: 'Kelas Denominator', subject: 'Uji' }); const MID = r.redirect.match(/kelas\/([0-9a-f-]{36})/)[1]; const code = (await q('select class_code from classes where id=$1', [MID]))[0].class_code;
  await s5.json('/kelas/gabung', { code });
  r = await t1.json(`/kelas/${MID}/presensi/buat`, { title: 'X1', date: today, open: 'on' }); const X1 = r.redirect.match(/presensi\/([0-9a-f-]{36})/)[1];
  await s5.json(`/kelas/${MID}/presensi/${X1}/aksi`, { action: 'checkin' }); await t1.json(`/kelas/${MID}/presensi/${X1}/aksi`, { action: 'tutup' });
  await s2.json('/kelas/gabung', { code });                                      // joins AFTER X1 closed
  let ix = text((await t1.req(`/kelas/${MID}/presensi`)).text);
  check('late joiner does not deflate a closed session: X1 = 1/1 hadir (100%), not 1/2', /X1[^]*?1\/1 hadir/.test(ix) && /Persentase hadir\s*100%/.test(ix), ix.match(/Persentase.{0,40}/)?.[0]);
  check('late joiner has 0 eligible sessions (recap 0/0, no %)', /siswa2@demo.com\s*0\/0/.test(ix));
  const sd = text((await t1.req(`/kelas/${MID}/presensi/${X1}`)).text); check('closed-session detail: "Peserta sesi 1" and the late joiner shown as Belum presensi', has(sd, 'Peserta sesi 1') && has(sd, 'Belum presensi'));
  const s2p = text((await s2.req(`/kelas/${MID}/presensi`)).text); check('late joiner (student view): no history, no percentage', has(s2p, 'Belum ada catatan presensi'));
  r = await t1.json(`/kelas/${MID}/presensi/buat`, { title: 'X2', date: today, open: 'on' }); const X2 = r.redirect.match(/presensi\/([0-9a-f-]{36})/)[1];
  const open2 = text((await t1.req(`/kelas/${MID}/presensi/${X2}`)).text); check('OPEN session counts every active student (Peserta sesi 2)', has(open2, 'Peserta sesi 2'));
  await s2.json(`/kelas/${MID}/presensi/${X2}/aksi`, { action: 'checkin' }); await t1.json(`/kelas/${MID}/presensi/${X2}/aksi`, { action: 'tutup' });
  ix = text((await t1.req(`/kelas/${MID}/presensi`)).text);
  check('X2 = 1/2 hadir (s5 absent -> alpa); recap: s5 1/2 (50%), s2 1/1 (100%)', /X2[^]*?1\/2 hadir/.test(ix) && /siswa5@demo.com\s*1\/2/.test(ix) && /siswa2@demo.com\s*1\/1/.test(ix), ix.match(/Rekap per siswa.{0,260}/)?.[0]);
  const s5p = text((await s5.req(`/kelas/${MID}/presensi`)).text); check('student percentage uses only their own eligible sessions (50%)', has(s5p, '50%') && has(s5p, '1 hadir dari 2 sesi'));
  check('Izin/Sakit never count as present', (await q(`select count(*)::int n from attendance_records where session_id=$1 and status='izin'`, [S]))[0].n === 1 && !/Persentase hadir\s*100%.*Sesi Timestamp/.test(dt));
}

await finish('PHASE 5 E2E');
