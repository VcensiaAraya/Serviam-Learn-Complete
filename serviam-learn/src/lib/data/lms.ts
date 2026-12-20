import type { SupabaseClient } from '@supabase/supabase-js';
import { SECTIONS } from '@/content/reflection';
import { extractYouTubeId } from '@/lib/storage';
import { loadMembers, type Member } from './classroom';
import { avg, group, must, one, pct } from './util';

// ==================== FORUM ====================
export type ForumComment = {
  id: string;
  announcementId: string;
  authorId: string;
  authorName: string;
  authorRole: 'teacher' | 'student';
  body: string;
  createdAt: string;
};

export type ForumPost = {
  id: string;
  classId: string;
  authorId: string;
  authorName: string;
  authorRole: 'teacher' | 'student';
  postType: 'announcement' | 'discussion';
  body: string;
  attachmentKind: 'file' | 'link' | null;
  attachmentRef: string | null;
  attachmentName: string | null;
  youtubeId: string | null;
  createdAt: string;
  comments: ForumComment[];
};

export async function loadForum(sb: SupabaseClient, classId: string): Promise<ForumPost[]> {
  const posts = must<{
    id: string; class_id: string; author_id: string; post_type: 'announcement' | 'discussion';
    body: string; attachment_kind: 'file' | 'link' | null; attachment_ref: string | null; attachment_name: string | null; created_at: string;
  }>(
    await sb.from('announcements')
      .select('id, class_id, author_id, post_type, body, attachment_kind, attachment_ref, attachment_name, created_at')
      .eq('class_id', classId)
      .order('created_at', { ascending: false }),
    'announcements',
  );
  if (!posts.length) return [];

  const comments = must<{
    id: string; announcement_id: string; author_id: string; body: string; created_at: string;
  }>(
    await sb.from('comments')
      .select('id, announcement_id, author_id, body, created_at')
      .in('announcement_id', posts.map((p) => p.id))
      .order('created_at', { ascending: true }),
    'comments',
  );

  const authorIds = [...new Set([...posts.map((p) => p.author_id), ...comments.map((c) => c.author_id)])];
  const profs = authorIds.length
    ? must<{ id: string; full_name: string; role: 'teacher' | 'student' }>(
        await sb.from('profiles').select('id, full_name, role').in('id', authorIds),
        'profiles',
      )
    : [];
  const pMap = new Map(profs.map((p) => [p.id, p]));
  const cByPost = group(comments, (c) => c.announcement_id);

  return posts.map((p) => {
    const au = pMap.get(p.author_id);
    return {
      id: p.id,
      classId: p.class_id,
      authorId: p.author_id,
      authorName: au?.full_name ?? 'Pengguna',
      authorRole: au?.role ?? (p.post_type === 'announcement' ? 'teacher' : 'student'),
      postType: p.post_type,
      body: p.body,
      attachmentKind: p.attachment_kind,
      attachmentRef: p.attachment_ref,
      attachmentName: p.attachment_name,
      youtubeId: p.attachment_kind === 'link' && p.attachment_ref ? extractYouTubeId(p.attachment_ref) : null,
      createdAt: p.created_at,
      comments: (cByPost[p.id] ?? []).map((c) => {
        const cau = pMap.get(c.author_id);
        return {
          id: c.id,
          announcementId: c.announcement_id,
          authorId: c.author_id,
          authorName: cau?.full_name ?? 'Pengguna',
          authorRole: cau?.role ?? 'student',
          body: c.body,
          createdAt: c.created_at,
        };
      }),
    };
  });
}

// ==================== MATERIALS ====================
export type MaterialItem = {
  id: string;
  topicId: string;
  title: string;
  description: string | null;
  kind: 'file' | 'link';
  content: string;
  fileName: string | null;
  fileSizeBytes: number | null;
  youtubeId: string | null;
  createdAt: string;
};

export type TopicWithMaterials = {
  id: string;
  classId: string;
  name: string;
  position: number;
  materials: MaterialItem[];
};

export async function loadMaterials(sb: SupabaseClient, classId: string): Promise<TopicWithMaterials[]> {
  const topics = must<{ id: string; class_id: string; name: string; position: number }>(
    await sb.from('topics').select('id, class_id, name, position').eq('class_id', classId).order('position').order('name'),
    'topics',
  );
  if (!topics.length) return [];
  const mats = must<{
    id: string; topic_id: string; title: string; description: string | null; kind: 'file' | 'link';
    content: string; file_name: string | null; file_size_bytes: number | null; created_at: string;
  }>(
    await sb.from('materials')
      .select('id, topic_id, title, description, kind, content, file_name, file_size_bytes, created_at')
      .in('topic_id', topics.map((t) => t.id))
      .order('created_at', { ascending: false }),
    'materials',
  );
  const byTopic = group(mats, (m) => m.topic_id);
  return topics.map((t) => ({
    id: t.id,
    classId: t.class_id,
    name: t.name,
    position: t.position,
    materials: (byTopic[t.id] ?? []).map((m) => ({
      id: m.id,
      topicId: m.topic_id,
      title: m.title,
      description: m.description,
      kind: m.kind,
      content: m.content,
      fileName: m.file_name,
      fileSizeBytes: m.file_size_bytes,
      youtubeId: m.kind === 'link' ? extractYouTubeId(m.content) : null,
      createdAt: m.created_at,
    })),
  }));
}

