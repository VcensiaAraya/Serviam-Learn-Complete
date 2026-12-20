import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const MATERIAL_EXTS = new Set(['.pdf', '.ppt', '.pptx', '.doc', '.docx']);
export const GENERAL_EXTS = new Set(['.pdf', '.ppt', '.pptx', '.doc', '.docx', '.txt', '.png', '.jpg', '.jpeg', '.webp', '.zip']);

const BLOCKED_MIMES = new Set(['text/html', 'application/xhtml+xml', 'image/svg+xml', 'application/javascript', 'text/javascript', 'application/x-msdownload']);

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.zip': 'application/zip',
};

export function extOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i).toLowerCase() : '';
}

export function sanitizeFilename(raw: string): string {
  const base = raw.split(/[/\\]/).pop() ?? 'file';
  const ext = extOf(base);
  const stem = (ext ? base.slice(0, -ext.length) : base).replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'file';
  return `${stem}${ext}`;
}

export function validateFile(file: File, mode: 'material' | 'general'): { ok: true; ext: string; safeName: string; contentType: string } | { ok: false; error: 'file_size' | 'file_type' } {
  if (!file || file.size <= 0 || file.size > MAX_FILE_BYTES) return { ok: false, error: 'file_size' };
  const ext = extOf(file.name);
  const allow = mode === 'material' ? MATERIAL_EXTS : GENERAL_EXTS;
  if (!allow.has(ext)) return { ok: false, error: 'file_type' };
  const mime = (file.type ?? '').toLowerCase().split(';')[0]!.trim();
  if (mime && BLOCKED_MIMES.has(mime)) return { ok: false, error: 'file_type' };
  const safeName = sanitizeFilename(file.name);
  return { ok: true, ext, safeName, contentType: MIME_BY_EXT[ext] ?? 'application/octet-stream' };
}

export function safeHttpUrl(raw: string): string | null {
  const s = raw.trim();
  if (!s || s.length > 2000) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function extractYouTubeId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    let id = '';
    if (host === 'youtu.be') {
      id = u.pathname.split('/').filter(Boolean)[0] ?? '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (u.pathname === '/watch') id = u.searchParams.get('v') ?? '';
      else if (u.pathname.startsWith('/embed/') || u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/live/')) {
        id = u.pathname.split('/').filter(Boolean)[1] ?? '';
      }
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export async function uploadClassFile(
  sb: SupabaseClient,
  opts: { classId: string; folder: 'forum' | 'materials' | 'assignments' | `submissions/${string}`; file: File; mode: 'material' | 'general' },
): Promise<{ ok: true; path: string; name: string; size: number } | { ok: false; error: string }> {
  const v = validateFile(opts.file, opts.mode);
  if (!v.ok) return v;
  const bytes = new Uint8Array(await opts.file.arrayBuffer());
  if (bytes.byteLength <= 0 || bytes.byteLength > MAX_FILE_BYTES) return { ok: false, error: 'file_size' };
  const path = `${opts.classId}/${opts.folder}/${crypto.randomUUID()}-${v.safeName}`;
  const { error } = await sb.storage.from('class-files').upload(path, bytes, { contentType: v.contentType, upsert: false });
  if (error) {
    const m = error.message.toLowerCase();
    if (m.includes('row-level security') || m.includes('unauthorized') || m.includes('forbidden')) return { ok: false, error: 'forbidden' };
    if (m.includes('payload') || m.includes('size') || m.includes('limit')) return { ok: false, error: 'file_size' };
    return { ok: false, error: 'upload_failed' };
  }
  return { ok: true, path, name: opts.file.name.slice(0, 255), size: bytes.byteLength };
}

export function fileAccessUrl(path: string, name?: string | null, download = false): string {
  const p = new URLSearchParams({ path });
  if (name) p.set('name', name);
  if (download) p.set('download', '1');
  return `/api/files?${p.toString()}`;
}

export function fmtBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isValidStoragePath(path: string): boolean {
  if (!path || path.includes('..') || path.startsWith('/') || path.includes('\\')) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/(forum|materials|assignments|submissions)\/.+/i.test(path);
}

export function contentTypeForPath(path: string): string {
  return MIME_BY_EXT[extOf(path)] ?? 'application/octet-stream';
}
