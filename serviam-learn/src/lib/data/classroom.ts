import type { SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '@/lib/auth';
import { group, must, one, pct } from './util';

export type ClassCtx = {
  id: string; name: string; subject: string; description: string | null; archived: boolean;
  teacherId: string; teacherName: string; role: 'teacher' | 'student'; code: string | null; // code only for the owner teacher
};

/** Returns null (-> 404) unless the viewer owns the class (teacher) or is an ACTIVE member (student). RLS decides; no ids are trusted. */
export async function loadClass(sb: SupabaseClient, profile: Profile, classId: string): Promise<ClassCtx | null> {
  if (profile.role === 'teacher') {
    const c = one<{ id: string; name: string; subject: string; description: string | null; archived: boolean; class_code: string; teacher_id: string }>(
      await sb.from('my_taught_classes').select('id, name, subject, description, archived, class_code, teacher_id').eq('id', classId).maybeSingle(), 'class');
    return c ? { id: c.id, name: c.name, subject: c.subject, description: c.description, archived: c.archived, teacherId: c.teacher_id, teacherName: profile.full_name, role: 'teacher', code: c.class_code } : null;
  }
  // explicit columns: class_code is not readable by students
  const c = one<{ id: string; name: string; subject: string; description: string | null; archived: boolean; teacher_id: string }>(
    await sb.from('classes').select('id, name, subject, description, archived, teacher_id').eq('id', classId).maybeSingle(), 'class');
  if (!c) return null;
  const t = one<{ full_name: string }>(await sb.from('profiles').select('full_name').eq('id', c.teacher_id).maybeSingle(), 'teacher');
  return { id: c.id, name: c.name, subject: c.subject, description: c.description, archived: c.archived, teacherId: c.teacher_id, teacherName: t?.full_name ?? '—', role: 'student', code: null };
}

export type Member = { id: string; name: string; email: string };
export async function loadMembers(sb: SupabaseClient, classId: string): Promise<Member[]> {
  const m = must<{ student_id: string }>(await sb.from('class_members').select('student_id').eq('class_id', classId).eq('active', true), 'members');
  if (!m.length) return [];
  const p = must<{ id: string; full_name: string; email: string }>(await sb.from('profiles').select('id, full_name, email').in('id', m.map((x) => x.student_id)), 'profiles');
  return p.map((x) => ({ id: x.id, name: x.full_name, email: x.email })).sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export type Status = 'hadir' | 'izin' | 'sakit' | 'alpa';
// ELIGIBLE-SESSION RULE (attendance %): a student counts toward a session only if they were eligible for it —
// i.e. they have a record (check-in, manual status, or the 'alpa' written when the session closed). An OPEN session counts
// every active member (those who have not checked in yet are "belum"). Students who joined after a session closed are not
// in its denominator, and sessions before a student joined are not in that student's denominator.

export type Tally = { total: number; hadir: number; izin: number; sakit: number; alpa: number; belum: number; percent: number | null };
export const tally = (members: number, statuses: (string | undefined)[]): Tally => {
  const n = (s: string) => statuses.filter((x) => x === s).length;
  const rec = statuses.filter(Boolean).length;
  return { total: members, hadir: n('hadir'), izin: n('izin'), sakit: n('sakit'), alpa: n('alpa'), belum: Math.max(0, members - rec), percent: pct(n('hadir'), members) };
};

export type Session = { id: string; title: string; date: string; isOpen: boolean; openedAt: string | null; closedAt: string | null };
type SessionRow = { id: string; title: string; session_date: string; is_open: boolean; opened_at: string | null; closed_at: string | null };
const toSession = (s: SessionRow): Session => ({ id: s.id, title: s.title, date: s.session_date, isOpen: s.is_open, openedAt: s.opened_at, closedAt: s.closed_at });
const SESSION_COLS = 'id, title, session_date, is_open, opened_at, closed_at';
const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export type TeacherAttendance = {
  members: Member[]; sessions: (Session & Tally)[]; latest: (Session & Tally) | null;
  perStudent: { member: Member; hadir: number; sessions: number; percent: number | null }[];
  filter: { from?: string; to?: string };
};
export async function loadTeacherAttendance(sb: SupabaseClient, classId: string, filter: { from?: string; to?: string }): Promise<TeacherAttendance> {
  const members = await loadMembers(sb, classId); const ids = new Set(members.map((m) => m.id));
  let q = sb.from('attendance_sessions').select(SESSION_COLS).eq('class_id', classId).order('session_date', { ascending: false }).order('created_at', { ascending: false });
  const from = isDate(filter.from) ? filter.from : undefined, to = isDate(filter.to) ? filter.to : undefined;
  if (from) q = q.gte('session_date', from); if (to) q = q.lte('session_date', to);
  const sess = must<SessionRow>(await q, 'sessions');
  const recs = sess.length ? must<{ session_id: string; student_id: string; status: Status }>(
    await sb.from('attendance_records').select('session_id, student_id, status').in('session_id', sess.map((s) => s.id)), 'records') : [];
  const bySession = group(recs.filter((r) => ids.has(r.student_id)), (r) => r.session_id);
  const sessions = sess.map((s) => { const rs = bySession[s.id] ?? []; return { ...toSession(s), ...tally(s.is_open ? members.length : rs.length, rs.map((r) => r.status)) }; });
  const perStudent = members.map((m) => {
    const mine = recs.filter((r) => r.student_id === m.id);              // eligible sessions = sessions with a record for this student
    const hadir = mine.filter((r) => r.status === 'hadir').length;
    return { member: m, hadir, sessions: mine.length, percent: pct(hadir, mine.length) };
  });
  return { members, sessions, latest: sessions[0] ?? null, perStudent, filter: { from, to } };
}

export type SessionDetail = { session: Session; rows: { member: Member; status: Status | 'belum'; checkedIn: string | null }[]; tally: Tally };
export async function loadSessionDetail(sb: SupabaseClient, classId: string, sessionId: string): Promise<SessionDetail | null> {
  const s = one<SessionRow>(await sb.from('attendance_sessions').select(SESSION_COLS).eq('id', sessionId).eq('class_id', classId).maybeSingle(), 'session');
  if (!s) return null;
  const members = await loadMembers(sb, classId);
  const recs = must<{ student_id: string; status: Status; checked_in_at: string | null }>(
    await sb.from('attendance_records').select('student_id, status, checked_in_at').eq('session_id', sessionId), 'records');
  const rows = members.map((m) => { const r = recs.find((x) => x.student_id === m.id); return { member: m, status: (r?.status ?? 'belum') as Status | 'belum', checkedIn: r?.checked_in_at ?? null }; });
  const recorded = rows.filter((r) => r.status !== 'belum').length;
  return { session: toSession(s), rows, tally: tally(s.is_open ? members.length : recorded, rows.map((r) => (r.status === 'belum' ? undefined : r.status))) };
}

export type StudentAttendance = {
  open: Session[]; history: (Session & { status: Status; checkedIn: string | null })[];
  tally: { hadir: number; izin: number; sakit: number; alpa: number; total: number; percent: number | null };
};
export async function loadStudentAttendance(sb: SupabaseClient, classId: string, uid: string): Promise<StudentAttendance> {
  const sess = must<SessionRow>(await sb.from('attendance_sessions').select(SESSION_COLS).eq('class_id', classId).order('session_date', { ascending: false }).order('created_at', { ascending: false }), 'sessions');
  const recs = sess.length ? must<{ session_id: string; status: Status; checked_in_at: string | null }>(
    await sb.from('attendance_records').select('session_id, status, checked_in_at').eq('student_id', uid).in('session_id', sess.map((s) => s.id)), 'records') : [];
  const rec = new Map(recs.map((r) => [r.session_id, r]));
  // an open session where the student has no record, or only the placeholder 'alpa' (no check-in time), can be checked in to
  const open = sess.filter((s) => s.is_open && (!rec.get(s.id) || (rec.get(s.id)!.status === 'alpa' && !rec.get(s.id)!.checked_in_at))).map(toSession);
  const history = sess.filter((s) => rec.has(s.id)).map((s) => ({ ...toSession(s), status: rec.get(s.id)!.status, checkedIn: rec.get(s.id)!.checked_in_at }));
  const n = (st: string) => history.filter((h) => h.status === st).length;
  return { open, history, tally: { hadir: n('hadir'), izin: n('izin'), sakit: n('sakit'), alpa: n('alpa'), total: history.length, percent: pct(n('hadir'), history.length) } };
}
