// Phase 4 end-to-end: classroom management + attendance, driven over HTTP (real PostgREST + real RLS).
import { Browser, ID, check, db, finish, has, login, q, rest, text, token } from './lib.mjs';

const [t1, t2, s1, s2, s4, s5] = await Promise.all(['guru1', 'guru2', 'siswa1', 'siswa2', 'siswa4', 'siswa5'].map((n) => login(`${n}@demo.com`)));
const anon = new Browser();
const cls = async (id) => (await q('select * from classes where id=$1', [id]))[0];
const member = async (cid, sid) => (await q('select * from class_members where class_id=$1 and student_id=$2', [cid, sid]))[0];
const [A] = await q(`select id, class_code from classes where name like '%Kelas Demo A'`);

// ================= create class =================
{ let r = await s1.json('/kelas/buat', { name: 'Hack', subject: 'x' }); check('student cannot create class (403)', r.status === 403 && r.error === 'forbidden', JSON.stringify(r));
  r = await anon.json('/kelas/buat', { name: 'x', subject: 'y' }); check('anonymous create -> 401', r.status === 401);
  const csrf = await t1.req('/kelas/buat', { method: 'POST', form: { name: 'x', subject: 'y' }, headers: { origin: 'http://evil.example' } }); check('cross-origin create rejected (CSRF)', csrf.status === 403);
  r = await t1.json('/kelas/buat', { name: '   ', subject: 'Bahasa' }); check('empty name rejected', r.status === 400 && r.error === 'invalid');
  r = await t1.json('/kelas/buat', { name: 'x'.repeat(101), subject: 'Bahasa' }); check('name > 100 chars rejected', r.status === 400 && r.error === 'invalid');
  r = await t1.json('/kelas/buat', { name: 'Ok', subject: 'Bahasa', description: 'd'.repeat(1001) }); check('description > 1000 chars rejected', r.status === 400 && r.error === 'invalid');
  check('no class created by rejected requests', (await q(`select count(*)::int n from classes where name in ('Hack','x','Ok')`))[0].n === 0);
}
let N, codeN;
{ const r = await t1.json('/kelas/buat', { name: '  Kelas   Uji  Fase 4 ', subject: 'Bahasa Indonesia', description: 'Deskripsi uji' });
  check('teacher creates class (JSON) -> redirect to class page', r.status === 200 && /^\/kelas\/[0-9a-f-]{36}\/pengaturan\?ok=dibuat$/.test(r.redirect ?? ''), JSON.stringify(r));
  N = r.redirect.match(/kelas\/([0-9a-f-]{36})/)[1]; const c = await cls(N); codeN = c.class_code;
  check('class stored: owner, normalised name, 6-char code, active', c.teacher_id === ID('a1') && c.name === 'Kelas Uji Fase 4' && /^[A-Z0-9]{6}$/.test(codeN) && c.archived === false);
  const f = await t1.post('/kelas/buat', { name: 'Kelas Form', subject: 'IPA' }); check('no-JS form create -> 303 to class settings', f.status === 303 && /\/pengaturan\?ok=dibuat$/.test(f.location ?? ''), f.location);
  const pg = await t1.req(`/kelas/${N}/pengaturan?ok=dibuat`); const tx = text(pg.text);
  check('settings page: flash + name + code visible to owner', pg.status === 200 && has(tx, 'Kelas berhasil dibuat') && has(tx, 'Kelas Uji Fase 4') && has(tx, codeN));
  check('tabs for teacher: Presensi, Anggota, Pengaturan', has(tx, 'Presensi') && has(tx, 'Anggota') && has(tx, 'Pengaturan'));
  for (const [who, b] of [['other teacher', t2], ['unrelated student', s5], ['anonymous', anon]]) { const p = await b.req(`/kelas/${N}/pengaturan`);
    check(`${who} cannot open the class (${who === 'anonymous' ? 'login redirect' : '404'})`, who === 'anonymous' ? p.location === '/login' : p.status === 404, `${p.status} ${p.location}`); }
}

