import type { NextRequest } from 'next/server';
import { badRequest, fromError, ok, studentApi } from '@/lib/api';

export const POST = (req: NextRequest) => studentApi(req, async ({ sb, body }) => {
  const q = body.q, choice = body.choice;
  if (!Number.isInteger(q) || (q as number) < 1 || (q as number) > 15 || !Number.isInteger(choice) || (choice as number) < 0 || (choice as number) > 4) return badRequest();
  const { error } = await sb.rpc('save_karya_answer', { p_question_no: q, p_choice: choice });
  return error ? fromError(error.message) : ok();
});
