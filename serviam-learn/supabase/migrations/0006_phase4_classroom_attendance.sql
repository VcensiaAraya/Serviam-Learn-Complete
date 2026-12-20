-- SERVIAM LEARN — 0006 (Phase 4): classroom + attendance hardening. Run after 0005.

-- 1) Teachers may only REMOVE (active true -> false) members of their own class; no re-adding,
--    no editing of other columns. Re-joining stays a student action through join_class().
create or replace function public.class_members_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and is_class_teacher(old.class_id) then
    if new.class_id is distinct from old.class_id or new.student_id is distinct from old.student_id
       or new.joined_at is distinct from old.joined_at or not (old.active and not new.active) then
      raise exception 'Guru hanya dapat mengeluarkan siswa';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists class_members_guard on public.class_members;
create trigger class_members_guard before update on public.class_members
  for each row execute function public.class_members_guard();

-- 2) Check-in: still one record per (session, student). A record that is only the automatic/manual 'alpa'
--    placeholder (no check-in time) can be upgraded to 'hadir' while the session is open (e.g. after re-opening).
--    A status set by the teacher (izin/sakit/hadir) or an earlier check-in cannot be overwritten by the student.
create or replace function public.check_in_attendance(p_session_id uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare s attendance_sessions; r attendance_records; ts timestamptz := now();
begin
  select * into s from attendance_sessions where id = p_session_id;
  if s.id is null or not is_class_member(s.class_id) then raise exception 'Tidak diizinkan'; end if;
  if not class_writable(s.class_id) then raise exception 'Kelas diarsipkan dan hanya-baca'; end if;
  if not s.is_open then raise exception 'Presensi belum dibuka atau sudah ditutup'; end if;
  select * into r from attendance_records where session_id = p_session_id and student_id = auth.uid();
  if found then
    if r.checked_in_at is not null then raise exception 'Kamu sudah melakukan presensi untuk sesi ini'; end if;
    if r.status <> 'alpa' then raise exception 'Status presensimu sudah ditetapkan oleh guru'; end if;
    update attendance_records set status = 'hadir', checked_in_at = ts where id = r.id;
  else
    insert into attendance_records (session_id, student_id, status, checked_in_at) values (p_session_id, auth.uid(), 'hadir', ts);
  end if;
  return ts;
end $$;

-- 3) Attendance history is never deleted (statuses can be corrected, not erased).
revoke delete on public.attendance_sessions, public.attendance_records from authenticated;

-- 4) Input size limits enforced by the database as well as the server.
alter table public.classes drop constraint if exists classes_text_len;
alter table public.classes add constraint classes_text_len
  check (char_length(name) <= 100 and char_length(subject) <= 100 and char_length(coalesce(description,'')) <= 1000);
alter table public.attendance_sessions drop constraint if exists attendance_title_len;
alter table public.attendance_sessions add constraint attendance_title_len check (char_length(title) <= 120);
