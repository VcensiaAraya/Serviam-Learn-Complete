import type { SupabaseClient } from '@supabase/supabase-js';
import { SECTIONS } from '@/content/reflection';
import { avg, must, one, pct } from './util';

export type StudentDashboard = {
  classes: { id: string; name: string; subject: string; archived: boolean; teacherName: string; studentCount: number }[];
  progress: { done: string[]; total: number; percent: number };
  karyaQuiz: { finished: boolean; score: number | null } | null;
  reflectionSaved: boolean;
  assignments: { total: number; submitted: number; graded: number; late: number;
    pending: { id: string; classId: string; title: string; deadline: string; className: string; overdue: boolean }[] };
  quizzes: { available: number; completed: number; average: number | null };
  attendance: { total: number; hadir: number; izin: number; sakit: number; alpa: number; percent: number | null };
  grades: { average: number | null; items: number };
};

// All queries run with the student's own session, so RLS decides what comes back.
// NOTE: classes are always selected with explicit columns (class_code is not readable by students).
export async function loadStudentDashboard(sb: SupabaseClient, uid: string): Promise<StudentDashboard> {
  const [cls, mem, prog, attempt, refl, asg, sub, quizzes, qres, att] = await Promise.all([
    sb.from('classes').select('id, name, subject, archived, teacher_id').order('created_at'),
    sb.from('class_members').select('class_id').eq('active', true),
    sb.from('learning_progress').select('section_key').eq('student_id', uid),
    sb.from('karya_quiz_attempts').select('finished, score').eq('student_id', uid).maybeSingle(),
    sb.from('reflections').select('saved_at').eq('student_id', uid).maybeSingle(),
    sb.from('assignments').select('id, class_id, title, deadline, max_points'),
    sb.from('submissions').select('assignment_id, score, is_late, graded_at').eq('student_id', uid),
    sb.from('quizzes').select('id'),
    sb.from('quiz_results').select('quiz_id, score').eq('student_id', uid),
    sb.from('attendance_records').select('status').eq('student_id', uid),
  ]);

  const classes = must<{ id: string; name: string; subject: string; archived: boolean; teacher_id: string }>(cls, 'classes');
  const members = must<{ class_id: string }>(mem, 'members');
  const teacherIds = [...new Set(classes.map((c) => c.teacher_id))];
  const teachers = teacherIds.length
    ? must<{ id: string; full_name: string }>(await sb.from('profiles').select('id, full_name').in('id', teacherIds), 'teachers') : [];
  const teacherName = new Map(teachers.map((t) => [t.id, t.full_name]));
  const counts = new Map<string, number>();
  members.forEach((m) => counts.set(m.class_id, (counts.get(m.class_id) ?? 0) + 1));

  const done = must<{ section_key: string }>(prog, 'progress').map((p) => p.section_key);
  const className = new Map(classes.map((c) => [c.id, c.name]));

  const assignments = must<{ id: string; class_id: string; title: string; deadline: string; max_points: number }>(asg, 'assignments');
  const submissions = must<{ assignment_id: string; score: number | null; is_late: boolean; graded_at: string | null }>(sub, 'submissions');
  const subById = new Map(submissions.map((s) => [s.assignment_id, s]));
  const now = Date.now();
  const pending = assignments.filter((a) => !subById.has(a.id))
    .sort((a, b) => +new Date(a.deadline) - +new Date(b.deadline))
    .map((a) => ({ id: a.id, classId: a.class_id, title: a.title, deadline: a.deadline, className: className.get(a.class_id) ?? '', overdue: +new Date(a.deadline) < now }));

  const results = must<{ quiz_id: string; score: number }>(qres, 'quiz results');
  const available = must<{ id: string }>(quizzes, 'quizzes');
  const done_ids = new Set(results.map((r) => r.quiz_id));

  const records = must<{ status: 'hadir' | 'izin' | 'sakit' | 'alpa' }>(att, 'attendance');
  const n = (s: string) => records.filter((r) => r.status === s).length;

  const gradeItems: number[] = [];
  submissions.forEach((s) => {
    const a = assignments.find((x) => x.id === s.assignment_id);
    if (a && s.score !== null && s.graded_at) gradeItems.push((Number(s.score) / Number(a.max_points)) * 100);
  });
  results.forEach((r) => gradeItems.push(Number(r.score)));
  const attemptRow = one<{ finished: boolean; score: number | null }>(attempt, 'quiz attempt');

  return {
    classes: classes.map((c) => ({ id: c.id, name: c.name, subject: c.subject, archived: c.archived,
      teacherName: teacherName.get(c.teacher_id) ?? '—', studentCount: counts.get(c.id) ?? 0 })),
    progress: { done, total: SECTIONS.length, percent: pct(done.length, SECTIONS.length) ?? 0 },
    karyaQuiz: attemptRow ? { finished: attemptRow.finished, score: attemptRow.score === null ? null : Number(attemptRow.score) } : null,
    reflectionSaved: !!one<{ saved_at: string | null }>(refl, 'reflection')?.saved_at,
    assignments: { total: assignments.length, submitted: submissions.length, graded: submissions.filter((s) => s.graded_at).length,
      late: submissions.filter((s) => s.is_late).length, pending },
    quizzes: { available: available.filter((q) => !done_ids.has(q.id)).length, completed: results.length,
      average: avg(results.map((r) => Number(r.score))) },
    attendance: { total: records.length, hadir: n('hadir'), izin: n('izin'), sakit: n('sakit'), alpa: n('alpa'), percent: pct(n('hadir'), records.length) },
    grades: { average: avg(gradeItems), items: gradeItems.length },
  };
}