// ================= join class =================
{ let r = await s5.json('/kelas/gabung', { code: 'ZZZZZZ' }); check('join: unknown code -> "Kode tidak ditemukan"', r.status === 400 && r.message === 'Kode tidak ditemukan', JSON.stringify(r));
  r = await s5.json('/kelas/gabung', { code: 'abc' }); check('join: malformed code -> same message', r.message === 'Kode tidak ditemukan');
  r = await t1.json('/kelas/gabung', { code: codeN }); check('teacher cannot join a class (403)', r.status === 403);
  r = await s5.json('/kelas/gabung', { code: `  ${codeN.toLowerCase()} ` }); check('join: lower-case/padded code works -> class page', r.status === 200 && r.redirect === `/kelas/${N}/forum?ok=gabung`, JSON.stringify(r));
  check('membership row created (active)', (await member(N, ID('b5')))?.active === true);
  r = await s5.json('/kelas/gabung', { code: codeN }); check('join: duplicate -> "Kamu sudah tergabung di kelas ini"', r.status === 400 && r.message === 'Kamu sudah tergabung di kelas ini');
  const g = await s4.post('/kelas/gabung', { code: 'QQQQQQ' }); check('no-JS join error redirects with flash key', g.location === '/siswa?error=notfound', g.location);
  const dash = text((await s4.req('/siswa?error=notfound')).text); check('dashboard shows join error text', has(dash, 'Kode tidak ditemukan'));

  const pg = await s5.req(`/kelas/${N}/anggota`); const tx = text(pg.text);
  check('student class page: name, teacher, no Pengaturan tab, no code', pg.status === 200 && has(tx, 'Kelas Uji Fase 4') && has(tx, 'Guru: Guru Demo 1') && !has(tx, 'Pengaturan') && !pg.text.includes(codeN));
  check('members tab: Siswa (1) with email, no Keluarkan for student', has(tx, 'Siswa (1)') && has(tx, 'siswa5@demo.com') && !has(tx, 'Keluarkan'));
  check('student cannot open settings (404)', (await s5.req(`/kelas/${N}/pengaturan`)).status === 404);
  for (const p of ['', '/anggota', '/presensi']) { const x = await s4.req(`/kelas/${N}${p}`); check(`non-member s4 gets 404 on /kelas/N${p}`, x.status === 404, String(x.status)); }
  check('student dashboard lists joined class with link', has((await s5.req('/siswa')).text, `/kelas/${N}`));
  const mt = text((await t1.req(`/kelas/${N}/anggota`)).text); check('teacher members tab: count, email, Keluarkan, code', has(mt, 'Siswa (1)') && has(mt, 'siswa5@demo.com') && has(mt, 'Keluarkan') && has(mt, codeN));
}

