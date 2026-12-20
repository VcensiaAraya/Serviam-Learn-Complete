// Real-browser (headless Chrome) complete E2E + responsive + visual verification & screenshot capture.
// Run via: E2E_AFTER='SHOT_DIR=docs/screenshots node supabase/tests/e2e/browser/complete.browser.mjs' npm run test:e2e
import fs from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
let puppeteer;
try { puppeteer = req('puppeteer-core'); } catch { puppeteer = req('/tmp/pptr/node_modules/puppeteer-core'); }

const APP = process.env.APP_URL;
const OUT = process.env.SHOT_DIR ?? 'docs/screenshots';
fs.mkdirSync(OUT, { recursive: true });

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
});

let pass = 0, fail = 0;
const ok = (n, c, d = '') => {
  if (c) { pass++; console.log(`  ✔ ${n}`); }
  else { fail++; console.log(`  ✖ ${n} ${d}`); }
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
const bodyText = (p) => p.evaluate(() => document.body.innerText);

async function open(email, w = 1280, h = 900) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: w, height: h });
  page.on('dialog', (d) => d.accept());
  await page.goto(APP + '/login', { waitUntil: 'networkidle0' });
  await page.type('input[name=email]', email);
  await page.type('input[name=password]', 'Demo12345!');
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('button[type=submit]')]);
  return { ctx, page };
}

// Find the populated test class created during e2e.phase6_8.test.mjs ("Kelas Lengkap P6-8")
const T = await open('guru1@demo.com', 1280, 900);
const tp = T.page;
const tDash = await bodyText(tp);
ok('teacher dashboard loads cleanly', tDash.includes('Halo, Guru Demo 1') && tDash.includes('Analitik') && tDash.includes('Pratinjau Belajar'));
ok('teacher dashboard desktop: no horizontal overflow', !(await overflow(tp)));
await tp.screenshot({ path: `${OUT}/final_teacher_dashboard.png`, fullPage: true });

// Extract Kelas Lengkap P6-8 link
const classHref = await tp.evaluate(() => {
  const a = [...document.querySelectorAll('a')].find((el) => el.textContent?.includes('Kelas Lengkap P6-8'));
  return a?.getAttribute('href') ?? null;
});
ok('found Kelas Lengkap P6-8 link on teacher dashboard', !!classHref, String(classHref));
const CID = classHref.match(/kelas\/([0-9a-f-]{36})/)[1];

// Teacher views Forum, Materials, Assignments, Quizzes, Grades, Analytics, Student Detail, and /belajar Preview
const teacherPages = [
  [`/kelas/${CID}/forum`, 'final_forum_teacher.png', 'Selamat datang di kelas Karya Ilmiah!'],
  [`/kelas/${CID}/materi`, 'final_materi_teacher.png', 'Topik 1: Metodologi Penelitian'],
  [`/kelas/${CID}/tugas`, 'final_tugas_teacher.png', 'Tugas Proposal Bab 1'],
  [`/kelas/${CID}/kuis`, 'final_kuis_teacher.png', 'Kuis Struktur Karya Ilmiah'],
  [`/kelas/${CID}/nilai`, 'final_nilai_teacher.png', 'Rekap nilai kelas'],
  ['/guru/analitik', 'final_teacher_analytics.png', 'Analitik Pembelajaran'],
  ['/guru/siswa/00000000-0000-0000-0000-0000000000b5', 'final_teacher_student_review.png', 'Review jawaban Kuis Karya Ilmiah'],
];

for (const [path, shot, expected] of teacherPages) {
  await tp.goto(APP + path, { waitUntil: 'networkidle0' });
  const txt = await bodyText(tp);
  ok(`teacher desktop ${path}: renders expected content`, txt.includes(expected), txt.slice(0, 140));
  ok(`teacher desktop ${path}: no horizontal overflow`, !(await overflow(tp)));
  await tp.screenshot({ path: `${OUT}/${shot}`, fullPage: true });
}

// Teacher Preview of /belajar: verify banner, NO duplicate brand logo visible, auto-height iframe (>600px)
await tp.goto(APP + '/belajar', { waitUntil: 'networkidle0' });
await wait(700);
const previewFrame = tp.frames().find((f) => f.url().includes('/belajar/konten'));
const previewChecks = await tp.evaluate(() => {
  const ifr = document.querySelector('iframe[src="/belajar/konten"]');
  return { hasBanner: document.body.innerText.includes('Mode Pratinjau Guru'), height: ifr ? ifr.getBoundingClientRect().height : 0 };
});
const noDupLogo = previewFrame
  ? await previewFrame.evaluate(() => {
      const logo = document.querySelector('header .logo');
      return !logo || getComputedStyle(logo).display === 'none';
    })
  : false;
