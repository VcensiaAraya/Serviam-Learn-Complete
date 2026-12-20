import type { SupabaseClient } from '@supabase/supabase-js';
import { SECTIONS } from '@/content/reflection';
import { avg, group, must, one, pct } from './util';

export type TeacherDashboard = {
  summary: { classes: number; activeClasses: number; students: number; avgAttendance: number | null; avgQuiz: number | null;
    assignments: number; gradedSubmissions: number; pendingGrading: number };
  classes: { id: string; name: string; subject: string; archived: boolean; code: string; studentCount: number; sessions: number }[];
  rows: { studentId: string; name: string; email: string; classId: string; className: string;
    attendance: number | null; progress: number; quiz: number | null; quizFinished: boolean;
    submitted: number; assignmentsTotal: number; pending: number }[];
};

// Runs with the teacher's session: RLS limits every table to classes this teacher owns.
export async function loadTeacherDashboard(sb: SupabaseClient): Promise<TeacherDashboard> {
  const [cls, mem, sess, recs, prog, attempts, asg, sub, qres] = await Promise.all([
    sb.from('my_taught_classes').select('id, name, subject, archived, class_code').order('created_at'),
    sb.from('class_members').select('class_id, student_id').eq('active', true),
    sb.from('attendance_sessions').select('id, class_id'),
    sb.from('attendance_records').select('session_id, student_id, status'),
    sb.from('learning_progress').select('student_id, section_key'),
    sb.from('karya_quiz_attempts').select('student_id, finished, score'),
    sb.from('assignments').select('id, class_id, max_points'),
    sb.from('submissions').select('assignment_id, student_id, score, graded_at'),
    sb.from('quiz_results').select('student_id, score'),
  ]);
  const classes = must<{ id: string; name: string; subject: string; archived: boolean; class_code: string }>(cls, 'classes');
  const members = must<{ class_id: string; student_id: string }>(mem, 'members');
  const sessions = must<{ id: string; class_id: string }>(sess, 'sessions');
  const records = must<{ session_id: string; student_id: string; status: string }>(recs, 'attendance');
  const progress = must<{ student_id: string; section_key: string }>(prog, 'progress');
  const karya = must<{ student_id: string; finished: boolean; score: number | null }>(attempts, 'quiz attempts');
  const assignments = must<{ id: string; class_id: string; max_points: number }>(asg, 'assignments');
  const submissions = must<{ assignment_id: string; student_id: string; score: number | null; graded_at: string | null }>(sub, 'submissions');
  const results = must<{ student_id: string; score: number }>(qres, 'quiz results');

  const ids = [...new Set(members.map((m) => m.student_id))];
  const profiles = ids.length ? must<{ id: string; full_name: string; email: string }>(
    await sb.from('profiles').select('id, full_name, email').in('id', ids), 'students') : [];
  const prof = new Map(profiles.map((p) => [p.id, p]));
  const cname = new Map(classes.map((c) => [c.id, c.name]));
  const sessionClass = new Map(sessions.map((s) => [s.id, s.class_id]));

  const rows = members.filter((m) => prof.has(m.student_id)).map((m) => {
    const myRecs = records.filter((r) => r.student_id === m.student_id && sessionClass.get(r.session_id) === m.class_id);
    const classAsg = assignments.filter((a) => a.class_id === m.class_id);
    const mySubs = submissions.filter((s) => s.student_id === m.student_id && classAsg.some((a) => a.id === s.assignment_id));
    const k = karya.find((x) => x.student_id === m.student_id);
    return {
      studentId: m.student_id, name: prof.get(m.student_id)!.full_name, email: prof.get(m.student_id)!.email,
      classId: m.class_id, className: cname.get(m.class_id) ?? '',
      attendance: pct(myRecs.filter((r) => r.status === 'hadir').length, myRecs.length),
      progress: pct(progress.filter((p) => p.student_id === m.student_id).length, SECTIONS.length) ?? 0,
      quiz: k?.finished && k.score !== null ? Number(k.score) : null, quizFinished: !!k?.finished,
      submitted: mySubs.length, assignmentsTotal: classAsg.length, pending: mySubs.filter((s) => !s.graded_at).length,
    };
  }).sort((a, b) => a.className.localeCompare(b.className) || a.name.localeCompare(b.name));

  const scoreList = [...results.map((r) => Number(r.score)), ...karya.filter((k) => k.finished && k.score !== null).map((k) => Number(k.score))];
  const countsByClass = group(members, (m) => m.class_id);
  return {
    summary: {
      classes: classes.length, activeClasses: classes.filter((c) => !c.archived).length, students: ids.length,
      avgAttendance: pct(records.filter((r) => r.status === 'hadir').length, records.length),
      avgQuiz: avg(scoreList), assignments: assignments.length,
      gradedSubmissions: submissions.filter((s) => s.graded_at).length,
      pendingGrading: submissions.filter((s) => !s.graded_at).length,
    },
    classes: classes.map((c) => ({ id: c.id, name: c.name, subject: c.subject, archived: c.archived, code: c.class_code,
      studentCount: countsByClass[c.id]?.length ?? 0, sessions: sessions.filter((s) => s.class_id === c.id).length })),
    rows,
  };
}

