import type { NextRequest } from 'next/server';
import { explain, fail, handle, UUID, type Ctx, type Result } from '@/lib/actions';

const STATUSES = ['hadir', 'izin', 'sakit', 'alpa'];

export const POST = (req: NextRequest, { params }: { params: Promise<{ id: string; sid: string }> }) => handle(req, async (c) => {
  const { id, sid } = await params; const r = await run(c, id, sid);
  return UUID.test(id) ? explain(c.sb, id, r) : r;
});

async function run({ sb, form }: Ctx, id: string, sid: string): Promise<Result> {
   if (!UUID.test(id) || !UUID.test(sid)) return { to: '/', error: 'forbidden' };
  const to = `/kelas/${id}/presensi/${sid}`, back = `/kelas/${id}/presensi`;
  // the session must belong to THIS class (blocks mixing ids across classes); RLS also limits what is visible
  const { data: s } = await sb.from('attendance_sessions').select('id').eq('id', sid).eq('class_id', id).maybeSingle();
  if (!s) return { to: back, error: 'forbidden' };
  const action = String(form.get('action') ?? '');

  if (action === 'checkin') {                                  // student, own account only (auth.uid() inside the function)
    const { error } = await sb.rpc('check_in_attendance', { p_session_id: sid });
    return error ? fail(back, error.message) : { to: back, ok: 'checkin' };
  }
  if (action === 'buka') {                                     // teacher: RLS lets only the class owner update (and only if not archived)
    const { data, error } = await sb.from('attendance_sessions').update({ is_open: true }).eq('id', sid).select('id');
    if (error) return fail(to, error.message);
    return data?.length ? { to, ok: 'buka' } : { to, error: 'forbidden' };
  }
  if (action === 'tutup') {
    const { error } = await sb.rpc('close_attendance_session', { p_session_id: sid });
    return error ? fail(to, error.message) : { to, ok: 'tutup' };
  }
  if (action === 'status') {                                   // teacher manual change (insert-or-update, one row per student)
    const student = String(form.get('student_id') ?? ''), status = String(form.get('status') ?? '');
    if (!UUID.test(student) || !STATUSES.includes(status)) return { to, error: 'invalid' };
    const { data, error } = await sb.from('attendance_records').upsert({ session_id: sid, student_id: student, status }, { onConflict: 'session_id,student_id' }).select('id');
    if (error) return fail(to, error.message);
    return data?.length ? { to, ok: 'status' } : { to, error: 'forbidden' };
  }
  return { to, error: 'invalid' };
}
