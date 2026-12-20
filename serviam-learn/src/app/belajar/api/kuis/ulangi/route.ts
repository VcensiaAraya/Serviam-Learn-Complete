import type { NextRequest } from 'next/server';
import { fromError, ok, studentApi } from '@/lib/api';

// Retry: only the LATEST attempt exists (answers cleared, same attempt row reused, section progress is kept like the original).
export const POST = (req: NextRequest) => studentApi(req, async ({ sb }) => {
  const { error } = await sb.rpc('reset_karya_quiz');
  return error ? fromError(error.message) : ok();
});
