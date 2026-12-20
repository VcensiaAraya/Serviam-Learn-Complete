// End-to-end checks of Phase 3 over real HTTP: Next.js app -> mock auth/gateway -> real PostgREST -> real migrations/RLS.
import pg from 'pg';
const APP = process.env.APP_URL, API = process.env.API_URL;
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); if (!ok) console.log(`  ✖ ${name} ${detail}`); };

class Browser {
  jar = new Map();
  async req(path, { method = 'GET', form, headers = {}, follow = false } = {}) {
    const h = { ...headers, cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ') };
    let body;
    if (form) { body = new URLSearchParams(form).toString(); h['content-type'] = 'application/x-www-form-urlencoded'; }
    const res = await fetch(APP + path, { method, headers: h, body, redirect: 'manual' });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair, ...attrs] = c.split(';'); const i = pair.indexOf('='); const k = pair.slice(0, i), v = pair.slice(i + 1);
      const gone = !v || attrs.some((a) => /^\s*max-age=0/i.test(a)) || attrs.some((a) => /expires=.*1970/i.test(a));
      gone ? this.jar.delete(k) : this.jar.set(k, v);
    }
    const text = res.status < 300 || res.status >= 400 ? await res.text() : '';
    return { status: res.status, location: res.headers.get('location') ? new URL(res.headers.get('location'), APP).pathname + new URL(res.headers.get('location'), APP).search : null, text, headers: res.headers };
  }
  async login(email, password = 'Demo12345!') { return this.req('/auth/login', { method: 'POST', form: { email, password }, headers: { origin: APP } }); }
  post(path, form) { return this.req(path, { method: 'POST', form, headers: { origin: APP } }); }
}
const text = (html) => html.replace(/<!-- -->/g, '').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const has = (t, s) => t.includes(s);
const ID = (n) => `00000000-0000-0000-0000-0000000000${n}`;
const token = async (email, password = 'Demo12345!') => (await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) })).json()).access_token;
const rest = (tok, path, init = {}) => fetch(`${API}/rest/v1/${path}`, { ...init, headers: { apikey: process.env.ANON_KEY, authorization: `Bearer ${tok ?? process.env.ANON_KEY}`, 'content-type': 'application/json', prefer: 'return=representation', ...(init.headers ?? {}) } });

// ---------- anonymous access ----------
{ const b = new Browser();
  for (const p of ['/siswa', '/guru', '/profil', `/guru/siswa/${ID('b1')}`, '/']) { const r = await b.req(p);
    check(`anon ${p} -> /login`, [307, 308, 303].includes(r.status) && r.location === '/login', `${r.status} ${r.location}`); }
  const r = await b.req('/login'); check('login page renders form', r.status === 200 && has(r.text, 'name="email"') && has(r.text, 'name="password"'));
  check('security headers present', r.headers.get('x-frame-options') === 'DENY' && r.headers.get('x-content-type-options') === 'nosniff');
  const bad = await b.login('siswa1@demo.com', 'salah!!'); check('wrong password -> error redirect', bad.status === 303 && bad.location === '/login?error=salah', `${bad.status} ${bad.location}`);
  check('no session cookie after failed login', b.jar.size === 0);
  const unk = await b.login('tidakada@demo.com', 'apa saja'); check('unknown email gives the SAME error (no user enumeration)', unk.location === '/login?error=salah', unk.location);
  const page = await b.req('/login?error=salah'); check('error text "Email atau password salah" shown', has(text(page.text), 'Email atau password salah'));
  const empty = await b.login('', ''); check('empty fields -> validation error', empty.location === '/login?error=kosong', empty.location);
  const csrf = await b.req('/auth/login', { method: 'POST', form: { email: 'siswa1@demo.com', password: 'Demo12345!' }, headers: { origin: 'http://evil.example' } });
  check('cross-origin login POST rejected (CSRF)', csrf.status === 403, String(csrf.status));
  const g = await b.req('/auth/login'); check('GET /auth/login not allowed', g.status === 405, String(g.status));
  const xl = await b.req('/auth/logout', { method: 'POST', form: {}, headers: { origin: 'http://evil.example' } }); check('cross-origin logout rejected', xl.status === 403);
}

