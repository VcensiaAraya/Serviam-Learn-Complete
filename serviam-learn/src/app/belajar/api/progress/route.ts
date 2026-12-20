import type { NextRequest } from 'next/server';
import { badRequest, fromError, ok, studentApi } from '@/lib/api';
import { SECTION_KEYS } from '@/lib/karya';

// Records "section completed" for the signed-in student only. DB trigger additionally requires proof for kuis / pembahasan / refleksi.
export const POST = (req: NextRequest) => studentApi(req, async ({ sb, uid, body }) => {
  const section = String(body.section ?? '');
  if (!(SECTION_KEYS as readonly string[]).includes(section)) return badRequest();
  const { error } = await sb.from('learning_progress').upsert({ student_id: uid, section_key: section }, { onConflict: 'student_id,section_key', ignoreDuplicates: true });
  return error ? fromError(error.message) : ok();
});
