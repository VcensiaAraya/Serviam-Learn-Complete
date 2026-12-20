// Real-browser journey through the ORIGINAL Karya Ilmiah page embedded in the app (headless Chromium).
//   npm i --no-save puppeteer-core @sparticuz/chromium && E2E_AFTER='node supabase/tests/e2e/browser/phase5.browser.mjs' npm run test:e2e
import fs from 'node:fs';
import vm from 'node:vm';
import pg from 'pg';
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';

const APP = process.env.APP_URL, OUT = process.env.SHOT_DIR ?? '/tmp/shot';
const orig = fs.readFileSync('legacy/Website_Belajar_Karya_Ilmiah.original.html', 'utf8');
const QQ = vm.runInNewContext('(' + orig.slice(orig.indexOf('const Q=') + 8, orig.indexOf(']];', orig.indexOf('const Q=')) + 2) + ')');
const key = QQ.map((x) => x[2]), expl = QQ.map((x) => x[3]);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const S4 = '00000000-0000-0000-0000-0000000000b4';
let fails = 0; const ok = (n, c, d = '') => { console.log(`${c ? '✔' : '✖'} ${n} ${c ? '' : d}`); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await wait(150); } return false; };

const browser = await puppeteer.launch({ args: [...chromium.args, '--no-sandbox'], executablePath: await chromium.executablePath(), headless: 'shell' });
const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport({ width: 1280, height: 900 });
page.on('dialog', (d) => d.accept());
await page.goto(APP + '/login'); await page.type('input[name=email]', 'siswa4@demo.com'); await page.type('input[name=password]', 'Demo12345!');
await Promise.all([page.waitForNavigation(), page.click('button[type=submit]')]); await page.waitForNetworkIdle({ idleTime: 400 });

const openLearn = async () => { await page.goto(APP + '/belajar', { waitUntil: 'networkidle0' }); const f = page.frames().find((x) => x.url().includes('/belajar/konten')); await f.waitForSelector('#paths .path'); return f; };
let f = await openLearn();
const sec = async () => (await rows('select section_key from learning_progress where student_id=$1', [S4])).map((r) => r.section_key).sort();
const go = async (id) => { await f.evaluate((i) => go(i), id); await wait(250); };

ok('embedded page loads inside the app shell (sidebar has Belajar)', (await page.$eval('aside nav', (n) => n.innerText)).includes('Belajar'));
ok('Beranda shows "0 dari 7 bagian selesai"', (await f.$eval('#progTxt', (n) => n.textContent)).includes('0 dari 7'));
await wait(2200);
ok('Beranda stat counters end at the original values: 6 topik, 6 video, 3 simulasi, 15 soal', JSON.stringify(await f.$$eval('.stat b', (n) => n.map((x) => x.textContent))) === JSON.stringify(['6', '6', '3', '15']));
await page.screenshot({ path: `${OUT}/p5_belajar_beranda.png` });

// answer key must not exist in the browser before finishing
ok('client JS has no answer key: Q[i] has 2 items, explanations absent from the page source', await f.evaluate((e0) => Q.every((q) => q.length === 2) && !document.documentElement.outerHTML.includes(e0), expl[0]));

