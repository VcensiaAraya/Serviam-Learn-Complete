import { cache } from 'react';
import { notFound } from 'next/navigation';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadClass } from '@/lib/data/classroom';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Per-request cached: layout and page share one lookup. 404 for anything the viewer may not see (no existence leak). */
export const getClassPage = cache(async (classId: string) => {
  if (!UUID.test(classId)) notFound();
  const profile = await requireProfile();
  const sb = await createClient();
  const cls = await loadClass(sb, profile, classId);
  if (!cls) notFound();
  return { profile, sb, cls };
});
