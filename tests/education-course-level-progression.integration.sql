\set ON_ERROR_STOP on

insert into auth.users(id) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');

insert into idea_app.education_profiles(user_id,role) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','teacher'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','student'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','student');

insert into idea_app.education_courses(
 id,teacher_user_id,title,subject_label,grade_label,description,status
) values (
 '11111111-1111-4111-8111-111111111111',
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 'Progression test course','History','All levels','Test course','published'
);

insert into idea_app.education_course_levels(id,course_id,level_number,title,pass_score) values
 ('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111',1,'Foundation',70),
 ('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111',2,'Advanced',70);

insert into idea_app.education_course_groups(
 id,course_id,level_id,teacher_user_id,title,capacity,status
) values
 ('44444444-4444-4444-8444-444444444444','11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Foundation group',20,'collecting'),
 ('55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111',
  '33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Advanced group',20,'collecting');

insert into idea_app.education_teacher_public_profiles(
 user_id,publication_state,teacher_verified,moderator_approved_at,teacher_consent_at,published_at,display_name
) values (
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','published',true,now(),now(),now(),'Teacher Test'
);

do $$
declare
  v_questions jsonb := jsonb_build_array(
    jsonb_build_object('id','q1','question','Which answer is correct?','options',jsonb_build_array('A','B','C','D'),'correct_index',0,'explanation','A is correct'),
    jsonb_build_object('id','q2','question','Which answer is correct?','options',jsonb_build_array('A','B','C','D'),'correct_index',1,'explanation','B is correct'),
    jsonb_build_object('id','q3','question','Which answer is correct?','options',jsonb_build_array('A','B','C','D'),'correct_index',2,'explanation','C is correct')
  );
  v_exam jsonb;
  v_result jsonb;
  v_attempt uuid;
  v_question_set jsonb;
  v_answers jsonb;
  v_blocked boolean;
  v_progress text;
  v_catalog jsonb;
  v_group jsonb;