// ==================== ASSIGNMENTS ====================
export type AssignmentSummary = {
  id: string;
  classId: string;
  topicId: string | null;
  topicName: string | null;
  title: string;
  instructions: string;
  deadline: string;
  maxPoints: number;
  status: 'open' | 'closed';
  attachmentKind: 'file' | 'link' | null;
  attachmentRef: string | null;
  attachmentName: string | null;
  createdAt: string;
  // Teacher summary
  totalStudents: number;
  submittedCount: number;
  gradedCount: number;
  lateCount: number;
  // Student summary
  mySubmission: {
    id: string;
    submittedAt: string;
    isLate: boolean;
    score: number | null;
    gradedAt: string | null;
    teacherComment: string | null;
  } | null;
};

export async function loadAssignments(
  sb: SupabaseClient,
  classId: string,
  role: 'teacher' | 'student',
  uid: string,
): Promise<{ topics: { id: string; name: string }[]; assignments: AssignmentSummary[] }> {
  const [topicsRes, asgRes, members] = await Promise.all([
    sb.from('topics').select('id, name').eq('class_id', classId).order('position').order('name'),
    sb.from('assignments')
      .select('id, class_id, topic_id, title, instructions, deadline, max_points, status, attachment_kind, attachment_ref, attachment_name, created_at')
      .eq('class_id', classId)
      .order('deadline', { ascending: true })
      .order('created_at', { ascending: false }),
    role === 'teacher' ? loadMembers(sb, classId) : Promise.resolve([] as Member[]),
  ]);
  const topics = must<{ id: string; name: string }>(topicsRes, 'topics');
  const topicName = new Map(topics.map((t) => [t.id, t.name]));
  const asgs = must<{
    id: string; class_id: string; topic_id: string | null; title: string; instructions: string;
    deadline: string; max_points: number; status: 'open' | 'closed';
    attachment_kind: 'file' | 'link' | null; attachment_ref: string | null; attachment_name: string | null; created_at: string;
  }>(asgRes, 'assignments');

  const subs = asgs.length
    ? must<{
        id: string; assignment_id: string; student_id: string; submitted_at: string;
        is_late: boolean; score: number | null; graded_at: string | null; teacher_comment: string | null;
      }>(
        await (role === 'student'
          ? sb.from('submissions').select('id, assignment_id, student_id, submitted_at, is_late, score, graded_at, teacher_comment').eq('student_id', uid).in('assignment_id', asgs.map((a) => a.id))
          : sb.from('submissions').select('id, assignment_id, student_id, submitted_at, is_late, score, graded_at, teacher_comment').in('assignment_id', asgs.map((a) => a.id))),
        'submissions',
      )
    : [];

  const activeIds = new Set(members.map((m) => m.id));
  const subByAsg = group(subs, (s) => s.assignment_id);

  return {
    topics,
    assignments: asgs.map((a) => {
      const list = (subByAsg[a.id] ?? []).filter((s) => role === 'student' || activeIds.has(s.student_id));
      const mine = role === 'student' ? list.find((s) => s.student_id === uid) ?? null : null;
      return {
        id: a.id,
        classId: a.class_id,
        topicId: a.topic_id,
        topicName: a.topic_id ? topicName.get(a.topic_id) ?? null : null,
        title: a.title,
        instructions: a.instructions,
        deadline: a.deadline,
        maxPoints: Number(a.max_points),
        status: a.status,
        attachmentKind: a.attachment_kind,
        attachmentRef: a.attachment_ref,
        attachmentName: a.attachment_name,
        createdAt: a.created_at,
        totalStudents: members.length,
        submittedCount: list.length,
        gradedCount: list.filter((s) => s.graded_at !== null).length,
        lateCount: list.filter((s) => s.is_late).length,
        mySubmission: mine
          ? {
              id: mine.id,
              submittedAt: mine.submitted_at,
              isLate: mine.is_late,
              score: mine.score === null ? null : Number(mine.score),
              gradedAt: mine.graded_at,
              teacherComment: mine.teacher_comment,
            }
          : null,
      };
    }),
  };
}

export type SubmissionRow = {
  id: string;
  studentId: string;
  contentKind: 'file' | 'link';
  content: string;
  fileName: string | null;
  fileSizeBytes: number | null;
  submittedAt: string;
  isLate: boolean;
  score: number | null;
  teacherComment: string | null;
  gradedAt: string | null;
};

export type AssignmentDetail = {
  assignment: {
    id: string;
    classId: string;
    topicId: string | null;
    topicName: string | null;
    title: string;
    instructions: string;
    deadline: string;
    maxPoints: number;
    status: 'open' | 'closed';
    attachmentKind: 'file' | 'link' | null;
    attachmentRef: string | null;
    attachmentName: string | null;
    createdAt: string;
  };
  topics: { id: string; name: string }[];
  mySubmission: SubmissionRow | null;
  studentRows: { member: Member; submission: SubmissionRow | null }[];
};

