// Builds the Karya Ilmiah learning page from the ORIGINAL file (legacy/Website_Belajar_Karya_Ilmiah.original.html).
//   node scripts/build-karya.mjs         -> writes generated files
//   node scripts/build-karya.mjs --check -> fails if generated files are out of date
// The original content is never retyped: it is read from the original and only the PATCHES below are applied.
// Every patch is recorded (find/replace) so scripts/verify-karya.mjs can reverse them and prove nothing else changed.
import fs from 'node:fs';
import vm from 'node:vm';

export const ORIGINAL = 'legacy/Website_Belajar_Karya_Ilmiah.original.html';
const OUT_PAGE = 'src/content/generated/karya-page.ts';
const OUT_QUESTIONS = 'src/content/generated/karya-questions.ts';
const OUT_PATCHES = 'src/content/generated/karya-patches.json';
const OUT_SQL = 'supabase/migrations/0008_karya_quiz_key_data.sql';

export function build(src) {
  const patches = [];
  const slice = (from, to) => {                     // exact substring [from .. to] (inclusive), markers must be unique
    const i = src.indexOf(from); if (i < 0 || src.indexOf(from, i + 1) >= 0) throw new Error(`marker not unique/found: ${from.slice(0, 50)}`);
    const j = src.indexOf(to, i + from.length); if (j < 0) throw new Error(`end marker not found: ${to.slice(0, 50)}`);
    return src.slice(i, j + to.length);
  };
  const patch = (id, find, replace) => { if (src.split(find).length !== 2) throw new Error(`patch ${id}: find text not unique`); patches.push({ id, find, replace }); };

  // ---- quiz data: the answer key + explanations leave the client entirely ----
  const qText = slice('const Q=[', ']];');
  const Q = vm.runInNewContext(qText.slice('const Q='.length, -1));
  if (Q.length !== 15 || Q.some((q) => q.length !== 4 || q[1].length !== 5)) throw new Error('unexpected quiz shape');
  const stripped = 'const Q=' + JSON.stringify(Q.map((q) => [q[0], q[1]])) + ';';

  // ---- LMS shell integration: remove duplicate brand header & avoid nested scroll ----
  patch('embed-style', '</style>\n</head>',
`/* Serviam Learn LMS embed integration: hide duplicate brand logo, clean visible sub-nav, no nested scroll */
header{position:relative;top:auto;background:#fff;box-shadow:none;border-bottom:1px solid rgba(11,37,89,.08)}
header .logo,header .burger{display:none!important}
header .nav{justify-content:flex-start;height:auto!important;padding:10px 14px;gap:6px}
header .menu{display:flex!important;position:static!important;flex-direction:row!important;flex-wrap:nowrap!important;overflow-x:auto!important;background:transparent!important;border:0!important;border-radius:0!important;padding:2px 0!important;box-shadow:none!important;width:100%!important;gap:6px!important;opacity:1!important;visibility:visible!important;transform:none!important;-webkit-overflow-scrolling:touch}
header .menu button{flex:0 0 auto;white-space:nowrap;padding:8px 12px!important;font-size:13.5px!important}
header .menu button span{display:inline!important;margin-right:5px}
body{overflow-x:hidden;background:#f4f9fd}
main{padding-top:16px}
</style>
</head>`);

  patch('storage', slice('const store={get(k,d)', ';return true}catch(e){return false}}};'),
`const SV=/*__SERVIAM_STATE__*/{};
const store={get(k,d){return SV[k]!==undefined?SV[k]:d},set(k,v){SV[k]=v;return true}};
const api=async(p,b)=>{if(SV.preview)return{ok:false,preview:true,message:'Mode pratinjau guru: aksi penyimpanan dinonaktifkan.'};try{const r=await fetch('/belajar/api/'+p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{}),credentials:'same-origin'});let j={};try{j=await r.json()}catch(e){}return Object.assign({ok:r.ok},j)}catch(e){return{ok:false}}};
const pend=[];let sending=false;
async function submitQuiz(){if(SV.preview){toast('Mode pratinjau guru: kuis tidak dapat dikirim sebagai siswa.');return}if(sending)return;sending=true;try{await Promise.all(pend);const r=await api('kuis/selesai');if(!r.ok){toast(r.message||'Kuis belum terkirim. Coba lagi.');return}rev=r.review;fin=true;mark('kuis');renderQuiz();if(rev.filter(x=>x.k===x.a).length/Q.length>=.745)confetti()}finally{sending=false}}`);
  patch('progress', slice('function mark(k){', 'renderPaths()}'),
    "function mark(k){if(SV.preview||done[k])return;done[k]=1;renderPaths();api('progress',{section:k}).then(r=>{if(!r.ok)toast('Progres belum tersimpan. Periksa koneksi.')})}");
  patch('quiz-data', qText, stripped);
  patch('quiz-state', "let qi=0,ans=store.get('ans',Array(Q.length).fill(null)),fin=store.get('fin',false);",
    "let qi=0,ans=store.get('ans',Array(Q.length).fill(null)),fin=store.get('fin',false),rev=store.get('rev',null),saved=[...ans];");
  patch('quiz-score', 'const c=Q.filter((q,i)=>ans[i]===q[2]).length,s=Math.round(c/Q.length*100);', 'const c=rev.filter(r=>r.k===r.a).length,s=Math.round(c/Q.length*100);');
  patch('quiz-retry', slice("$('#retry').onclick=()=>{", 'renderQuiz()};return}'),
    "$('#retry').onclick=async()=>{if(SV.preview){toast('Mode pratinjau guru.');return}const r=await api('kuis/ulangi');if(!r.ok){toast('Gagal mengulang kuis. Coba lagi.');return}ans=Array(Q.length).fill(null);saved=[...ans];fin=false;rev=null;qi=0;renderQuiz()};return}");
  patch('quiz-save', 'function saveQ(){store.set(\'ans\',ans);store.set(\'fin\',fin)}',
    "function saveQ(){if(SV.preview)return;ans.forEach((v,i)=>{if(v!==null&&v!==saved[i]){saved[i]=v;pend.push(api('jawaban',{q:i+1,choice:v}).then(r=>{if(!r.ok){saved[i]=undefined;toast('Jawaban belum tersimpan. Periksa koneksi.')}}))}})}");
  patch('quiz-submit', "fin=true;saveQ();mark('kuis');renderQuiz();if(Q.filter((q,i)=>ans[i]===q[2]).length/Q.length>=.745)confetti()", 'void submitQuiz()');
  patch('review-ok', 'const ok=ans[i]===q[2];return', 'const ok=rev[i].a===rev[i].k;return');
  patch('review-right', "${j===q[2]?'right':j===ans[i]?'wrong':''}", "${j===rev[i].k?'right':j===rev[i].a?'wrong':''}");
  patch('review-mine', "${j===ans[i]?' &nbsp;← jawabanmu':''}", "${j===rev[i].a?' &nbsp;← jawabanmu':''}");
  patch('review-exp', '${q[3]}', '${rev[i].e}');
  patch('reflection-save', slice("$('#save').onclick=()=>{", 'confetti()};'),
    "$('#save').onclick=async()=>{if(SV.preview){toast('Mode pratinjau guru: refleksi tidak dapat disimpan.');return}readRef();if(R.m<0){toast('Pilih dulu perasaanmu di nomor 1, ya');return}\n  const r=await api('refleksi',{m:R.m,c:C.map((_,i)=>!!R.c[i]),t:R.t,saved:true});if(r.ok)mark('refleksi');toast(r.ok?'💚 Refleksimu tersimpan. Terima kasih!':'Refleksi belum tersimpan. Pakai “Unduh catatan”, ya');if(r.ok)confetti()};");
  patch('reflection-clear', slice("armed=0;R={m:-1,c:[],t:['','','','']};store.set('ref',R);", "toast('Refleksi dihapus')}"),
    "if(SV.preview){toast('Mode pratinjau guru: refleksi tidak dapat diubah.');return}armed=0;R={m:-1,c:[],t:['','','','']};api('refleksi',{m:-1,c:[false,false,false,false,false],t:['','','',''],saved:false}).then(r=>{renderRef();toast(r.ok?'Refleksi dihapus':'Refleksi belum terhapus. Coba lagi.')})}");
  patch('reflection-note', 'Catatanmu tersimpan di perangkat ini.', 'Catatanmu tersimpan di akunmu dan dapat dibaca gurumu.');

  // ---- Auto-height postMessage so parent iframe expands smoothly without nested scroll ----
  patch('embed-resize', "renderPaths();go('beranda');\n</script>",
`renderPaths();go('beranda');
(function(){
  let last=0;
  const send=()=>{const h=Math.max(document.body.scrollHeight,document.documentElement.scrollHeight);if(h>100&&Math.abs(h-last)>2){last=h;try{window.parent.postMessage({type:'serviam-karya-height',height:h},window.location.origin)}catch(e){}}};
  window.addEventListener('load',send);window.addEventListener('resize',send);
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(send).observe(document.body);
  if(typeof MutationObserver!=='undefined')new MutationObserver(()=>requestAnimationFrame(send)).observe(document.body,{childList:true,subtree:true,attributes:true});
  setTimeout(send,80);setTimeout(send,400);
})();
</script>`);

  let page = src; for (const p of patches) page = page.replace(p.find, () => p.replace);
  const questionsTs = `// GENERATED by scripts/build-karya.mjs — question text & 5 options ONLY (no answer key or explanations).\nexport const KARYA_QUESTIONS: readonly { no: number; question: string; options: readonly string[] }[] = ${JSON.stringify(Q.map((q, i) => ({ no: i + 1, question: q[0], options: q[1] })), null, 2)};\n`;
  const sql = `-- GENERATED by scripts/build-karya.mjs from the ORIGINAL quiz (Q[i][2] = correct option index, Q[i][3] = explanation).
-- Server-only table: no client role has any privilege on karya_quiz_key (see 0003/0005). Re-runnable.
insert into public.karya_quiz_key (question_no, correct_option, explanation) values
${Q.map((q, i) => `  (${i + 1}, ${q[2]}, '${q[3].replace(/'/g, "''")}')`).join(',\n')}
on conflict (question_no) do update set correct_option = excluded.correct_option, explanation = excluded.explanation;
`;
  return { page, questionsTs, patches, sql, Q };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const { page, questionsTs, patches, sql } = build(fs.readFileSync(ORIGINAL, 'utf8'));
  const files = {
    [OUT_PAGE]: `// GENERATED by scripts/build-karya.mjs from legacy/Website_Belajar_Karya_Ilmiah.original.html — do not edit.\nexport const KARYA_PAGE: string = ${JSON.stringify(page)};\n`,
    [OUT_QUESTIONS]: questionsTs,
    [OUT_PATCHES]: JSON.stringify(patches, null, 1) + '\n',
    [OUT_SQL]: sql,
  };
  if (process.argv.includes('--check')) {
    const stale = Object.entries(files).filter(([f, c]) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== c).map(([f]) => f);
    if (stale.length) { console.error('Out of date:\n ' + stale.join('\n ') + '\nRun: node scripts/build-karya.mjs'); process.exit(1); }
    console.log('OK: generated Karya Ilmiah files are up to date');
  } else { for (const [f, c] of Object.entries(files)) fs.writeFileSync(f, c); console.log(`wrote ${Object.keys(files).join(', ')} (${patches.length} patches)`); }
}
