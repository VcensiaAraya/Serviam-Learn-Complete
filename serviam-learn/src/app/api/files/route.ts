import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { contentTypeForPath, isValidStoragePath, sanitizeFilename } from '@/lib/storage';

export const dynamic = 'force-dynamic';

/**
 * Authenticated file proxy backed by the user's Supabase session.
 * Storage RLS on `storage.objects` decides whether this user may read the requested file.
 */
export async function GET(req: NextRequest) {
  const path = req.nextUrl.searchParams.get('path') ?? '';
  const nameParam = req.nextUrl.searchParams.get('name') ?? '';
  const download = req.nextUrl.searchParams.get('download') === '1';

  if (!isValidStoragePath(path)) {
    return NextResponse.json({ error: 'File tidak ditemukan' }, { status: 404 });
  }

  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Silakan masuk kembali.' }, { status: 401 });
  }

  const { data, error } = await sb.storage.from('class-files').download(path);
  if (error || !data) {
    return NextResponse.json({ error: 'File tidak tersedia atau akses ditolak.' }, { status: 404 });
  }

  const bytes = Buffer.from(await data.arrayBuffer());
  const ct = contentTypeForPath(path);
  const filename = sanitizeFilename(nameParam || path.split('/').pop() || 'dokumen');
  const inline = !download && (ct === 'application/pdf' || ct.startsWith('image/') || ct.startsWith('text/plain'));

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'content-type': ct,
      'content-length': String(bytes.byteLength),
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${filename}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
    },
  });
}