export async function loadAssignmentDetail(
  sb: SupabaseClient,
  classId: string,
  assignmentId: string,
  role: 'teacher' | 'student',
  uid: string,
): Promise<AssignmentDetail | null> {
  const a = one<{
    id: string; class_id: string; topic_id: string | null; title: string; instructions: string;
    deadline: string; max_points: number; status: 'open' | 'closed';
    attachment_kind: 'file' | 'link' | null; attachment_ref: string | null; attachment_name: string | null; created_at: string;
  }>(
    await sb.from('assignments')
      .select('id, class_id, topic_id, title, instructions, deadline, max_points, status, attachment_kind, attachment_ref, attachment_name, created_at')
      .eq('id', assignmentId)
      .eq('class_id', classId)
      .maybeSingle(),
    'assignment',
  );
  if (!a) return null;

  const topics = must<{ id: string; name: string }>(
    await sb.from('topics').select('id, name').eq('class_id', classId).order('position').order('name'),
    'topics',
  );
  const topicName = a.topic_id ? topics.find((t) => t.id === a.topic_id)?.name ?? null : null;

  const toSub = (s: {
    id: string; student_id: string; content_kind: 'file' | 'link'; content: string;
    file_name: string | null; file_size_bytes: number | null; submitted_at: string;
    is_late: boolean; score: number | null; teacher_comment: string | null; graded_at: string | null;
  }): SubmissionRow => ({
    id: s.id,
    studentId: s.student_id,
    contentKind: s.content_kind,
    content: s.content,
    fileName: s.file_name,
    fileSizeBytes: s.file_size_bytes,
    submittedAt: s.submitted_at,
    isLate: s.is_late,
    score: s.score === null ? null : Number(s.score),
    teacherComment: s.teacher_comment,
    gradedAt: s.graded_at,
  });

  if (role === 'student') {
    const s = one<{
      id: string; student_id: string; content_kind: 'file' | 'link'; content: string;
      file_name: string | null; file_size_bytes: number | null; submitted_at: string;
      is_late: boolean; score: number | null; teacher_comment: string | null; graded_at: string | null;
    }>(
      await sb.from('submissions')
        .select('id, student_id, content_kind, content, file_name, file_size_bytes, submitted_at, is_late, score, teacher_comment, graded_at')
        .eq('assignment_id', assignmentId)
        .eq('student_id', uid)
        .maybeSingle(),
      'submission',
    );
    return {
      assignment: {
        id: a.id, classId: a.class_id, topicId: a.topic_id, topicName, title: a.title, instructions: a.instructions,
        deadline: a.deadline, maxPoints: Number(a.max_points), status: a.status,
        attachmentKind: a.attachment_kind, attachmentRef: a.attachment_ref, attachmentName: a.attachment_name, createdAt: a.created_at,
      },
      topics,
      mySubmission: s ? toSub(s) : null,
      studentRows: [],
    };
  }

  const [members, subs] = await Promise.all([
    loadMembers(sb, classId),
    sb.from('submissions')
      .select('id, student_id, content_kind, content, file_name, file_size_bytes, submitted_at, is_late, score, teacher_comment, graded_at')
      .eq('assignment_id', assignmentId),
  ]);
  const subRows = must<{
    id: string; student_id: string; content_kind: 'file' | 'link'; content: string;
    file_name: string | null; file_size_bytes: number | null; submitted_at: string;
    is_late: boolean; score: number | null; teacher_comment: string | null; graded_at: string | null;
  }>(subs, 'submissions');
  const byStudent = new Map(subRows.map((s) => [s.student_id, toSub(s)]));

  return {
    assignment: {
      id: a.id, classId: a.class_id, topicId: a.topic_id, topicName, title: a.title, instructions: a.instructions,
      deadline: a.deadline, maxPoints: Number(a.max_points), status: a.status,
      attachmentKind: a.attachment_kind, attachmentRef: a.attachment_ref, attachmentName: a.attachment_name, createdAt: a.created_at,
    },
    topics,
    mySubmission: null,
    studentRows: members.map((m) => ({ member: m, submission: byStudent.get(m.id) ?? null })),
  };
}

// ==================== TEACHER QUIZZES ====================
export type QuizListItem = {
  id: string;
  classId: string;
  title: string;
  description: string | null;
  visibleFrom: string | null;
  hidden: boolean;
  deadline: string | null;
  createdAt: string;
  questionCount: number;
  // Teacher stats
  resultCount: number;
  totalStudents: number;
  averageScore: number | null;
  // Student status
  myResult: { id: string; score: number; submittedAt: string } | null;
};

export async function loadQuizzes(
  sb: SupabaseClient,
  classId: string,
  role: 'teacher' | 'student',
  uid: string,
): Promise<QuizListItem[]> {
  const quizzes = must<{
    id: string; class_id: string; title: string; description: string | null;
    visible_from: string | null; hidden: boolean; deadline: string | null; created_at: string;
  }>(
    await sb.from('quizzes')
      .select('id, class_id, title, description, visible_from, hidden, deadline, created_at')
      .eq('class_id', classId)
      .order('created_at', { ascending: false }),
    'quizzes',
  );
  if (!quizzes.length) return [];

  const qids = quizzes.map((q) => q.id);
  if (role === 'student') {
    const res = must<{ id: string; quiz_id: string; score: number; submitted_at: string }>(
      await sb.from('quiz_results').select('id, quiz_id, score, submitted_at').eq('student_id', uid).in('quiz_id', qids),
      'quiz results',
    );
    const rMap = new Map(res.map((r) => [r.quiz_id, r]));
    return quizzes.map((q) => {
      const r = rMap.get(q.id);
      return {
        id: q.id, classId: q.class_id, title: q.title, description: q.description,
        visibleFrom: q.visible_from, hidden: q.hidden, deadline: q.deadline, createdAt: q.created_at,
        questionCount: 0, resultCount: 0, totalStudents: 0, averageScore: null,
        myResult: r ? { id: r.id, score: Number(r.score), submittedAt: r.submitted_at } : null,
      };
    });
  }

  const [members, questionsRes, resultsRes] = await Promise.all([
    loadMembers(sb, classId),
    sb.from('questions').select('id, quiz_id').in('quiz_id', qids),
    sb.from('quiz_results').select('id, quiz_id, student_id, score').in('quiz_id', qids),
  ]);
  const questions = must<{ id: string; quiz_id: string }>(questionsRes, 'questions');
  const results = must<{ id: string; quiz_id: string; student_id: string; score: number }>(resultsRes, 'quiz results');
  const activeIds = new Set(members.map((m) => m.id));
  const qByQuiz = group(questions, (x) => x.quiz_id);
  const rByQuiz = group(results.filter((r) => activeIds.has(r.student_id)), (x) => x.quiz_id);

  return quizzes.map((q) => {
    const rs = rByQuiz[q.id] ?? [];
    return {
      id: q.id, classId: q.class_id, title: q.title, description: q.description,
      visibleFrom: q.visible_from, hidden: q.hidden, deadline: q.deadline, createdAt: q.created_at,
      questionCount: (qByQuiz[q.id] ?? []).length,
      resultCount: rs.length,
      totalStudents: members.length,
      averageScore: avg(rs.map((r) => Number(r.score))),
      myResult: null,
    };
  });
}