// ---- Materi: open all 6 lessons ----
await go('materi'); const nLes = await f.$$eval('#tabs button', (b) => b.length); ok('6 lesson tabs (original)', nLes === 6, String(nLes));
for (let i = 0; i < nLes; i++) { await f.click(`#tabs button[data-l="${i}"]`); await wait(80); }
ok('Materi progress saved to DB after viewing all lessons', await until(async () => (await sec()).includes('materi')));
// ---- Video ----
await go('video'); const vids = await f.$$eval('#vids .thumb', (b) => b.length); ok('6 videos listed', vids === 6);
await f.click('#vids .thumb[data-v="0"]'); await wait(300);
ok('video modal opens with youtube-nocookie embed of the original ID', await f.evaluate(() => document.querySelector('#modal').classList.contains('on') && document.querySelector('#frame').src.includes('youtube-nocookie.com/embed/wTSzTkvOBxM')));
await page.keyboard.press('Escape'); await f.evaluate(() => closeModal());
ok('Video progress saved', await until(async () => (await sec()).includes('video')));
// ---- Simulasi: 3 games ----
await go('simulasi');
const ORDER = await f.evaluate(() => ORDER);
for (const t of ORDER) { const btn = await f.evaluateHandle((txt) => [...document.querySelectorAll('#pool .tok')].find((b) => b.textContent === txt), t); await btn.asElement().click(); await wait(60); }
ok('game 1 (urutan sistematika) completes', (await f.$eval('#m0', (n) => n.textContent)).includes('Sempurna'));
await f.click('#gtabs button[data-g="1"]'); const D = await f.evaluate(() => D);
for (let i = 0; i < D.length; i++) { await f.click(`#dBtns [data-a="${D[i][1]}"]`); await f.click('#dNext'); await wait(60); }
ok('game 2 (fakta/opini) completes', (await f.$eval('#dN', (n) => n.textContent)).includes('Selesai'));
await f.click('#gtabs button[data-g="2"]'); await f.click('#bEx'); await wait(150);
ok('game 3 (daftar pustaka) builds the original example', (await f.$eval('#bOut', (n) => n.innerText)).includes('Keraf, Gorys. 2004.'));
ok('Simulasi progress saved after all 3', await until(async () => (await sec()).includes('simulasi')));
// ---- Latihan ----
await go('latihan'); const L = await f.evaluate(() => L);
for (let i = 0; i < L.length; i++) {
  if (L[i].t === 'pg') await f.click(`[data-d="${i}"] .opt[data-o="${L[i].a}"]`);
  else { await f.type(`[data-d="${i}"] input`, L[i].a[0]); await f.click(`[data-d="${i}"] [data-cek]`); }
  await wait(80);
}
ok('6 drills answered correctly with original feedback', (await f.$$eval('#drills .msg.ok', (n) => n.length)) === 6);
ok('Latihan progress saved', await until(async () => (await sec()).includes('latihan')));

// ---- Kuis ----
await go('pembahasan'); ok('Pembahasan is LOCKED before the quiz (original behaviour)', (await f.$eval('#review', (n) => n.innerText)).includes('masih terkunci'));
await go('kuis');
const pick = async (i, choice) => { await f.click(`#quiz .opt[data-o="${choice}"]`); await wait(60); if (i < 14) await f.click('#qn'); };
ok('quiz page shows question 1 of 15 with 5 options', (await f.$eval('#quiz .qtop', (n) => n.innerText)).includes('Soal 1 dari 15') && (await f.$$eval('#quiz .opt', (n) => n.length)) === 5);
for (let i = 0; i < 15; i++) await pick(i, i < 11 ? key[i] : (key[i] + 1) % 5);          // 11 right, 4 wrong -> 73
await wait(600);
ok('answers persisted to DB while answering (15 rows)', (await rows('select count(*)::int n from karya_quiz_answers a join karya_quiz_attempts t on t.id=a.attempt_id where t.student_id=$1', [S4]))[0].n === 15);
await f.click('#qs'); ok('quiz submitted: result card appears', await f.waitForSelector('#quiz .ring', { timeout: 6000 }).then(() => true).catch(() => false));
const shown = await f.$eval('#quiz .ring b', (n) => +n.textContent); ok('score shown = server score (11/15 → 73)', shown === 73, String(shown));
const att = (await rows('select finished, score from karya_quiz_attempts where student_id=$1', [S4]))[0]; ok('DB: attempt finished with score 73.33', att.finished && Number(att.score) === 73.33, JSON.stringify(att));
ok('message uses the original KKM wording (belum mencapai KKM 75)', (await f.$eval('#quiz', (n) => n.innerText)).includes('belum mencapai KKM (75)'));
// ---- Pembahasan ----
await f.click('#quiz [data-go="pembahasan"]'); await wait(600);
ok('Pembahasan unlocked: 15 cards, each with the ORIGINAL explanation text', await f.evaluate((ex) => { const c = [...document.querySelectorAll('#review .exp')].map((e) => e.textContent); return c.length === 15 && ex.every((t, i) => c[i].includes(t)); }, expl));
ok('review marks the right answer and "← jawabanmu" on wrong ones (4 wrong)', (await f.$$eval('#review .pill.no', (n) => n.length)) === 4 && (await f.$$eval('#review .opt.right', (n) => n.length)) === 15);
ok('Kuis + Pembahasan progress saved', await until(async () => { const s = await sec(); return s.includes('kuis') && s.includes('pembahasan'); }));
await page.screenshot({ path: `${OUT}/p5_pembahasan.png` });

