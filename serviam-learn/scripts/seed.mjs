// Seeds demo accounts + 2 classes. Uses the SERVICE ROLE key, so it runs only on your machine/CI:
//   npm run seed            (idempotent: safe to re-run)
//   npm run seed -- --reset-passwords   (also resets every seeded user's password)
// This file lives outside src/ and is never bundled into the browser.
import { createClient } from '@supabase/supabase-js';
import { teachers, students, classes } from './seed-data.mjs';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.SEED_DEMO_PASSWORD;
const resetPw = process.argv.includes('--reset-passwords');
if (!url || !key || !password || url.includes('YOUR-PROJECT') || key.includes('YOUR-SERVICE')) {
  console.error('Missing/placeholder env. Fill NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SEED_DEMO_PASSWORD in .env.local');
  process.exit(1);
}
if (password.length < 8) { console.error('SEED_DEMO_PASSWORD must be at least 8 characters'); process.exit(1); }
const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
const fail = (what, error) => { console.error(`✖ ${what}: ${error.message}`); process.exit(1); };

async function findUser(email) {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) fail('listUsers', error);
    const hit = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit || data.users.length < 200) return hit ?? null;
  }
}

async function ensureUser({ email, name }, role) {
  const existing = await findUser(email);
  if (existing) {
    if (resetPw) {
      const { error } = await admin.auth.admin.updateUserById(existing.id, { password, app_metadata: { role }, user_metadata: { full_name: name } });
      if (error) fail(`update ${email}`, error);
    }
    console.log(`• ${role.padEnd(7)} ${email} (exists)`);
    return existing.id;
  }
  // role goes in app_metadata (admin-only); the DB trigger creates the profiles row from it
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, app_metadata: { role }, user_metadata: { full_name: name },
  });
  if (error) fail(`create ${email}`, error);
  console.log(`+ ${role.padEnd(7)} ${email}`);
  return data.user.id;
}

const ids = {};
for (const t of teachers) ids[t.email] = await ensureUser(t, 'teacher');
for (const s of students) ids[s.email] = await ensureUser(s, 'student');

// belt and braces: confirm the trigger created every profile with the right role
const { data: profs, error: pe } = await admin.from('profiles').select('id,email,role');
if (pe) fail('read profiles (did you run the migrations?)', pe);
for (const t of teachers) if (profs.find((p) => p.id === ids[t.email])?.role !== 'teacher') fail('role check', new Error(`${t.email} is not a teacher`));
for (const s of students) if (profs.find((p) => p.id === ids[s.email])?.role !== 'student') fail('role check', new Error(`${s.email} is not a student`));

console.log('\nClasses');
for (const c of classes) {
  const teacher_id = ids[c.teacher];
  let { data: row, error } = await admin.from('classes').select('id,class_code').eq('teacher_id', teacher_id).eq('name', c.name).maybeSingle();
  if (error) fail('select class', error);
  if (!row) {
    ({ data: row, error } = await admin.from('classes').insert({ teacher_id, name: c.name, subject: c.subject, description: c.description }).select('id,class_code').single());
    if (error) fail('insert class', error);
  }
  const rows = c.members.map((m) => ({ class_id: row.id, student_id: ids[m], active: true }));
  const { error: me } = await admin.from('class_members').upsert(rows, { onConflict: 'class_id,student_id' });
  if (me) fail('members', me);
  console.log(`• ${c.name}  code=${row.class_code}  teacher=${c.teacher}  students=${c.members.join(', ')}`);
}
console.log(`\nDone. Log in with any seeded email and the password from SEED_DEMO_PASSWORD.`);