// ================= settings: edit / regenerate / kick =================
{ let r = await s5.json(`/kelas/${N}/edit`, { name: 'Dibajak', subject: 'x' }); check('student cannot edit class', r.status === 403);
  r = await t2.json(`/kelas/${N}/edit`, { name: 'Dibajak', subject: 'x' }); check('other teacher cannot edit class', r.status === 403);
  check('name unchanged after rejected edits', (await cls(N)).name === 'Kelas Uji Fase 4');
  r = await t1.json(`/kelas/${N}/edit`, { name: 'Kelas Uji Fase 4 (ubah)', subject: 'Mapel Baru', description: '' }); check('owner edits class', r.status === 200 && (await cls(N)).subject === 'Mapel Baru');
  r = await t1.json(`/kelas/${N}/edit`, { name: '', subject: 'x' }); check('edit validation', r.status === 400 && r.error === 'invalid');
  r = await t1.json(`/kelas/not-a-uuid/edit`, { name: 'x', subject: 'y' }); check('malformed class id rejected', r.status === 403);

  r = await s5.json(`/kelas/${N}/kode`); check('student cannot regenerate code', r.status === 403);
  r = await t2.json(`/kelas/${N}/kode`); check('other teacher cannot regenerate code', r.status === 403);
  check('code unchanged after rejected attempts', (await cls(N)).class_code === codeN);
  const old = codeN; r = await t1.json(`/kelas/${N}/kode`); const nc = (await cls(N)).class_code;
  check('owner regenerates code (new, valid, different)', r.status === 200 && nc !== old && /^[A-Z0-9]{6}$/.test(nc)); codeN = nc;
  r = await s4.json('/kelas/gabung', { code: old }); check('old code no longer works', r.status === 400 && r.message === 'Kode tidak ditemukan');
  check('existing member unaffected by code change', (await member(N, ID('b5')))?.active === true);
  r = await s4.json('/kelas/gabung', { code: codeN }); check('new code works (s4 joins)', r.status === 200);

  r = await t2.json(`/kelas/${N}/keluarkan`, { student_id: ID('b5') }); check('other teacher cannot kick', r.status === 403 && (await member(N, ID('b5'))).active === true);
  r = await s5.json(`/kelas/${N}/keluarkan`, { student_id: ID('b4') }); check('student cannot kick', r.status === 403 && (await member(N, ID('b4'))).active === true);
  r = await t1.json(`/kelas/${N}/keluarkan`, { student_id: 'junk' }); check('kick: invalid id rejected', r.status === 400);
  r = await t1.json(`/kelas/${N}/keluarkan`, { student_id: ID('b1') }); check('kick: non-member -> nothing happens (403)', r.status === 403);
  r = await t1.json(`/kelas/${N}/keluarkan`, { student_id: ID('b4') }); const row = await member(N, ID('b4'));
  check('teacher kicks student: soft removal (row kept, active=false)', r.status === 200 && row && row.active === false);
  check('kicked student loses access (404)', (await s4.req(`/kelas/${N}/anggota`)).status === 404);
  check('kicked student no longer on dashboard', !has((await s4.req('/siswa')).text, `/kelas/${N}`));
  const tok = await token('guru1@demo.com'); const rr = await rest(tok, `class_members?class_id=eq.${N}&student_id=eq.${ID('b4')}`, { method: 'PATCH', body: JSON.stringify({ active: true }) });
  check('teacher cannot re-add a kicked member through the API', !rr.ok || (await rr.json()).length === 0, String(rr.status));
  r = await s4.json('/kelas/gabung', { code: codeN }); check('kicked student can re-join with code (same row reactivated)', r.status === 200 && (await member(N, ID('b4'))).active === true
    && (await q('select count(*)::int n from class_members where class_id=$1 and student_id=$2', [N, ID('b4')]))[0].n === 1);
  r = await s2.json('/kelas/gabung', { code: codeN }); check('s2 joins (for attendance tests)', r.status === 200);
}

