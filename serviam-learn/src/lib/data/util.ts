import type { PostgrestError } from '@supabase/supabase-js';

/** Unwraps a Supabase list result or throws (caught by the route's error boundary). */
export function must<T>(res: { data: T[] | null; error: PostgrestError | null }, what: string): T[] {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data ?? [];
}
export function one<T>(res: { data: T | null; error: PostgrestError | null }, what: string): T | null {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}
export const pct = (n: number, d: number): number | null => (d > 0 ? Math.round((n / d) * 100) : null);
export const avg = (xs: number[]): number | null => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
export const group = <T, K extends string>(xs: T[], key: (x: T) => K) =>
  xs.reduce((m, x) => { (m[key(x)] ||= []).push(x); return m; }, {} as Record<string, T[]>);
