// Fails if the service-role key or the quiz answer key could reach browser code. Run in CI / before deploy: npm run check:secrets
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const bad = [];
const walk = (d) => readdirSync(d).forEach((f) => {
  const p = join(d, f);
  if (statSync(p).isDirectory()) return walk(p);
  const t = readFileSync(p, 'utf8');
  if (/SERVICE_ROLE|service_role/i.test(t)) bad.push(`${p}: references the service-role key`);
  // the original quiz answer key is server-only: the frontend must never query/embed it
  if (/karya_quiz_key/i.test(t)) bad.push(`${p}: references karya_quiz_key (answer key is server-only; use get_karya_quiz_review())`);
});
walk('src');
for (const f of ['.env.example']) {
  if (/NEXT_PUBLIC_[A-Z_]*SERVICE/i.test(readFileSync(f, 'utf8'))) bad.push(`${f}: service key marked NEXT_PUBLIC_`);
}
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('OK: no service-role key or karya_quiz_key references under src/, none exposed via NEXT_PUBLIC_*');