// ---- reload keeps everything (DB-backed, not localStorage) ----
f = await openLearn(); await wait(300);
ok('after reload: progress map restored (5 of 7 so far… quiz+review included)', (await f.$eval('#progTxt', (n) => n.textContent)).includes('6 dari 7') || (await f.$eval('#progTxt', (n) => n.textContent)).includes('5 dari 7'), await f.$eval('#progTxt', (n) => n.textContent));
await go('kuis'); ok('after reload: quiz result card restored from DB (finished)', (await f.$eval('#quiz', (n) => n.innerText)).includes('benar'));
ok('localStorage never used', await f.evaluate(() => localStorage.length === 0));

// ---- retry: latest attempt only ----
await f.click('#retry'); await wait(600);
ok('retry: fresh quiz (Soal 1 dari 15), DB answers cleared, single attempt row', (await f.$eval('#quiz .qtop', (n) => n.innerText)).includes('Soal 1 dari 15')
  && (await rows('select count(*)::int n from karya_quiz_answers a join karya_quiz_attempts t on t.id=a.attempt_id where t.student_id=$1', [S4]))[0].n === 0 && (await rows('select count(*)::int n from karya_quiz_attempts where student_id=$1', [S4]))[0].n === 1);
f = await openLearn(); await go('pembahasan'); ok('after retry + reload: Pembahasan is locked again and no explanation text is in the page', (await f.$eval('#review', (n) => n.innerText)).includes('masih terkunci') && await f.evaluate((e0) => !document.documentElement.outerHTML.includes(e0) && Q.every((q) => q.length === 2), expl[0]));
await go('kuis'); for (let i = 0; i < 15; i++) await pick(i, key[i]); await wait(500); await f.click('#qs'); await f.waitForSelector('#quiz .ring', { timeout: 6000 });
ok('second attempt: 100 shown, DB score 100 (replaces the first)', (await f.$eval('#quiz .ring b', (n) => +n.textContent)) === 100 && Number((await rows('select score from karya_quiz_attempts where student_id=$1', [S4]))[0].score) === 100);

// ---- Refleksi ----
await go('refleksi'); await f.click('#moods [data-m="1"]'); await f.click('#checks input[data-c="0"]'); await f.click('#checks input[data-c="3"]');
await f.type('#t1', 'Ternyata menarik'); await f.type('#t4', 'Membantu sesama');
await f.click('#save'); ok('reflection saved to DB (mood 1, checks 0 & 3, texts)', await until(async () => { const r = (await rows('select * from reflections where student_id=$1', [S4]))[0]; return r?.saved_at && r.mood === 1 && r.checks[0] === true && r.checks[3] === true && r.answers[0] === 'Ternyata menarik' && r.answers[3] === 'Membantu sesama'; }));
ok('Refleksi progress saved (all 7 sections)', await until(async () => (await sec()).length === 7));
f = await openLearn(); await go('refleksi');
ok('after reload: reflection restored (mood, checkbox, text)', await f.evaluate(() => document.querySelector('#moods .mood.on')?.dataset.m === '1' && document.querySelector('#checks input[data-c="0"]').checked && document.querySelector('#t1').value === 'Ternyata menarik'));
await page.screenshot({ path: `${OUT}/p5_refleksi.png` });
await f.click('#clr'); await f.click('#clr');                                          // original: tap twice to confirm
ok('"Hapus": blank saved, hidden from teacher (saved_at null), no row deleted', await until(async () => { const r = (await rows('select * from reflections where student_id=$1', [S4]))[0]; return r && r.saved_at === null && r.mood === null && r.answers.every((x) => x === ''); }));
ok('"Unduh catatan" button still present (client-side download, unchanged)', !!(await f.$('#dl')));

// ---- responsive: every section, 3 widths, inside the frame ----
for (const [w, h, tag] of [[390, 844, 'mobile'], [820, 1000, 'tablet'], [1280, 900, 'desktop']]) {
  await page.setViewport({ width: w, height: h }); f = await openLearn();
  const bad = []; for (const id of ['beranda', 'materi', 'video', 'simulasi', 'latihan', 'kuis', 'pembahasan', 'refleksi']) {
    await f.evaluate((i) => go(i), id); await wait(200); if (await f.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) bad.push(id); }
  ok(`${tag} ${w}px: no horizontal overflow in any of the 8 sections`, bad.length === 0, bad.join(','));
  const shell = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1); ok(`${tag}: app shell has no horizontal overflow`, !shell);
  if (tag === 'mobile') { await f.evaluate(() => go('materi')); await wait(300); await page.screenshot({ path: `${OUT}/p5_mobile_materi.png` }); }
}
console.log(fails ? `\nBROWSER P5: ${fails} failed` : '\nBROWSER P5: all passed'); await db.end(); await browser.close(); process.exit(fails ? 1 : 0);