// ================= attendance =================
const todayJkt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
let S1;
{ let r = await s5.json(`/kelas/${N}/presensi/buat`, { title: 'X', date: todayJkt }); check('student cannot create session', r.status === 403);
  r = await t2.json(`/kelas/${N}/presensi/buat`, { title: 'X', date: todayJkt }); check('other teacher cannot create session', r.status === 403);
  r = await t1.json(`/kelas/${N}/presensi/buat`, { title: 'Pertemuan Uji', date: '2026-13-45' }); check('impossible date rejected', r.status === 400 && r.error === 'invalid');
  r = await t1.json(`/kelas/${N}/presensi/buat`, { title: 'T'.repeat(121), date: todayJkt }); check('title > 120 rejected', r.status === 400);
  check('no session created by rejected requests', (await q('select count(*)::int n from attendance_sessions where class_id=$1', [N]))[0].n === 0);
  r = await t1.json(`/kelas/${N}/presensi/buat`, { title: 'Pertemuan Uji', date: todayJkt, open: 'on' }); S1 = r.redirect?.match(/presensi\/([0-9a-f-]{36})/)?.[1];
  check('teacher creates OPEN session -> detail page', r.status === 200 && !!S1 && (await q('select is_open from attendance_sessions where id=$1', [S1]))[0].is_open === true, JSON.stringify(r));

  const det = await t1.req(`/kelas/${N}/presensi/${S1}`); const dt = text(det.text);
  check('teacher detail: table columns, 3 students, all "Belum presensi"', det.status === 200 && has(dt, 'No.') && has(dt, 'Nama siswa') && has(dt, 'Email') && has(dt, 'Waktu check-in') && (dt.match(/Belum presensi/g) ?? []).length >= 3 && has(dt, 'siswa2@demo.com') && has(dt, 'siswa4@demo.com'));
  check('student cannot open teacher session page (404)', (await s5.req(`/kelas/${N}/presensi/${S1}`)).status === 404);
  check('other teacher cannot open session page (404)', (await t2.req(`/kelas/${N}/presensi/${S1}`)).status === 404);

  const sp = text((await s5.req(`/kelas/${N}/presensi`)).text); check('student sees open session + check-in button', has(sp, 'Presensi dibuka') && has(sp, 'Pertemuan Uji') && has(sp, 'Hadir sekarang'));
  r = await s5.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'checkin' }); check('student check-in ok', r.status === 200);
  let rec = await q('select * from attendance_records where session_id=$1 and student_id=$2', [S1, ID('b5')]);
  check('record: hadir with check-in time, exactly one row', rec.length === 1 && rec[0].status === 'hadir' && rec[0].checked_in_at);
  r = await s5.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'checkin' }); check('duplicate check-in blocked', r.status === 400 && r.error === 'dup');
  check('still exactly one record', (await q('select count(*)::int n from attendance_records where session_id=$1 and student_id=$2', [S1, ID('b5')]))[0].n === 1);
  const sp2 = text((await s5.req(`/kelas/${N}/presensi`)).text); check('student history shows Hadir, 100%, no check-in button', has(sp2, 'Hadir') && has(sp2, '100%') && !has(sp2, 'Hadir sekarang'));
  r = await s1.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'checkin' }); check('non-member cannot check in', r.status === 403);
  r = await s5.json(`/kelas/${A.id}/presensi/${S1}/aksi`, { action: 'checkin' }); check('session id from another class is refused', r.status === 403);
  r = await s5.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'tutup' }); check('student cannot close session', r.status === 403 && (await q('select is_open from attendance_sessions where id=$1', [S1]))[0].is_open === true);
  r = await s5.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'status', student_id: ID('b5'), status: 'hadir' }); check('student cannot set statuses', r.status === 403);
  r = await t2.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'status', student_id: ID('b2'), status: 'hadir' }); check('other teacher cannot set statuses', r.status === 403);

  r = await t1.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'status', student_id: ID('b2'), status: 'izin' }); check('teacher sets Izin manually', r.status === 200);
  rec = await q('select * from attendance_records where session_id=$1 and student_id=$2', [S1, ID('b2')]); check('manual Izin has no check-in time', rec[0].status === 'izin' && rec[0].checked_in_at === null);
  r = await s2.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'checkin' }); check('student cannot overwrite teacher-set status', r.status === 400 && r.error === 'set');
  r = await t1.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'status', student_id: ID('b2'), status: 'bebas' }); check('invalid status rejected', r.status === 400);
  r = await t1.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'status', student_id: ID('b1'), status: 'hadir' }); check('cannot record a non-member', r.status === 403);
  r = await t1.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'status', student_id: ID('b2'), status: 'sakit' }); check('teacher changes status again (upsert, still one row)', r.status === 200
    && (await q('select count(*)::int n from attendance_records where session_id=$1 and student_id=$2', [S1, ID('b2')]))[0].n === 1 && (await q('select status from attendance_records where session_id=$1 and student_id=$2', [S1, ID('b2')]))[0].status === 'sakit');

  r = await t1.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'tutup' }); check('teacher closes session', r.status === 200 && (await q('select is_open from attendance_sessions where id=$1', [S1]))[0].is_open === false);
  rec = await q('select * from attendance_records where session_id=$1 and student_id=$2', [S1, ID('b4')]); check('closing marks non-attendee Alpa (no check-in time)', rec.length === 1 && rec[0].status === 'alpa' && rec[0].checked_in_at === null);
  check('closing does not alter existing records', (await q('select status from attendance_records where session_id=$1 and student_id=$2', [S1, ID('b5')]))[0].status === 'hadir');
  r = await s4.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'checkin' }); check('check-in refused while closed', r.status === 400 && r.error === 'closed');
  r = await t1.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'buka' }); check('teacher re-opens session', r.status === 200);
  r = await s4.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'checkin' }); rec = await q('select * from attendance_records where session_id=$1 and student_id=$2', [S1, ID('b4')]);
  check('alpa placeholder upgrades to Hadir after re-open (one row)', r.status === 200 && rec.length === 1 && rec[0].status === 'hadir' && rec[0].checked_in_at);
  await t1.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'tutup' });

  const r2 = await t1.json(`/kelas/${N}/presensi/buat`, { title: 'Sesi Lama', date: '2026-01-15' }); const S2 = r2.redirect.match(/presensi\/([0-9a-f-]{36})/)[1];
  check('second session created closed/not-opened', (await q('select is_open, opened_at from attendance_sessions where id=$1', [S2]))[0].is_open === false);
  const idx = await t1.req(`/kelas/${N}/presensi`); const it = text(idx.text);
  check('analytics: 3 students; latest session Hadir 2, Izin/Sakit 0 / 1, 67%', has(it, 'Total siswa 3') && /Hadir\s*2\s*sesi terbaru/.test(it) && /Izin \/ Sakit\s*0 \/ 1/.test(it) && /Persentase hadir\s*67%/.test(it), it.match(/Total siswa.{0,200}/)?.[0]);
  check('trend chart rendered from data (SVG with percentages)', /<svg[^>]*role="img"[^>]*aria-label="Persentase hadir per sesi: [^"]*67%/.test(idx.text));
  check('history lists both sessions; per-student recap present', has(it, 'Pertemuan Uji') && has(it, 'Sesi Lama') && has(it, 'Rekap per siswa') && has(it, 'siswa5@demo.com'));
  const fl = text((await t1.req(`/kelas/${N}/presensi?dari=2026-01-01&sampai=2026-02-01`)).text); check('history filter by date range', has(fl, 'Sesi Lama') && !has(fl, 'Pertemuan Uji'));
  const none = text((await t1.req(`/kelas/${N}/presensi?dari=2030-01-01`)).text); check('filter with no results -> friendly empty state', has(none, 'Tidak ada sesi pada rentang ini'));
  const junk = await t1.req(`/kelas/${N}/presensi?dari=drop-table&sampai=%27--`); check('malformed filter values are ignored safely', junk.status === 200 && has(text(junk.text), 'Pertemuan Uji'));
  const ss = text((await s5.req(`/kelas/${N}/presensi`)).text); check('student history excludes sessions with no record of theirs', !has(ss, 'Sesi Lama') && has(ss, 'Pertemuan Uji'));

  const tk1 = await token('guru2@demo.com'), tks = await token('siswa5@demo.com'), tkt = await token('guru1@demo.com');
  let rr = await rest(tk1, `attendance_sessions?class_id=eq.${N}`); check('other teacher: API shows no sessions of this class', (await rr.json()).length === 0);
  rr = await rest(tks, `attendance_records?select=student_id`); check('student API: only own attendance records', (await rr.json()).every((x) => x.student_id === ID('b5')));
  rr = await rest(tks, `attendance_records?session_id=eq.${S1}&student_id=eq.${ID('b5')}`, { method: 'PATCH', body: JSON.stringify({ status: 'alpa' }) }); check('student cannot edit own record via API', !rr.ok || (await rr.json()).length === 0);
  rr = await rest(tks, 'attendance_records', { method: 'POST', body: JSON.stringify({ session_id: S1, student_id: ID('b5'), status: 'hadir' }) }); check('student cannot insert records via API', !rr.ok);
  rr = await rest(tkt, `attendance_records?session_id=eq.${S1}`, { method: 'DELETE' }); check('teacher cannot delete attendance records (history preserved)', !rr.ok);
  rr = await rest(tkt, `attendance_sessions?id=eq.${S1}`, { method: 'DELETE' }); check('teacher cannot delete attendance sessions', !rr.ok);
}

