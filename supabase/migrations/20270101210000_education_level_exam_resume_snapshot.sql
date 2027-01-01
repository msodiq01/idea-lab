begin;

create or replace function public.idea_lab_start_education_course_level_exam(p_level_id uuid)
returns jsonb
language plpgsql volatile security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_level record;
  v_progress record;
  v_has_membership boolean:=false;
  v_has_progress boolean:=false;
  v_purpose text;
  v_attempt_no integer;
  v_attempt_id uuid;
  v_safe_questions jsonb;
  v_existing record;
  v_question_set jsonb;
  v_attempt_pass_score smallint;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists (
    select 1 from idea_app.education_profiles p
    where p.user_id=v_user and p.role='student'
  ) then
    raise exception using errcode='42501',message='Student profile required';
  end if;

  select l.id as level_id,l.course_id,l.level_number,l.title as level_title,
    l.pass_score,l.assessment_instructions,l.assessment_questions,
    c.title as course_title,c.teacher_user_id,c.status as course_status
  into v_level
  from idea_app.education_course_levels l
  join idea_app.education_courses c on c.id=l.course_id
  where l.id=p_level_id;
  if not found or v_level.course_status<>'published' then
    raise exception using errcode='P0002',message='E’lon qilingan kurs darajasi topilmadi';
  end if;
  if v_level.teacher_user_id=v_user then
    raise exception using errcode='42501',message='Ustoz o‘z kursining imtihonini topshira olmaydi';
  end if;
  if jsonb_typeof(v_level.assessment_questions) is distinct from 'array'
     or jsonb_array_length(v_level.assessment_questions) not between 3 and 10 then
    raise exception using errcode='P0001',message='Ustoz bu daraja uchun imtihon savollarini hali kiritmagan';
  end if;

  select p.status,p.entry_method into v_progress
  from idea_app.education_course_level_progress p
  where p.course_id=v_level.course_id and p.level_id=p_level_id
    and p.learner_user_id=v_user
  for update;
  v_has_progress:=found;

  if v_has_progress and v_progress.status='completed' then
    raise exception using errcode='P0001',message='Siz bu darajani muvaffaqiyatli yakunlagansiz';
  end if;

  select exists (
    select 1
    from idea_app.education_course_groups g
    join idea_app.education_course_group_members m on m.group_id=g.id
    where g.course_id=v_level.course_id and g.level_id=p_level_id
      and g.status='active' and m.learner_user_id=v_user and m.member_status='active'
  ) into v_has_membership;

  if v_has_progress and v_progress.status in ('unlocked','in_progress') then
    if v_has_membership then
      v_purpose:='completion';
    elsif v_progress.entry_method='placement' then
      raise exception using errcode='P0001',message='Darajangiz aniqlangan. Endi shu darajadagi ochiq guruhga ariza yuboring';
    else
      raise exception using errcode='P0001',message='Daraja yakuniy imtihoni guruh rasmiy boshlangach ochiladi';
    end if;
  else
    v_purpose:='placement';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user::text||':'||p_level_id::text,0));
  select a.id,a.attempt_no,a.attempt_purpose,a.question_set,a.pass_score
  into v_existing
  from idea_app.education_course_level_exam_attempts a
  where a.level_id=p_level_id and a.learner_user_id=v_user and a.status='in_progress'
  order by a.created_at desc
  limit 1
  for update;

  if found then
    v_attempt_id:=v_existing.id;
    v_attempt_no:=v_existing.attempt_no;
    v_purpose:=v_existing.attempt_purpose;
    v_question_set:=v_existing.question_set;
    v_attempt_pass_score:=v_existing.pass_score;
  else
    select coalesce(max(a.attempt_no),0)+1 into v_attempt_no
    from idea_app.education_course_level_exam_attempts a
    where a.level_id=p_level_id and a.learner_user_id=v_user and a.attempt_purpose=v_purpose;
    if v_attempt_no>20 then
      raise exception using errcode='P0001',message='Bu imtihon uchun urinishlar chegarasiga yetdingiz';
    end if;

    insert into idea_app.education_course_level_exam_attempts(
      course_id,level_id,learner_user_id,teacher_user_id,attempt_purpose,
      attempt_no,question_set,pass_score
    ) values (
      v_level.course_id,p_level_id,v_user,v_level.teacher_user_id,v_purpose,
      v_attempt_no,v_level.assessment_questions,v_level.pass_score
    ) returning id into v_attempt_id;
    v_question_set:=v_level.assessment_questions;
    v_attempt_pass_score:=v_level.pass_score;
  end if;

  select coalesce(jsonb_agg(q.value-'correct_index'-'explanation' order by q.ordinality),'[]'::jsonb)
  into v_safe_questions
  from jsonb_array_elements(v_question_set) with ordinality q(value,ordinality);

  return jsonb_build_object(
    'attempt_id',v_attempt_id,
    'course_id',v_level.course_id,
    'course_title',v_level.course_title,
    'level_id',p_level_id,
    'level_number',v_level.level_number,
    'level_title',v_level.level_title,
    'pass_score',v_attempt_pass_score,
    'instructions',v_level.assessment_instructions,
    'attempt_no',v_attempt_no,
    'attempt_purpose',v_purpose,
    'questions',v_safe_questions
  );
end;
$function$;

revoke all on function public.idea_lab_start_education_course_level_exam(uuid) from public,anon;
grant execute on function public.idea_lab_start_education_course_level_exam(uuid) to authenticated;

commit;