ok('teacher /belajar preview: banner shown, duplicate logo hidden, iframe auto-resized', previewChecks.hasBanner && noDupLogo && previewChecks.height > 600, JSON.stringify({ ...previewChecks, noDupLogo }));
ok('teacher /belajar preview desktop: no horizontal overflow', !(await overflow(tp)));
await tp.screenshot({ path: `${OUT}/final_teacher_belajar_preview.png` });

// Student journey & screenshots
const S = await open('siswa1@demo.com', 1280, 900);
const sp = S.page;
const sDash = await bodyText(sp);
ok('student dashboard loads cleanly', sDash.includes('Selamat datang, Siswa!') && sDash.includes('Kelas Lengkap P6-8'));
ok('student dashboard desktop: no horizontal overflow', !(await overflow(sp)));
await sp.screenshot({ path: `${OUT}/final_student_dashboard.png`, fullPage: true });

for (const [path, shot, expected] of [
  [`/kelas/${CID}/forum`, 'final_forum_student.png', 'Mulai diskusi kelas'],
  [`/kelas/${CID}/materi`, 'final_materi_student.png', 'Panduan Penulisan'],
  [`/kelas/${CID}/nilai`, 'final_nilai_student.png', 'Daftar nilaiku'],
]) {
  await sp.goto(APP + path, { waitUntil: 'networkidle0' });
  const txt = await bodyText(sp);
  ok(`student desktop ${path}: renders expected content`, txt.includes(expected));
  ok(`student desktop ${path}: no horizontal overflow`, !(await overflow(sp)));
  await sp.screenshot({ path: `${OUT}/${shot}`, fullPage: true });
}

// Student /belajar auto-height & no duplicate logo
await sp.goto(APP + '/belajar', { waitUntil: 'networkidle0' });
await wait(700);
const sFrame = sp.frames().find((f) => f.url().includes('/belajar/konten'));
const sFrameCheck = sFrame
  ? await sFrame.evaluate(() => {
      const logo = document.querySelector('header .logo');
      return { logoHidden: !logo || getComputedStyle(logo).display === 'none', innerOverflow: document.documentElement.scrollWidth > window.innerWidth + 1 };
    })
  : { logoHidden: false, innerOverflow: true };
ok('student /belajar: duplicate header hidden & no inner overflow', sFrameCheck.logoHidden && !sFrameCheck.innerOverflow, JSON.stringify(sFrameCheck));
await sp.screenshot({ path: `${OUT}/final_student_belajar.png` });

// Responsive checks at Phone (390px) and Tablet (820px) across key pages for BOTH teacher and student
for (const [w, h, tag] of [[390, 844, 'mobile'], [820, 1000, 'tablet']]) {
  await tp.setViewport({ width: w, height: h });
  for (const path of ['/guru', '/guru/analitik', `/kelas/${CID}/forum`, `/kelas/${CID}/materi`, `/kelas/${CID}/tugas`, `/kelas/${CID}/kuis`, `/kelas/${CID}/nilai`, '/belajar']) {
    await tp.goto(APP + path, { waitUntil: 'networkidle0' });
    await wait(250);
    ok(`teacher ${tag} (${w}px) ${path.replace(CID, ':id')}: no horizontal overflow`, !(await overflow(tp)));
  }
  if (tag === 'mobile') {
    await tp.goto(APP + '/guru/analitik', { waitUntil: 'networkidle0' });
    await tp.screenshot({ path: `${OUT}/final_teacher_analytics_mobile.png`, fullPage: true });
  }

  await sp.setViewport({ width: w, height: h });
  for (const path of ['/siswa', `/kelas/${CID}/forum`, `/kelas/${CID}/materi`, `/kelas/${CID}/tugas`, `/kelas/${CID}/kuis`, `/kelas/${CID}/nilai`, '/belajar']) {
    await sp.goto(APP + path, { waitUntil: 'networkidle0' });
    await wait(250);
    ok(`student ${tag} (${w}px) ${path.replace(CID, ':id')}: no horizontal overflow`, !(await overflow(sp)));
  }
  if (tag === 'mobile') {
    await sp.goto(APP + `/kelas/${CID}/forum`, { waitUntil: 'networkidle0' });
    await sp.screenshot({ path: `${OUT}/final_student_forum_mobile.png`, fullPage: true });
  }
}

await T.ctx.close();
await S.ctx.close();
await browser.close();
console.log(`\nREAL BROWSER COMPLETE: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