export type QuizQuestion = {
  id: string;
  position: number;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  weight: number;
  correctOption: 'A' | 'B' | 'C' | 'D' | null; // NULL for student before submission!
};

export type QuizDetail = {
  quiz: {
    id: string;
    classId: string;
    title: string;
    description: string | null;
    visibleFrom: string | null;
    hidden: boolean;
    deadline: string | null;
    createdAt: string;
  };
  questions: QuizQuestion[];
  totalWeight: number;
  locked: boolean; // teacher: true once >= 1 quiz_result exists
  // Student fields
  myResult: { id: string; score: number; submittedAt: string } | null;
  myAnswers: Record<string, 'A' | 'B' | 'C' | 'D' | null>;
  // Teacher fields
  results: {
    resultId: string;
    student: Member;
    score: number;
    submittedAt: string;
    answers: Record<string, 'A' | 'B' | 'C' | 'D' | null>;
  }[];
  unsubmittedMembers: Member[];
  averageScore: number | null;
};

export async function loadQuizDetail(
  sb: SupabaseClient,
  classId: string,
  quizId: string,
  role: 'teacher' | 'student',
  uid: string,
): Promise<QuizDetail | null> {
  const qz = one<{
    id: string; class_id: string; title: string; description: string | null;
    visible_from: string | null; hidden: boolean; deadline: string | null; created_at: string;
  }>(
    await sb.from('quizzes')
      .select('id, class_id, title, description, visible_from, hidden, deadline, created_at')
      .eq('id', quizId)
      .eq('class_id', classId)
      .maybeSingle(),
    'quiz',
  );
  if (!qz) return null;

  // Always read questions via SECURITY DEFINER RPC get_quiz_questions so answer keys never leak to students before submitting.
  const qRpc = await sb.rpc('get_quiz_questions', { p_quiz_id: quizId });
  if (qRpc.error) return null;
  const questions: QuizQuestion[] = ((qRpc.data ?? []) as {
    id: string; q_position: number; question_text: string; option_a: string; option_b: string;
    option_c: string; option_d: string; weight: number; correct_option: 'A' | 'B' | 'C' | 'D' | null;
  }[]).map((x) => ({
    id: x.id,
    position: x.q_position,
    questionText: x.question_text,
    optionA: x.option_a,
    optionB: x.option_b,
    optionC: x.option_c,
    optionD: x.option_d,
    weight: Number(x.weight),
    correctOption: x.correct_option,
  }));
  const totalWeight = questions.reduce((s, x) => s + x.weight, 0);

  if (role === 'student') {
    const res = one<{ id: string; score: number; submitted_at: string }>(
      await sb.from('quiz_results').select('id, score, submitted_at').eq('quiz_id', quizId).eq('student_id', uid).maybeSingle(),
      'quiz result',
    );
    const myAnswers: Record<string, 'A' | 'B' | 'C' | 'D' | null> = {};
    if (res) {
      const ans = must<{ question_id: string; choice: 'A' | 'B' | 'C' | 'D' | null }>(
        await sb.from('quiz_answers').select('question_id, choice').eq('quiz_result_id', res.id),
        'quiz answers',
      );
      ans.forEach((a) => { myAnswers[a.question_id] = a.choice; });
    }
    return {
      quiz: {
        id: qz.id, classId: qz.class_id, title: qz.title, description: qz.description,
        visibleFrom: qz.visible_from, hidden: qz.hidden, deadline: qz.deadline, createdAt: qz.created_at,
      },
      questions,
      totalWeight,
      locked: !!res,
      myResult: res ? { id: res.id, score: Number(res.score), submittedAt: res.submitted_at } : null,
      myAnswers,
      results: [],
      unsubmittedMembers: [],
      averageScore: null,
    };
  }

  const [members, resRes] = await Promise.all([
    loadMembers(sb, classId),
    sb.from('quiz_results').select('id, student_id, score, submitted_at').eq('quiz_id', quizId).order('submitted_at', { ascending: false }),
  ]);
  const allResults = must<{ id: string; student_id: string; score: number; submitted_at: string }>(resRes, 'quiz results');
  const ansRows = allResults.length
    ? must<{ quiz_result_id: string; question_id: string; choice: 'A' | 'B' | 'C' | 'D' | null }>(
        await sb.from('quiz_answers').select('quiz_result_id, question_id, choice').in('quiz_result_id', allResults.map((r) => r.id)),
        'quiz answers',
      )
    : [];
  const ansByRes = group(ansRows, (a) => a.quiz_result_id);
  const memberMap = new Map(members.map((m) => [m.id, m]));

  const results = allResults
    .filter((r) => memberMap.has(r.student_id))
    .map((r) => {
      const answers: Record<string, 'A' | 'B' | 'C' | 'D' | null> = {};
      (ansByRes[r.id] ?? []).forEach((a) => { answers[a.question_id] = a.choice; });
      return {
        resultId: r.id,
        student: memberMap.get(r.student_id)!,
        score: Number(r.score),
        submittedAt: r.submitted_at,
        answers,
      };
    });
  const submittedIds = new Set(results.map((r) => r.student.id));
  const unsubmittedMembers = members.filter((m) => !submittedIds.has(m.id));

  return {
    quiz: {
      id: qz.id, classId: qz.class_id, title: qz.title, description: qz.description,
      visibleFrom: qz.visible_from, hidden: qz.hidden, deadline: qz.deadline, createdAt: qz.created_at,
    },
    questions,
    totalWeight,
    locked: allResults.length > 0, // Any result (even if student later left) locks questions in DB trigger
    myResult: null,
    myAnswers: {},
    results,
    unsubmittedMembers,
    averageScore: avg(results.map((r) => r.score)),
  };
}