export type StudentDetail = {
  profile: { id: string; full_name: string; email: string };
  classes: { id: string; name: string }[];
  progressDone: string[];
  karya: { finished: boolean; score: number | null } | null;
  karyaReview: { questionNo: number; correctOption: number; chosen: number | null; explanation: string }[];
  reflection: { mood: number | null; checks: boolean[]; answers: string[]; saved_at: string | null } | null;
  attendance: { title: string; date: string; className: string; status: string; checkedIn: string | null }[];
  assignments: { id: string; classId: string; title: string; className: string; deadline: string; max: number; submittedAt: string | null; late: boolean; score: number | null; comment: string | null }[];
  quizzes: { id: string; classId: string; title: string; className: string; score: number; at: string }[];
};

/** Returns null when the student is not an active member of one of THIS teacher's classes (RLS also enforces it). */
export async function loadStudentDetail(sb: SupabaseClient, studentId: string): Promise<StudentDetail | null> {
  const mem = must<{ class_id: string; active: boolean }>(await sb.from('class_members').select('class_id, active').eq('student_id', studentId), 'membership');
  const active = mem.filter((m) => m.active);
  if (!active.length) return null;
  const [pr, cls, prog, attempt, refl, sess, recs, asg, sub, qzList, qres] = await Promise.all([
    sb.from('profiles').select('id, full_name, email').eq('id', studentId).maybeSingle(),
    sb.from('my_taught_classes').select('id, name').in('id', active.map((m) => m.class_id)),
    sb.from('learning_progress').select('section_key').eq('student_id', studentId),
    sb.from('karya_quiz_attempts').select('finished, score').eq('student_id', studentId).maybeSingle(),
    sb.from('reflections').select('mood, checks, answers, saved_at').eq('student_id', studentId).maybeSingle(), // read-only for teachers (RLS)
    sb.from('attendance_sessions').select('id, class_id, title, session_date').order('session_date', { ascending: false }),
    sb.from('attendance_records').select('session_id, status, checked_in_at').eq('student_id', studentId),
    sb.from('assignments').select('id, class_id, title, deadline, max_points').order('deadline', { ascending: false }),
    sb.from('submissions').select('assignment_id, submitted_at, is_late, score, teacher_comment').eq('student_id', studentId),
    sb.from('quizzes').select('id, class_id, title'),
    sb.from('quiz_results').select('quiz_id, score, submitted_at').eq('student_id', studentId),
  ]);
  const profile = one<{ id: string; full_name: string; email: string }>(pr, 'profile');
  if (!profile) return null;
  const classes = must<{ id: string; name: string }>(cls, 'classes');
  const cname = new Map(classes.map((c) => [c.id, c.name]));
  const sessions = must<{ id: string; class_id: string; title: string; session_date: string }>(sess, 'sessions').filter((s) => cname.has(s.class_id));
  const records = must<{ session_id: string; status: string; checked_in_at: string | null }>(recs, 'records');
  const assignments = must<{ id: string; class_id: string; title: string; deadline: string; max_points: number }>(asg, 'assignments').filter((a) => cname.has(a.class_id));
  const subs = must<{ assignment_id: string; submitted_at: string; is_late: boolean; score: number | null; teacher_comment: string | null }>(sub, 'submissions');
  const quizzesAll = must<{ id: string; class_id: string; title: string }>(qzList, 'quizzes');
  const qMap = new Map(quizzesAll.map((q) => [q.id, q]));
  const r = one<{ mood: number | null; checks: boolean[]; answers: string[]; saved_at: string | null }>(refl, 'reflection');
  const k = one<{ finished: boolean; score: number | null }>(attempt, 'attempt');

  let karyaReview: StudentDetail['karyaReview'] = [];
  if (k?.finished) {
    const rev = await sb.rpc('get_student_karya_quiz_review', { p_student_id: studentId });
    if (!rev.error && Array.isArray(rev.data)) {
      karyaReview = (rev.data as { question_no: number; correct_option: number; chosen: number | null; explanation: string }[]).map((x) => ({
        questionNo: x.question_no,
        correctOption: x.correct_option,
        chosen: x.chosen,
        explanation: x.explanation,
      }));
    }
  }

  return {
    profile, classes,
    progressDone: must<{ section_key: string }>(prog, 'progress').map((p) => p.section_key),
    karya: k ? { finished: k.finished, score: k.score === null ? null : Number(k.score) } : null,
    karyaReview,
    reflection: r,
    attendance: sessions.map((s) => { const rec = records.find((x) => x.session_id === s.id);
      return { title: s.title, date: s.session_date, className: cname.get(s.class_id) ?? '', status: rec?.status ?? 'belum', checkedIn: rec?.checked_in_at ?? null }; }),
    assignments: assignments.map((a) => { const s = subs.find((x) => x.assignment_id === a.id);
      return { id: a.id, classId: a.class_id, title: a.title, className: cname.get(a.class_id) ?? '', deadline: a.deadline, max: Number(a.max_points),
        submittedAt: s?.submitted_at ?? null, late: s?.is_late ?? false, score: s?.score == null ? null : Number(s.score), comment: s?.teacher_comment ?? null }; }),
    quizzes: must<{ quiz_id: string; score: number; submitted_at: string }>(qres, 'quiz results')
      .filter((q) => qMap.has(q.quiz_id) && cname.has(qMap.get(q.quiz_id)!.class_id))
      .map((q) => {
        const meta = qMap.get(q.quiz_id)!;
        return { id: meta.id, classId: meta.class_id, title: meta.title, className: cname.get(meta.class_id) ?? '', score: Number(q.score), at: q.submitted_at };
      }),
  };
}