// ---------- student s1 ----------
const s1 = new Browser();
{ const r = await s1.login('siswa1@demo.com'); check('student login -> /siswa', r.status === 303 && r.location === '/siswa', `${r.status} ${r.location}`);
  check('auth cookie set (HttpOnly not required, but present)', [...s1.jar.keys()].some((k) => k.startsWith('sb-')));
  const d = await s1.req('/siswa'); const t = text(d.text);
  check('student dashboard 200', d.status === 200);
  check('greeting uses real name', has(t, 'Selamat datang, Siswa!') && has(t, 'Siswa Demo 1') && has(t, 'siswa1@demo.com'));
  check('shows own class + teacher name from DB', has(t, 'Karya Ilmiah — Kelas Demo A') && has(t, 'Guru Demo 1'));
  check('class student count from DB (3)', /Kelas Demo A[^]*?Bahasa Indonesia · Guru Demo 1\s*3\s*siswa/.test(t), t.match(/Guru Demo 1.{0,30}/)?.[0]);
  check('does NOT show class B', !has(t, 'Kelas Demo B'));
  check('learning progress 3/7 = 43%', has(t, '3/7') && has(t, '3 dari 7 bagian') && has(t, '43%'));
  check('section checklist from DB (Materi/Video/Simulasi done, Kuis not)', /Materi\s*✓ Selesai/.test(t) && /Simulasi\s*✓ Selesai/.test(t) && /Kuis\s*Belum/.test(t));
  check('original quiz score shown (73.3)', has(t, '73.3'));
  check('assignments 1/2, 1 graded', has(t, '1/2') && has(t, '1 sudah dinilai'));
  check('upcoming shows only unsubmitted Tugas Demo 2', has(t, 'Tugas Demo 2') && !has(t, 'Tugas Demo 1'));
  check('attendance 100% (2 of 2)', has(t, '100%') && has(t, '2 hadir dari 2 sesi'));
  check('grade average = (85 + 80)/2 = 82.5 over 2 items', has(t, '82.5') && /Item dinilai\s*2/.test(t));
  check('reflection saved flag', has(t, 'Refleksimu sudah tersimpan'));
  check('student sees NO other student data', !has(t, 'Siswa Demo 2') && !has(t, 'siswa2@demo.com') && !has(t, 'jawaban s3'));
  const realCode = (await db.query(`select class_code from classes where name like '%Kelas Demo A'`)).rows[0].class_code;
  check('student sees no teacher-only UI and never the real class code', !has(t, 'Panel Guru') && !d.text.includes(realCode) && !has(t, 'Buat kelas'));
  const again = await s1.req('/siswa'); check('refresh keeps data (persistence)', text(again.text).includes('3 dari 7 bagian'));
  for (const p of ['/guru', `/guru/siswa/${ID('b2')}`]) { const r2 = await s1.req(p); check(`student blocked from ${p}`, r2.location === '/siswa', `${r2.status} ${r2.location}`); }
  const lg = await s1.req('/login'); check('logged-in user visiting /login is sent home', lg.location === '/siswa');
}

// ---------- student s2 / s4 / s5 ----------
{ const b = new Browser(); await b.login('siswa2@demo.com'); const t = text((await b.req('/siswa')).text);
  check('s2 own data: 1/7 progress, late submission note', has(t, '1 dari 7 bagian') && has(t, '1 tugasmu dikumpulkan terlambat'));
  check('s2 attendance 50% (1 hadir of 2)', has(t, '50%') && has(t, '1 hadir dari 2 sesi') && /Sakit\s*Sakit|Sakit/.test(t));
  check('s2 has no quiz score / not s1 data', !has(t, '73.3') && !has(t, 'Siswa Demo 1')); }
{ const b = new Browser(); await b.login('siswa4@demo.com'); const t = text((await b.req('/siswa')).text);
  check('s4 sees only class B', has(t, 'Kelas Demo B') && !has(t, 'Kelas Demo A') && has(t, 'Guru Demo 2')); }
{ const b = new Browser(); await b.login('siswa5@demo.com'); const t = text((await b.req('/siswa')).text);
  check('s5 (no class) sees friendly empty states', has(t, 'Belum tergabung di kelas manapun') && has(t, 'Belum ada catatan presensi') && has(t, 'Tidak ada tugas yang menunggu')); }

