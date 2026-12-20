// Real-browser (headless Chromium) check of Phase 4 flows. Optional dev check:
//   npm i --no-save puppeteer-core @sparticuz/chromium && E2E_AFTER='node supabase/tests/e2e/browser/phase4.browser.mjs' npm run test:e2e
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const APP = process.env.APP_URL, OUT = process.env.SHOT_DIR ?? '/tmp/shot';
const browser = await puppeteer.launch({ args: [...chromium.args, '--no-sandbox'], executablePath: await chromium.executablePath(), headless: 'shell' });
let fails = 0; const ok = (n, c, d = '') => { console.log(`${c ? '✔' : '✖'} ${n} ${c ? '' : d}`); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(email, w = 1280, h = 900) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport({ width: w, height: h });
  page.on('dialog', (d) => d.accept());
  await page.goto(APP + '/login'); await page.type('input[name=email]', email); await page.type('input[name=password]', 'Demo12345!');
  await Promise.all([page.waitForNavigation(), page.click('button[type=submit]')]); await page.waitForNetworkIdle({ idleTime: 400 }); return { ctx, page };
}
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
const bodyText = (p) => p.evaluate(() => document.body.innerText);
const clickText = async (p, sel, txt) => { for (const h of await p.$$(sel)) { if ((await h.evaluate((n) => n.textContent)).includes(txt)) { await h.click(); return true; } } return false; };

// teacher creates a class through the header modal
const T = await open('guru2@demo.com'); const tp = T.page;
await clickText(tp, 'header button', 'Buat kelas'); await tp.waitForSelector('dialog[open] input[name=name]');
await tp.type('dialog[open] input[name=name]', 'Kelas Browser'); await tp.type('dialog[open] input[name=subject]', 'Bahasa');
await Promise.all([tp.waitForNavigation(), tp.click('dialog[open] button[type=submit]')]); await tp.waitForNetworkIdle({ idleTime: 400 });
ok('modal: create class lands on class settings', /\/kelas\/[0-9a-f-]{36}\/pengaturan/.test(tp.url()), tp.url());
const classId = tp.url().match(/kelas\/([0-9a-f-]{36})/)[1];
const code = await tp.$eval('header span.font-mono', (n) => n.textContent.trim()); ok('header shows 6-char class code to teacher', /^[A-Z0-9]{6}$/.test(code), code);
await tp.screenshot({ path: `${OUT}/p4_teacher_settings.png`, fullPage: true });
ok('settings: no horizontal overflow (desktop)', !(await overflow(tp)));

// student joins through the header modal (wrong code first)
const S = await open('siswa1@demo.com', 390, 844); const sp = S.page;
await clickText(sp, 'header button', 'Gabung kelas'); await sp.waitForSelector('dialog[open] input[name=code]');
await sp.type('dialog[open] input[name=code]', 'ZZZZZZ'); await sp.click('dialog[open] button[type=submit]'); await sp.waitForSelector('dialog[open] [role=alert]');
ok('modal: wrong code shows "Kode tidak ditemukan"', (await sp.$eval('dialog[open] [role=alert]', (n) => n.textContent)).includes('Kode tidak ditemukan'));
await sp.$eval('dialog[open] input[name=code]', (n) => (n.value = '')); await sp.type('dialog[open] input[name=code]', code.toLowerCase());
await Promise.all([sp.waitForNavigation(), sp.click('dialog[open] button[type=submit]')]); await sp.waitForNetworkIdle({ idleTime: 400 });
ok('modal: valid code joins and opens the class', sp.url().includes(`/kelas/${classId}/presensi`), sp.url());
ok('student page (mobile) has no horizontal overflow', !(await overflow(sp)));
ok('student does not see class code or Pengaturan tab', !(await bodyText(sp)).includes(code) && !(await bodyText(sp)).includes('Pengaturan'));

