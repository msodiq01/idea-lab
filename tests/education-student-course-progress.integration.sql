\set ON_ERROR_STOP on

do $$
declare
  v_data jsonb;
  v_course jsonb;
  v_level_one jsonb;
  v_level_two jsonb;
  v_count integer;
  v_blocked boolean:=false;
begin
  -- The learner who passed a placement exam sees their own course and level state.
  perform set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
  v_data:=public.idea_lab_list_my_education_course_progress();
  if jsonb_array_length(v_data->'items')<>1 then
    raise exception 'Expected one enrolled course for placement learner: %',v_data;
  end if;
  v_course:=v_data->'items'->0;
  v_level_two:=(
    select value from jsonb_array_elements(v_course->'levels')
    where value->>'level_number'='2'
  );
  if v_level_two->>'status'<>'in_progress'
     or v_level_two->>'entry_method'<>'placement'
     or (v_level_two->>'best_score')::numeric<>100 then
    raise exception 'Placement learner course progress is incorrect: %',v_level_two;
  end if;
  if v_level_two ? 'answers' or v_level_two ? 'question_set'
     or v_level_two ? 'correct_index' then
    raise exception 'Learner progress endpoint leaked private exam data';
  end if;

  -- A learner who passed the first level sees the next level as unlocked.
  perform set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true);
  v_data:=public.idea_lab_list_my_education_course_progress();
  v_course:=v_data->'items'->0;
  v_level_one:=(
    select value from jsonb_array_elements(v_course->'levels')
    where value->>'level_number'='1'
  );
  v_level_two:=(
    select value from jsonb_array_elements(v_course->'levels')
    where value->>'level_number'='2'
  );
  if v_level_one->>'status'<>'completed' or v_level_two->>'status'<>'in_progress' then
    raise exception 'Progression learner course levels are incorrect: %, %',v_level_one,v_level_two;
  end if;

  -- A different student receives no course rows belonging to other learners.
  insert into auth.users(id) values('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
  insert into idea_app.education_profiles(user_id,role)
  values('dddddddd-dddd-4ddd-8ddd-dddddddddddd','student');
  perform set_config('request.jwt.claim.sub','dddddddd-dddd-4ddd-8ddd-dddddddddddd',true);
  v_data:=public.idea_lab_list_my_education_course_progress();
  if jsonb_array_length(v_data->'items')<>0 then
    raise exception 'Unrelated learner can see another learner course progress: %',v_data;
  end if;

  -- A teacher account cannot call the learner-only endpoint.
  perform set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
  begin
    perform public.idea_lab_list_my_education_course_progress();
  exception when sqlstate '42501' then
    v_blocked:=true;
  end;
  if not v_blocked then
    raise exception 'Teacher account was not blocked from learner course progress';
  end if;
end;
$$;

do $$
begin
  if has_function_privilege('anon','public.idea_lab_list_my_education_course_progress()','execute') then
    raise exception 'Anonymous role can read learner course progress';
  end if;
  if not has_function_privilege('authenticated','public.idea_lab_list_my_education_course_progress()','execute') then
    raise exception 'Authenticated role cannot read learner course progress';
  end if;
  if has_table_privilege('authenticated','idea_app.education_course_level_progress','select')
     or has_table_privilege('authenticated','idea_app.education_course_level_exam_attempts','select') then
    raise exception 'Learner has direct read access to private progression tables';
  end if;
end;
$$;

select 'student course progress integration passed' as result;