begin
  perform set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
  perform public.idea_lab_save_education_course_level_assessment(
    '22222222-2222-4222-8222-222222222222',70,'Foundation exam',v_questions
  );
  perform public.idea_lab_save_education_course_level_assessment(
    '33333333-3333-4333-8333-333333333333',70,'Advanced exam',v_questions
  );

  -- A student cannot apply directly to an unearned higher level.
  perform set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
  v_blocked:=false;
  begin
    perform public.idea_lab_apply_to_education_course_group(
      '55555555-5555-4555-8555-555555555555',''
    );
  exception when sqlstate 'P0001' then
    v_blocked:=true;
  end;
  if not v_blocked then
    raise exception 'Higher-level application bypassed placement gate';
  end if;

  -- Placement exam has no answer key in the API response.
  v_exam:=public.idea_lab_start_education_course_level_exam(
    '33333333-3333-4333-8333-333333333333'
  );
  if v_exam->>'attempt_purpose'<>'placement' then
    raise exception 'Expected placement exam, got %',v_exam->>'attempt_purpose';
  end if;
  if exists(select 1 from jsonb_array_elements(v_exam->'questions') q where q.value ? 'correct_index' or q.value ? 'explanation') then
    raise exception 'Placement response leaked answer key';
  end if;
  v_attempt:=(v_exam->>'attempt_id')::uuid;
  -- Reopening the page resumes the same attempt and the same question snapshot.
  v_result:=public.idea_lab_start_education_course_level_exam(
    '33333333-3333-4333-8333-333333333333'
  );
  if v_result->>'attempt_id'<>v_attempt::text then
    raise exception 'An unfinished placement attempt was not resumed';
  end if;
  if (v_result->>'pass_score')::integer<>70 then
    raise exception 'Resumed attempt did not return its original pass score: %',v_result->>'pass_score';
  end if;
  -- A teacher may edit the level while a learner has an open attempt. The active attempt
  -- must keep the original pass threshold shown when it was created.
  update idea_app.education_course_levels set pass_score=85
  where id='33333333-3333-4333-8333-333333333333';
  v_result:=public.idea_lab_start_education_course_level_exam(
    '33333333-3333-4333-8333-333333333333'
  );
  if (v_result->>'pass_score')::integer<>70 then
    raise exception 'Resumed attempt threshold changed after teacher edit: %',v_result->>'pass_score';
  end if;
  update idea_app.education_course_levels set pass_score=70
  where id='33333333-3333-4333-8333-333333333333';
  select question_set into v_question_set
  from idea_app.education_course_level_exam_attempts where id=v_attempt;
  select jsonb_agg(jsonb_build_object(
    'question_id',q.value->>'id',
    'answer_index',(q.value->>'correct_index')::integer
  ) order by q.ordinality) into v_answers
  from jsonb_array_elements(v_question_set) with ordinality q(value,ordinality);
  v_result:=public.idea_lab_submit_education_course_level_exam(v_attempt,v_answers);
  if v_result->>'status'<>'completed' or (v_result->>'score')::numeric<>100 then
    raise exception 'Placement exam failed: %',v_result;
  end if;
  select status into v_progress
  from idea_app.education_course_level_progress
  where course_id='11111111-1111-4111-8111-111111111111'
    and level_id='33333333-3333-4333-8333-333333333333'
    and learner_user_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  if v_progress<>'in_progress' then
    raise exception 'Placement pass did not unlock entry into level 2: %',v_progress;
  end if;

  -- The public catalogue exposes only this learner's own level-entry state.
  v_catalog:=public.idea_lab_list_public_education_course_groups(null,48,0);
  select value into v_group from jsonb_array_elements(v_catalog->'items')
  where value->>'group_id'='55555555-5555-4555-8555-555555555555';
  if v_group->>'learner_level_status'<>'in_progress'
     or v_group->>'learner_level_entry_method'<>'placement' then
    raise exception 'Placement eligibility missing from learner catalogue: %',v_group;
  end if;

  -- A placement-passed learner can apply to the higher-level group.
  perform public.idea_lab_apply_to_education_course_group(
    '55555555-5555-4555-8555-555555555555',''
  );

  -- A different learner starts at level 1 and must pass its completion exam to unlock level 2.
  perform set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true);
  perform public.idea_lab_apply_to_education_course_group(
    '44444444-4444-4444-8444-444444444444',''
  );
  insert into idea_app.education_course_group_members(group_id,learner_user_id,member_status)
  values('44444444-4444-4444-8444-444444444444','cccccccc-cccc-4ccc-8ccc-cccccccccccc','active');
  update idea_app.education_course_groups set status='active'
  where id='44444444-4444-4444-8444-444444444444';

  v_exam:=public.idea_lab_start_education_course_level_exam(
    '22222222-2222-4222-8222-222222222222'
  );
  if v_exam->>'attempt_purpose'<>'completion' then
    raise exception 'Active group member should receive completion exam';
  end if;
  v_attempt:=(v_exam->>'attempt_id')::uuid;
  select question_set into v_question_set
  from idea_app.education_course_level_exam_attempts where id=v_attempt;
  select jsonb_agg(jsonb_build_object(
    'question_id',q.value->>'id',
    'answer_index',(q.value->>'correct_index')::integer
  ) order by q.ordinality) into v_answers
  from jsonb_array_elements(v_question_set) with ordinality q(value,ordinality);
  v_result:=public.idea_lab_submit_education_course_level_exam(v_attempt,v_answers);
  if v_result->>'status'<>'completed'
     or v_result->>'next_level_id'<>'33333333-3333-4333-8333-333333333333' then
    raise exception 'Level 1 completion did not unlock level 2: %',v_result;
  end if;

  select status into v_progress
  from idea_app.education_course_level_progress
  where course_id='11111111-1111-4111-8111-111111111111'
    and level_id='33333333-3333-4333-8333-333333333333'
    and learner_user_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  if v_progress<>'unlocked' then
    raise exception 'Next level progress should be unlocked: %',v_progress;
  end if;

  v_catalog:=public.idea_lab_list_public_education_course_groups(null,48,0);
  select value into v_group from jsonb_array_elements(v_catalog->'items')
  where value->>'group_id'='55555555-5555-4555-8555-555555555555';
  if v_group->>'learner_level_status'<>'unlocked'
     or v_group->>'learner_level_entry_method'<>'progression' then
    raise exception 'Progression eligibility missing from learner catalogue: %',v_group;
  end if;

  perform public.idea_lab_apply_to_education_course_group(
    '55555555-5555-4555-8555-555555555555',''
  );
  select status into v_progress
  from idea_app.education_course_level_progress
  where course_id='11111111-1111-4111-8111-111111111111'
    and level_id='33333333-3333-4333-8333-333333333333'
    and learner_user_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  if v_progress<>'in_progress' then
    raise exception 'Next level should become in progress on application: %',v_progress;
  end if;

  -- Group completion exam is withheld until the cohort is officially started.
  v_blocked:=false;
  begin
    perform public.idea_lab_start_education_course_level_exam(
      '33333333-3333-4333-8333-333333333333'
    );
  exception when sqlstate 'P0001' then
    v_blocked:=true;
  end;
  if not v_blocked then
    raise exception 'Completion exam opened before active membership';
  end if;
end;
$$;

do $$
begin
  if has_table_privilege('authenticated','idea_app.education_course_level_exam_attempts','select')
     or has_table_privilege('authenticated','idea_app.education_course_level_progress','select') then
    raise exception 'Private course progression tables are directly readable';
  end if;
  if has_function_privilege('anon','public.idea_lab_start_education_course_level_exam(uuid)','execute') then
    raise exception 'Anonymous role can start level exams';
  end if;
  if not has_function_privilege('authenticated','public.idea_lab_start_education_course_level_exam(uuid)','execute') then
    raise exception 'Authenticated role cannot start level exams';
  end if;
end;
$$;

select 'course level progression integration passed' as result;