// ==================== GRADES ====================
export type GradeColumn = {
  id: string;
  kind: 'assignment' | 'quiz';
  title: string;
  maxPoints: number;
  href: string;
  average: number | null;
};

export type TeacherGradeBook = {
  columns: GradeColumn[];
  rows: {
    member: Member;
    cells: Record<string, {
      display: string;
      normalized: number | null;
      status: 'graded' | 'submitted' | 'late' | 'missing';
      href: string;
    }>;
    average: number | null;
  }[];
  classAverage: number | null;
};

export type StudentGradeList = {
  items: {
    id: string;
    kind: 'assignment' | 'quiz';
    title: string;
    status: 'graded' | 'submitted' | 'late' | 'missing';
    rawScore: number | null;
    maxPoints: number;
    normalized: number | null;
    comment: string | null;
    date: string | null;
    href: string;
  }[];
  average: number | null;
  gradedCount: number;
};

export async function loadTeacherGradeBook(sb: SupabaseClient, classId: string): Promise<TeacherGradeBook> {
  const [members, asgRes, quizRes] = await Promise.all([
    loadMembers(sb, classId),
    sb.from('assignments').select('id, title, max_points, created_at').eq('class_id', classId).order('created_at'),
    sb.from('quizzes').select('id, title, created_at').eq('class_id', classId).order('created_at'),
  ]);
  const asgs = must<{ id: string; title: string; max_points: number; created_at: string }>(asgRes, 'assignments');
  const quizzes = must<{ id: string; title: string; created_at: string }>(quizRes, 'quizzes');

  const [subsRes, qresRes] = await Promise.all([
    asgs.length
      ? sb.from('submissions').select('assignment_id, student_id, score, graded_at, is_late').in('assignment_id', asgs.map((a) => a.id))
      : Promise.resolve({ data: [], error: null }),
    quizzes.length
      ? sb.from('quiz_results').select('quiz_id, student_id, score').in('quiz_id', quizzes.map((q) => q.id))
      : Promise.resolve({ data: [], error: null }),
  ]);
  const subs = must<{ assignment_id: string; student_id: string; score: number | null; graded_at: string | null; is_late: boolean }>(subsRes, 'submissions');
  const qres = must<{ quiz_id: string; student_id: string; score: number }>(qresRes, 'quiz results');

  const subKey = new Map(subs.map((s) => [`${s.assignment_id}:${s.student_id}`, s]));
  const qrKey = new Map(qres.map((r) => [`${r.quiz_id}:${r.student_id}`, r]));

  const rawCols: Omit<GradeColumn, 'average'>[] = [
    ...asgs.map((a) => ({ id: `a:${a.id}`, kind: 'assignment' as const, title: a.title, maxPoints: Number(a.max_points), href: `/kelas/${classId}/tugas/${a.id}` })),
    ...quizzes.map((q) => ({ id: `q:${q.id}`, kind: 'quiz' as const, title: q.title, maxPoints: 100, href: `/kelas/${classId}/kuis/${q.id}` })),
  ];

  const colScores: Record<string, number[]> = {};
  rawCols.forEach((c) => { colScores[c.id] = []; });

  const rows = members.map((m) => {
    const cells: TeacherGradeBook['rows'][number]['cells'] = {};
    const myNorms: number[] = [];

    for (const a of asgs) {
      const key = `a:${a.id}`;
      const s = subKey.get(`${a.id}:${m.id}`);
      if (s && s.graded_at && s.score !== null) {
        const norm = Math.round((Number(s.score) / Number(a.max_points)) * 1000) / 10;
        myNorms.push(norm);
        colScores[key]!.push(norm);
        cells[key] = {
          display: Number(a.max_points) === 100 ? String(Math.round(Number(s.score) * 10) / 10) : `${Math.round(Number(s.score) * 10) / 10}/${a.max_points} (${norm})`,
          normalized: norm,
          status: 'graded',
          href: `/kelas/${classId}/tugas/${a.id}`,
        };
      } else if (s) {
        cells[key] = { display: s.is_late ? 'Terlambat' : 'Belum dinilai', normalized: null, status: s.is_late ? 'late' : 'submitted', href: `/kelas/${classId}/tugas/${a.id}` };
      } else {
        cells[key] = { display: 'Belum', normalized: null, status: 'missing', href: `/kelas/${classId}/tugas/${a.id}` };
      }
    }

    for (const q of quizzes) {
      const key = `q:${q.id}`;
      const r = qrKey.get(`${q.id}:${m.id}`);
      if (r) {
        const sc = Math.round(Number(r.score) * 10) / 10;
        myNorms.push(sc);
        colScores[key]!.push(sc);
        cells[key] = { display: String(sc), normalized: sc, status: 'graded', href: `/kelas/${classId}/kuis/${q.id}?siswa=${m.id}` };
      } else {
        cells[key] = { display: 'Belum', normalized: null, status: 'missing', href: `/kelas/${classId}/kuis/${q.id}` };
      }
    }

    return { member: m, cells, average: avg(myNorms) };
  });

  const columns: GradeColumn[] = rawCols.map((c) => ({ ...c, average: avg(colScores[c.id] ?? []) }));
  const studentAvgs = rows.map((r) => r.average).filter((v): v is number => v !== null);
  return { columns, rows, classAverage: avg(studentAvgs) };
}