// ================= archive / reactivate =================
{ let r = await s5.json(`/kelas/${N}/arsip`, { archived: 'true' }); check('student cannot archive', r.status === 403);
  r = await t2.json(`/kelas/${N}/arsip`, { archived: 'true' }); check('other teacher cannot archive', r.status === 403 && (await cls(N)).archived === false);
  r = await t1.json(`/kelas/${N}/arsip`, { archived: 'true' }); check('owner archives class', r.status === 200 && (await cls(N)).archived === true);
  const rd = text((await t1.req(`/kelas/${N}/anggota`)).text); check('archived: banner shown, read access kept', has(rd, 'Diarsipkan') && has(rd, 'siswa5@demo.com'));
  for (const [name, p, f] of [['edit', 'edit', { name: 'Z', subject: 'Z' }], ['regenerate code', 'kode', {}], ['create session', 'presensi/buat', { title: 'Z', date: todayJkt }]]) {
    r = await t1.json(`/kelas/${N}/${p}`, f); check(`archived: teacher ${name} rejected`, r.status >= 400 && r.error === 'archived', JSON.stringify(r)); }
  r = await t1.json(`/kelas/${N}/keluarkan`, { student_id: ID('b5') }); check('archived: kick rejected', r.status >= 400 && (await member(N, ID('b5'))).active === true);
  r = await t1.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'status', student_id: ID('b5'), status: 'alpa' }); check('archived: manual status rejected', r.status >= 400 && (await q('select status from attendance_records where session_id=$1 and student_id=$2', [S1, ID('b5')]))[0].status === 'hadir');
  r = await t1.json(`/kelas/${N}/presensi/${S1}/aksi`, { action: 'buka' }); check('archived: cannot open session', r.status >= 400 && (await q('select is_open from attendance_sessions where id=$1', [S1]))[0].is_open === false);
  r = await s4.json('/kelas/gabung', { code: codeN }); check('archived: already-member re-join is rejected', r.status === 400 && r.error === 'archived');
  const x = await q(`select id from profiles where id=$1`, [ID('b1')]); const sOne = await login('siswa1@demo.com'); r = await sOne.json('/kelas/gabung', { code: codeN }); check('archived: new student cannot join', r.status === 400 && r.error === 'archived' && x.length === 1);
  const td = text((await t1.req('/guru')).text); check('teacher dashboard lists it under "Kelas diarsipkan"', /Kelas diarsipkan[^]*Kelas Uji Fase 4 \(ubah\)/.test(td));
  check('student dashboard marks it Diarsipkan', has(text((await s5.req('/siswa')).text), 'Diarsipkan'));
  const st = text((await t1.req(`/kelas/${N}/pengaturan`)).text); check('settings show reactivate option', has(st, 'Aktifkan kembali'));
  r = await t1.json(`/kelas/${N}/arsip`, { archived: 'false' }); check('owner reactivates class', r.status === 200 && (await cls(N)).archived === false);
  r = await t1.json(`/kelas/${N}/edit`, { name: 'Kelas Uji Aktif', subject: 'Mapel' }); check('writes work again after reactivation', r.status === 200 && (await cls(N)).name === 'Kelas Uji Aktif');
  check('classes cannot be deleted via API', !(await rest(await token('guru1@demo.com'), `classes?id=eq.${N}`, { method: 'DELETE' })).ok);
}

// ================= cross-checks on pre-existing class A (teacher isolation) =================
{ check('teacher2 cannot open class A (404)', (await t2.req(`/kelas/${A.id}/presensi`)).status === 404);
  check('teacher1 can open class A with its fixture sessions', has(text((await t1.req(`/kelas/${A.id}/presensi`)).text), 'Pertemuan 1'));
  check('student s1 (member of A) sees A, not N', (await s1.req(`/kelas/${A.id}/anggota`)).status === 200 && (await s1.req(`/kelas/${N}/anggota`)).status === 404);
  const ms = text((await s1.req(`/kelas/${A.id}/anggota`)).text); check('members of A visible to its students; no code leak', has(ms, 'Siswa (3)') && !ms.includes(A.class_code));
}
await finish('PHASE 4 E2E');
