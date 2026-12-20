import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { forbidden, go, sameOrigin } from '@/lib/http';

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return forbidden();
  const supabase = await createClient();
  await supabase.auth.signOut();
  return go(req, '/login?info=keluar');
}
export const GET = () => new NextResponse('Method Not Allowed', { status: 405 });