// ---------- teacher 1 ----------
const t1 = new Browser();
{ const r = await t1.login('guru1@demo.com'); check('teacher login -> /guru', r.location === '/guru', r.location);
  const d = await t1.req('/guru'); const t = text(d.text);
  check('teacher dashboard 200 + name', d.status === 200 && has(t, 'Halo, Guru Demo 1') && has(t, 'Panel Guru'));
  check('stat: 1 class', /Kelas dikelola\s*1\s*1 aktif/.test(t));
  check('stat: 3 students', /Siswa terdaftar\s*3/.test(t));
  check('stat: avg attendance 67% (4 hadir / 6 records)', /Rata-rata kehadiran\s*67%/.test(t));
  check('stat: avg quiz 71.1', /Rata-rata nilai kuis\s*71\.1/.test(t));
  check('stat: 1 graded, 1 pending', /Tugas selesai dinilai\s*1\s*2 tugas dibuat/.test(t) && /Menunggu penilaian\s*1/.test(t));
  const code = (await db.query(`select class_code from classes where name like '%Kelas Demo A'`)).rows[0].class_code;
  check('teacher sees own class code (real DB value)', has(t, `Kode ${code}`), code);
  check('student rows s1,s2,s3 visible', ['siswa1@demo.com', 'siswa2@demo.com', 'siswa3@demo.com'].every((e) => has(t, e)));
  check('NO other-teacher data (class B, s4)', !has(t, 'Kelas Demo B') && !has(t, 'siswa4@demo.com') && !has(t, 'Siswa Demo 4'));
  check('per-student attendance: s1 100%, s2 50%', /Siswa Demo 1[^]*?100%/.test(t) && /Siswa Demo 2[^]*?50%/.test(t));
  const bad = await t1.req('/siswa'); check('teacher blocked from /siswa', bad.location === '/guru', bad.location);

  const dt = await t1.req(`/guru/siswa/${ID('b1')}`); const x = text(dt.text);
  check('student detail 200 for own-class student', dt.status === 200 && has(x, 'Siswa Demo 1'));
  check('detail: teacher READS reflection (read-only badge, text, mood)', has(x, 'Hanya-baca') && has(x, 'Ternyata karya ilmiah itu sistematis') && has(x, 'Cukup paham') && has(x, 'Membantu teman belajar'));
  check('detail: checklist state from DB', /☑ Menjelaskan pengertian/.test(x) && /☐ Membedakan jenis-jenis/.test(x));
  check('detail: attendance history + assignment grade + comment', has(x, 'Pertemuan 1') && has(x, '85/100') && has(x, 'Bagus sekali'));
  check('detail: reflection is not rendered in any editable field', !/name="answers"/.test(dt.text) && !/<(textarea|input)[^>]*>\s*Ternyata/.test(dt.text) && !/value="Ternyata/.test(dt.text));
  const s3 = await t1.req(`/guru/siswa/${ID('b3')}`); check('teacher1 can view s3 (enrolled in teacher1 class too)', s3.status === 200 && has(text(s3.text), 'jawaban s3 satu'));
  for (const [n, who] of [['b4', 's4 (other teacher only)'], ['b5', 's5 (no class)'], ['a2', 'teacher2 id']]) { const r3 = await t1.req(`/guru/siswa/${ID(n)}`); check(`teacher1 cannot open ${who}`, r3.status === 404, String(r3.status)); }
  const junk = await t1.req('/guru/siswa/not-a-uuid'); check('malformed id -> 404', junk.status === 404);
}

// ---------- teacher 2 ----------
{ const b = new Browser(); await b.login('guru2@demo.com'); const t = text((await b.req('/guru')).text);
  check('teacher2 sees only class B students', has(t, 'siswa3@demo.com') && has(t, 'siswa4@demo.com') && !has(t, 'siswa1@demo.com') && !has(t, 'siswa2@demo.com') && !has(t, 'Kelas Demo A'));
  check('teacher2 avg attendance 50%', /Rata-rata kehadiran\s*50%/.test(t));
  check('teacher2 avg quiz excludes teacher1 data (only s3 none finished) = —', /Rata-rata nilai kuis\s*—/.test(t));
  const r1 = await b.req(`/guru/siswa/${ID('b1')}`); check('teacher2 cannot open teacher1-only student s1', r1.status === 404, String(r1.status));
  const r3 = await b.req(`/guru/siswa/${ID('b3')}`); check('teacher2 can open s3 (his own student)', r3.status === 200 && has(text(r3.text), 'jawaban s3 satu')); }

// ---------- RLS through the real REST layer (what a hostile client could try) ----------
{ const ts1 = await token('siswa1@demo.com'), tg1 = await token('guru1@demo.com'), tg2 = await token('guru2@demo.com');
  let r = await rest(ts1, 'karya_quiz_key?select=*'); check('student cannot read answer key via REST', r.status === 401 || r.status === 403, String(r.status));
  r = await rest(ts1, 'classes?select=class_code'); check('student cannot read class_code via REST', r.status === 401 || r.status === 403, String(r.status));
  r = await rest(tg1, 'karya_quiz_key?select=*'); check('teacher cannot read answer key via REST', r.status === 401 || r.status === 403, String(r.status));
  r = await rest(null, 'profiles?select=*'); check('anonymous gets no profiles', r.status === 401 || r.status === 403 || (await r.json()).length === 0, String(r.status));
  r = await rest(ts1, 'reflections?select=student_id'); let j = await r.json(); check('student sees only own reflection', j.length === 1 && j[0].student_id === ID('b1'));
  r = await rest(tg1, 'reflections?select=student_id'); j = await r.json(); check('teacher1 reads reflections of s1,s3 only (own classes)', j.map((x) => x.student_id).sort().join() === [ID('b1'), ID('b3')].join(), JSON.stringify(j));
  r = await rest(tg1, `reflections?student_id=eq.${ID('b1')}`, { method: 'PATCH', body: JSON.stringify({ answers: ['x', 'x', 'x', 'x'] }) }); j = await r.json();
  check('teacher cannot UPDATE a student reflection (0 rows)', r.ok && j.length === 0, `${r.status} ${JSON.stringify(j)}`);
  r = await rest(tg1, `reflections?student_id=eq.${ID('b1')}`, { method: 'DELETE' }); check('teacher cannot DELETE a reflection', r.status === 401 || r.status === 403, String(r.status));
  r = await rest(ts1, `reflections?student_id=eq.${ID('b1')}`, { method: 'DELETE' }); check('student cannot DELETE own reflection', r.status === 401 || r.status === 403, String(r.status));
  r = await rest(ts1, `reflections?student_id=eq.${ID('b1')}`, { method: 'PATCH', body: JSON.stringify({ mood: 2 }) }); j = await r.json(); check('student CAN update own reflection', r.ok && j.length === 1 && j[0].mood === 2);
  r = await rest(tg2, `reflections?student_id=eq.${ID('b1')}`); j = await r.json(); check('teacher2 cannot read s1 reflection', j.length === 0);
  r = await rest(ts1, `profiles?id=eq.${ID('b1')}`, { method: 'PATCH', body: JSON.stringify({ role: 'teacher' }) }); check('student cannot promote self to teacher', !r.ok, String(r.status));
  r = await rest(ts1, `submissions?student_id=eq.${ID('b1')}`, { method: 'PATCH', body: JSON.stringify({ score: 100 }) });
  const row = (await db.query(`select score from submissions where student_id=$1 and score is not null`, [ID('b1')])).rows; check('student cannot change own grade (locked)', row[0].score == 85);
}

// ---------- profile + password + logout ----------
{ const b = new Browser(); await b.login('siswa3@demo.com');
  const p = await b.req('/profil'); const t = text(p.text); check('profile page shows email/role read-only', has(t, 'siswa3@demo.com') && has(t, 'Siswa') && /<input[^>]*disabled/.test(p.text));
  check('profile lists enrolled classes (A and B)', has(t, 'Kelas Demo A') && has(t, 'Kelas Demo B'));
  let r = await b.post('/profil/nama', { full_name: 'A' }); check('name too short rejected', r.location === '/profil?error=nama', r.location);
  r = await b.post('/profil/nama', { full_name: '  Andrea   Pratama ' }); check('name updated', r.location === '/profil?ok=nama', r.location);
  check('name stored normalised in DB', (await db.query('select full_name from profiles where id=$1', [ID('b3')])).rows[0].full_name === 'Andrea Pratama');
  const d = text((await b.req('/siswa')).text); check('dashboard greets with new name "Andrea"', has(d, 'Selamat datang, Andrea!'));
  check('success flash shown', has(text((await b.req('/profil?ok=nama')).text), 'Nama berhasil diperbarui'));
  { const xs = await b.req('/profil?error=%3Cscript%3Ealert(1)%3C/script%3E'); check('arbitrary flash text is NOT reflected (no XSS)', !xs.text.includes('<script>alert(1)') && !has(text(xs.text), 'alert(1)')); }
  r = await b.post('/profil/password', { current: 'salah', next: 'BaruAman123', confirm: 'BaruAman123' }); check('wrong current password rejected', r.location === '/profil?error=lama', r.location);
  r = await b.post('/profil/password', { current: 'Demo12345!', next: 'short', confirm: 'short' }); check('weak password rejected', r.location === '/profil?error=pendek', r.location);
  r = await b.post('/profil/password', { current: 'Demo12345!', next: 'BaruAman123', confirm: 'Lainnya1234' }); check('mismatch rejected', r.location === '/profil?error=beda', r.location);
  r = await b.req('/profil/nama', { method: 'POST', form: { full_name: 'Hack' }, headers: { origin: 'http://evil.example' } }); check('cross-origin profile POST rejected', r.status === 403);
  r = await b.post('/profil/password', { current: 'Demo12345!', next: 'BaruAman123', confirm: 'BaruAman123' }); check('password changed', r.location === '/profil?ok=password', r.location);
  r = await b.post('/auth/logout', {}); check('logout -> /login', r.location === '/login?info=keluar', r.location);
  check('session cookies cleared', ![...b.jar.keys()].some((k) => k.startsWith('sb-') && b.jar.get(k)));
  r = await b.req('/siswa'); check('after logout /siswa requires login', r.location === '/login', r.location);
  r = await b.login('siswa3@demo.com', 'Demo12345!'); check('old password no longer works', r.location === '/login?error=salah', r.location);
  r = await b.login('siswa3@demo.com', 'BaruAman123'); check('new password works', r.location === '/siswa', r.location);
}
// teacher profile
{ const b = new Browser(); await b.login('guru1@demo.com'); const t = text((await b.req('/profil')).text); check('teacher profile shows Guru + managed classes', has(t, 'Kelas yang dikelola') && has(t, 'Kelas Demo A') && !has(t, 'Kelas Demo B')); }

const failed = results.filter((r) => !r.ok);
console.log(`\nE2E: ${results.length - failed.length}/${results.length} passed`);
failed.forEach((f) => console.log(' ✖', f.name, f.detail));
await db.end(); process.exit(failed.length ? 1 : 0);