export async function loadStudentGrades(sb: SupabaseClient, classId: string, uid: string): Promise<StudentGradeList> {
  const [asgRes, quizRes] = await Promise.all([
    sb.from('assignments').select('id, title, max_points, deadline').eq('class_id', classId).order('deadline'),
    sb.from('quizzes').select('id, title, created_at').eq('class_id', classId).order('created_at'),
  ]);
  const asgs = must<{ id: string; title: string; max_points: number; deadline: string }>(asgRes, 'assignments');
  const quizzes = must<{ id: string; title: string; created_at: string }>(quizRes, 'quizzes');

  const [subsRes, qresRes] = await Promise.all([
    asgs.length
      ? sb.from('submissions').select('assignment_id, score, graded_at, is_late, submitted_at, teacher_comment').eq('student_id', uid).in('assignment_id', asgs.map((a) => a.id))
      : Promise.resolve({ data: [], error: null }),
    quizzes.length
      ? sb.from('quiz_results').select('quiz_id, score, submitted_at').eq('student_id', uid).in('quiz_id', quizzes.map((q) => q.id))
      : Promise.resolve({ data: [], error: null }),
  ]);
  const subs = must<{ assignment_id: string; score: number | null; graded_at: string | null; is_late: boolean; submitted_at: string; teacher_comment: string | null }>(subsRes, 'submissions');
  const qres = must<{ quiz_id: string; score: number; submitted_at: string }>(qresRes, 'quiz results');
  const subByA = new Map(subs.map((s) => [s.assignment_id, s]));
  const qrByQ = new Map(qres.map((r) => [r.quiz_id, r]));

  const items: StudentGradeList['items'] = [];
  const norms: number[] = [];

  for (const a of asgs) {
    const s = subByA.get(a.id);
    if (s && s.graded_at && s.score !== null) {
      const norm = Math.round((Number(s.score) / Number(a.max_points)) * 1000) / 10;
      norms.push(norm);
      items.push({ id: a.id, kind: 'assignment', title: a.title, status: 'graded', rawScore: Number(s.score), maxPoints: Number(a.max_points), normalized: norm, comment: s.teacher_comment, date: s.graded_at, href: `/kelas/${classId}/tugas/${a.id}` });
    } else if (s) {
      items.push({ id: a.id, kind: 'assignment', title: a.title, status: s.is_late ? 'late' : 'submitted', rawScore: null, maxPoints: Number(a.max_points), normalized: null, comment: s.teacher_comment, date: s.submitted_at, href: `/kelas/${classId}/tugas/${a.id}` });
    } else {
      items.push({ id: a.id, kind: 'assignment', title: a.title, status: 'missing', rawScore: null, maxPoints: Number(a.max_points), normalized: null, comment: null, date: a.deadline, href: `/kelas/${classId}/tugas/${a.id}` });
    }
  }

  for (const q of quizzes) {
    const r = qrByQ.get(q.id);
    if (r) {
      const sc = Math.round(Number(r.score) * 10) / 10;
      norms.push(sc);
      items.push({ id: q.id, kind: 'quiz', title: q.title, status: 'graded', rawScore: sc, maxPoints: 100, normalized: sc, comment: null, date: r.submitted_at, href: `/kelas/${classId}/kuis/${q.id}` });
    } else {
      items.push({ id: q.id, kind: 'quiz', title: q.title, status: 'missing', rawScore: null, maxPoints: 100, normalized: null, comment: null, date: q.created_at, href: `/kelas/${classId}/kuis/${q.id}` });
    }
  }

  return { items, average: avg(norms), gradedCount: norms.length };
}

// ==================== TEACHER ANALYTICS ====================
export type TeacherAnalytics = {
  classes: { id: string; name: string; subject: string; archived: boolean }[];
  selectedClassId: string | null;
  overview: {
    students: number;
    avgAttendance: number | null;
    avgProgress: number | null;
    avgQuizScore: number | null;
    assignmentCompletionRate: number | null;
    avgGrade: number | null;
  };
  classComparison: { classId: string; label: string; attendance: number | null; progress: number | null; quizAvg: number | null; assignmentCompletion: number | null }[];
  attendanceTrend: { label: string; value: number | null }[];
  sectionProgress: { key: string; label: string; icon: string; count: number; percent: number }[];
  quizDistribution: { label: string; count: number; tone: string }[];
  assignmentStats: { id: string; classId: string; title: string; className: string; submitted: number; graded: number; late: number; total: number; rate: number | null }[];
  studentPerformance: {
    studentId: string;
    name: string;
    email: string;
    classNames: string[];
    attendance: number | null;
    progress: number;
    karyaScore: number | null;
    classQuizAvg: number | null;
    assignmentAvg: number | null;
    overallAvg: number | null;
    reflectionSaved: boolean;
  }[];
};

