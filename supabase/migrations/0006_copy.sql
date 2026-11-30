-- Copy: gender-inclusive label for the protagonist rating (no slash forms).
update public.questionnaire_templates
set schema = jsonb_set(schema, '{questions}', (
  select jsonb_agg(
    case when q ->> 'id' = 'ratings' then
      jsonb_set(q, '{items}', (select jsonb_agg(case when i ->> 'id' = 'protagonist' then i || '{"label":"הדמות הראשית","hint":"אכפת לכם ממנה"}'::jsonb else i end) from jsonb_array_elements(q -> 'items') i))
    else q end)
  from jsonb_array_elements(schema -> 'questions') q))
where schema ? 'questions';