// teacher creates + opens a session in the browser
await tp.goto(`${APP}/kelas/${classId}/presensi`);
await tp.type('input[name=title]', 'Pertemuan Browser'); await Promise.all([tp.waitForNavigation(), tp.click('form[action$="/presensi/buat"] button[type=submit]')]);
ok('teacher: session form -> detail page with flash', /presensi\/[0-9a-f-]{36}/.test(tp.url()) && (await bodyText(tp)).includes('Sesi presensi dibuat'));
const detailUrl = tp.url().split('?')[0];
ok('teacher detail shows the student as "Belum presensi"', (await bodyText(tp)).includes('Belum presensi'));

// student checks in
await sp.goto(`${APP}/kelas/${classId}/presensi`); ok('student sees open-session banner', (await bodyText(sp)).includes('Hadir sekarang'));
await sp.screenshot({ path: `${OUT}/p4_student_presensi_mobile.png`, fullPage: true });
await Promise.all([sp.waitForNavigation(), clickText(sp, 'button', 'Hadir sekarang')]);
ok('student check-in -> success message, button gone', (await bodyText(sp)).includes('Presensi berhasil dicatat') && !(await bodyText(sp)).includes('Hadir sekarang'));
await tp.goto(detailUrl, { waitUntil: 'networkidle0' }); const row = await bodyText(tp); ok('teacher sees student as Hadir with a time', /Hadir\s+\d{2}[.:]\d{2}/.test(row) || (row.includes('Hadir') && !row.includes('Belum presensi')));

// teacher manual change + close (confirm dialog auto-accepted)
await tp.select('table select[name=status]', 'izin'); await Promise.all([tp.waitForNavigation(), clickText(tp, 'table button', 'Simpan')]);
ok('teacher manual status -> Izin', (await bodyText(tp)).includes('Status presensi disimpan') && /Izin/.test(await bodyText(tp)));
await Promise.all([tp.waitForNavigation(), clickText(tp, 'button', 'Tutup presensi')]); ok('teacher closes session (confirm dialog)', (await bodyText(tp)).includes('Presensi ditutup'));
await tp.screenshot({ path: `${OUT}/p4_teacher_session.png`, fullPage: true });
await tp.goto(`${APP}/kelas/${classId}/presensi`); await tp.screenshot({ path: `${OUT}/p4_teacher_presensi.png`, fullPage: true });

// kick with confirm, copy button, tabs
await tp.goto(`${APP}/kelas/${classId}/anggota`, { waitUntil: 'networkidle0' }); ok('members tab: Siswa (1)', (await bodyText(tp)).includes('Siswa (1)'));
await Promise.all([tp.waitForNavigation(), clickText(tp, 'button', 'Keluarkan')]); const after = await bodyText(tp);
ok('kick (confirm dialog) removes student', after.includes('Siswa dikeluarkan dari kelas') && after.includes('Siswa (0)'));
const kr = await sp.goto(`${APP}/kelas/${classId}/anggota`, { waitUntil: "networkidle0" }); const kt = await bodyText(sp); ok('kicked student gets a 404 page', kr.status() === 404 && /tidak ditemukan|could not be found/i.test(kt), `${kr.status()} ${kt.slice(0, 120)}`);

// responsive: teacher pages at mobile and tablet
for (const [w, h, tag] of [[390, 844, 'mobile'], [820, 1000, 'tablet']]) {
  const X = await open('guru2@demo.com', w, h);
  for (const path of [`/kelas/${classId}/presensi`, `/kelas/${classId}/presensi/${detailUrl.split('/').pop()}`, `/kelas/${classId}/anggota`, `/kelas/${classId}/pengaturan`, '/guru']) {
    await X.page.goto(APP + path, { waitUntil: 'networkidle0' }); ok(`teacher ${tag} ${path.replace(classId, ':id').replace(/[0-9a-f-]{36}/, ':sid')}: no horizontal overflow`, !(await overflow(X.page)));
  }
  if (tag === 'mobile') { await X.page.goto(`${APP}/kelas/${classId}/presensi`); await X.page.screenshot({ path: `${OUT}/p4_teacher_presensi_mobile.png`, fullPage: true }); }
  await X.ctx.close();
}
console.log(fails ? `\nBROWSER: ${fails} failed` : '\nBROWSER: all passed'); await browser.close(); process.exit(fails ? 1 : 0);
