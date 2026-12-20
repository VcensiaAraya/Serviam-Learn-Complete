import { NextResponse, type NextRequest } from 'next/server';

/** CSRF guard for cookie-authenticated POST routes: browsers always send Origin/Sec-Fetch-Site on form posts. */
export function sameOrigin(req: NextRequest): boolean {
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = req.headers.get('origin');
  if (!origin) return true; // non-browser client (no ambient cookies to abuse)
  try { return new URL(origin).host === (req.headers.get('x-forwarded-host') ?? req.headers.get('host')); } catch { return false; }
}

export const forbidden = () => new NextResponse('Forbidden', { status: 403 });

/** Absolute URL on the host the browser actually used (Host / X-Forwarded-*), not the server's bind address. */
export function publicUrl(req: NextRequest, path: string): URL {
  const rawHost = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? req.nextUrl.host).split(',')[0]!.trim();
  const host = /^[a-z0-9.\-:[\]]+$/i.test(rawHost) ? rawHost : req.nextUrl.host;
  const proto = (req.headers.get('x-forwarded-proto') ?? req.nextUrl.protocol.replace(':', '')).split(',')[0]!.trim();
  const p = new URL(path, 'http://internal.invalid');           // internal paths only; never a caller-supplied absolute URL
  return new URL(`${proto === 'https' ? 'https' : 'http'}://${host}${p.pathname}${p.search}`);
}

/** 303 redirect to an internal path only (never to user-supplied URLs). */
export function go(req: NextRequest, path: string) {
  return NextResponse.redirect(publicUrl(req, path), 303);
}