export async function loadTeacherAnalytics(sb: SupabaseClient, selectedClassId?: string): Promise<TeacherAnalytics> {
  const [clsRes, memRes, sessRes, recsRes, progRes, karyaRes, reflRes, asgRes, subRes, quizRes, qresRes] = await Promise.all([
    sb.from('my_taught_classes').select('id, name, subject, archived').order('created_at'),
    sb.from('class_members').select('class_id, student_id').eq('active', true),
    sb.from('attendance_sessions').select('id, class_id, title, session_date, is_open').order('session_date', { ascending: false }),
    sb.from('attendance_records').select('session_id, student_id, status'),
    sb.from('learning_progress').select('student_id, section_key'),
    sb.from('karya_quiz_attempts').select('student_id, finished, score'),
    sb.from('reflections').select('student_id, saved_at'),
    sb.from('assignments').select('id, class_id, title, max_points, deadline').order('deadline', { ascending: false }),
    sb.from('submissions').select('assignment_id, student_id, score, graded_at, is_late'),
    sb.from('quizzes').select('id, class_id, title'),
    sb.from('quiz_results').select('quiz_id, student_id, score'),
  ]);

  const classes = must<{ id: string; name: string; subject: string; archived: boolean }>(clsRes, 'classes');
  const validSelected = selectedClassId && classes.some((c) => c.id === selectedClassId) ? selectedClassId : null;
  const scopedClassIds = new Set(validSelected ? [validSelected] : classes.map((c) => c.id));
  const cName = new Map(classes.map((c) => [c.id, c.name]));

  const allMembers = must<{ class_id: string; student_id: string }>(memRes, 'members');
  const members = allMembers.filter((m) => scopedClassIds.has(m.class_id));
  const studentIds = [...new Set(members.map((m) => m.student_id))];
  const studentSet = new Set(studentIds);

  const profiles = studentIds.length
    ? must<{ id: string; full_name: string; email: string }>(
        await sb.from('profiles').select('id, full_name, email').in('id', studentIds),
        'profiles',
      )
    : [];
  const pMap = new Map(profiles.map((p) => [p.id, p]));

  const allSessions = must<{ id: string; class_id: string; title: string; session_date: string; is_open: boolean }>(sessRes, 'sessions');
  const sessions = allSessions.filter((s) => scopedClassIds.has(s.class_id));
  const sessIds = new Set(sessions.map((s) => s.id));
  const allRecords = must<{ session_id: string; student_id: string; status: string }>(recsRes, 'records');
  const records = allRecords.filter((r) => sessIds.has(r.session_id) && studentSet.has(r.student_id));

  const allProgress = must<{ student_id: string; section_key: string }>(progRes, 'progress');
  const progress = allProgress.filter((p) => studentSet.has(p.student_id));
  const allKarya = must<{ student_id: string; finished: boolean; score: number | null }>(karyaRes, 'karya attempts');
  const karya = allKarya.filter((k) => studentSet.has(k.student_id));
  const allRefl = must<{ student_id: string; saved_at: string | null }>(reflRes, 'reflections');
  const reflSaved = new Set(allRefl.filter((r) => r.saved_at && studentSet.has(r.student_id)).map((r) => r.student_id));

  const allAsgs = must<{ id: string; class_id: string; title: string; max_points: number; deadline: string }>(asgRes, 'assignments');
  const asgs = allAsgs.filter((a) => scopedClassIds.has(a.class_id));
  const asgMap = new Map(asgs.map((a) => [a.id, a]));
  const allSubs = must<{ assignment_id: string; student_id: string; score: number | null; graded_at: string | null; is_late: boolean }>(subRes, 'submissions');
  const subs = allSubs.filter((s) => asgMap.has(s.assignment_id) && studentSet.has(s.student_id));

  const allQuizzes = must<{ id: string; class_id: string; title: string }>(quizRes, 'quizzes');
  const quizzes = allQuizzes.filter((q) => scopedClassIds.has(q.class_id));
  const quizIds = new Set(quizzes.map((q) => q.id));
  const allQres = must<{ quiz_id: string; student_id: string; score: number }>(qresRes, 'quiz results');
  const qres = allQres.filter((r) => quizIds.has(r.quiz_id) && studentSet.has(r.student_id));

  // Class comparison across ALL teacher's classes
  const classComparison = classes.map((c) => {
    const cm = allMembers.filter((m) => m.class_id === c.id);
    const cSids = new Set(cm.map((m) => m.student_id));
    const cSess = new Set(allSessions.filter((s) => s.class_id === c.id).map((s) => s.id));
    const cRecs = allRecords.filter((r) => cSess.has(r.session_id) && cSids.has(r.student_id));
    const cProgPcts = [...cSids].map((sid) => pct(allProgress.filter((p) => p.student_id === sid).length, SECTIONS.length) ?? 0);
    const cQuizIds = new Set(allQuizzes.filter((q) => q.class_id === c.id).map((q) => q.id));
    const cScores = [
      ...allQres.filter((r) => cQuizIds.has(r.quiz_id) && cSids.has(r.student_id)).map((r) => Number(r.score)),
      ...allKarya.filter((k) => cSids.has(k.student_id) && k.finished && k.score !== null).map((k) => Number(k.score)),
    ];
    const cAsgs = allAsgs.filter((a) => a.class_id === c.id);
    const cAsgIds = new Set(cAsgs.map((a) => a.id));
    const cSubs = allSubs.filter((s) => cAsgIds.has(s.assignment_id) && cSids.has(s.student_id));
    const denom = cAsgs.length * cSids.size;
    return {
      classId: c.id,
      label: c.name.length > 22 ? `${c.name.slice(0, 20)}…` : c.name,
      attendance: pct(cRecs.filter((r) => r.status === 'hadir').length, cRecs.length),
      progress: avg(cProgPcts),
      quizAvg: avg(cScores),
      assignmentCompletion: denom > 0 ? pct(cSubs.length, denom) : null,
    };
  });

  // Attendance trend (last 10 sessions chronologically)
  const memCountByClass = group(allMembers, (m) => m.class_id);
  const recBySess = group(records, (r) => r.session_id);
  const attendanceTrend = [...sessions].reverse().slice(-10).map((s) => {
    const rs = recBySess[s.id] ?? [];
    const denom = s.is_open ? (memCountByClass[s.class_id]?.length ?? 0) : rs.length;
    return { label: s.session_date.slice(5).replace('-', '/'), value: pct(rs.filter((r) => r.status === 'hadir').length, denom) };
  });

  // Learning progress breakdown across 7 sections
  const sectionProgress = SECTIONS.map((s) => {
    const count = progress.filter((p) => p.section_key === s.key).length;
    return { key: s.key, label: s.label, icon: s.icon, count, percent: pct(count, studentIds.length) ?? 0 };
  });

  // Quiz score distribution (all finished quiz scores: class quizzes + Karya Ilmiah quiz)
  const allQuizScores = [
    ...qres.map((r) => Number(r.score)),
    ...karya.filter((k) => k.finished && k.score !== null).map((k) => Number(k.score)),
  ];
  const quizDistribution = [
    { label: '90–100 (Sangat Baik)', count: allQuizScores.filter((v) => v >= 90).length, tone: 'bg-brand-green' },
    { label: '75–89 (Tuntas / KKM)', count: allQuizScores.filter((v) => v >= 75 && v < 90).length, tone: 'bg-sky' },
    { label: '60–74 (Perlu Penguatan)', count: allQuizScores.filter((v) => v >= 60 && v < 75).length, tone: 'bg-amber-400' },
    { label: '< 60 (Perlu Bimbingan)', count: allQuizScores.filter((v) => v < 60).length, tone: 'bg-rose-400' },
  ];

  // Assignment completion stats
  const assignmentStats = asgs.map((a) => {
    const total = memCountByClass[a.class_id]?.length ?? 0;
    const aSubs = subs.filter((s) => s.assignment_id === a.id);
    return {
      id: a.id,
      classId: a.class_id,
      title: a.title,
      className: cName.get(a.class_id) ?? '',
      submitted: aSubs.length,
      graded: aSubs.filter((s) => s.graded_at !== null).length,
      late: aSubs.filter((s) => s.is_late).length,
      total,
      rate: total > 0 ? pct(aSubs.length, total) : null,
    };
  });

  // Per-student performance
  const studentPerformance = studentIds
    .filter((sid) => pMap.has(sid))
    .map((sid) => {
      const pr = pMap.get(sid)!;
      const myClassIds = members.filter((m) => m.student_id === sid).map((m) => m.class_id);
      const myRecs = records.filter((r) => r.student_id === sid);
      const myProg = pct(progress.filter((p) => p.student_id === sid).length, SECTIONS.length) ?? 0;
      const k = karya.find((x) => x.student_id === sid);
      const karyaScore = k?.finished && k.score !== null ? Number(k.score) : null;
      const myQr = qres.filter((r) => r.student_id === sid).map((r) => Number(r.score));
      const myAsgNorms = subs
        .filter((s) => s.student_id === sid && s.graded_at !== null && s.score !== null)
        .map((s) => (Number(s.score) / Number(asgMap.get(s.assignment_id)!.max_points)) * 100);
      const gradedItems = [...myAsgNorms, ...myQr];
      return {
        studentId: sid,
        name: pr.full_name,
        email: pr.email,
        classNames: myClassIds.map((cid) => cName.get(cid) ?? '').filter(Boolean),
        attendance: pct(myRecs.filter((r) => r.status === 'hadir').length, myRecs.length),
        progress: myProg,
        karyaScore,
        classQuizAvg: avg(myQr),
        assignmentAvg: avg(myAsgNorms),
        overallAvg: avg(gradedItems),
        reflectionSaved: reflSaved.has(sid),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));

  const totalExpectedSubs = asgs.reduce((acc, a) => acc + (memCountByClass[a.class_id]?.length ?? 0), 0);
  const allOverallAvgs = studentPerformance.map((s) => s.overallAvg).filter((v): v is number => v !== null);

  return {
    classes,
    selectedClassId: validSelected,
    overview: {
      students: studentIds.length,
      avgAttendance: pct(records.filter((r) => r.status === 'hadir').length, records.length),
      avgProgress: avg(studentPerformance.map((s) => s.progress)),
      avgQuizScore: avg(allQuizScores),
      assignmentCompletionRate: totalExpectedSubs > 0 ? pct(subs.length, totalExpectedSubs) : null,
      avgGrade: avg(allOverallAvgs),
    },
    classComparison,
    attendanceTrend,
    sectionProgress,
    quizDistribution,
    assignmentStats,
    studentPerformance,
  };
}
