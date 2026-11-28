-- Default questionnaire template. Core question ids (continue, ratings, about,
-- strongest, weakest, key_answer, note) are validated by submit_response();
-- extra questions added in admin are stored under answers.extra.
insert into public.questionnaire_templates (name, genre_id, schema) values (
  'שאלון ברירת מחדל', null,
  '{
    "questions": [
      {"id": "continue", "type": "choice", "required": true,
       "label": "האם הייתם ממשיכים לפרק הבא?",
       "options": [{"value": "yes", "label": "כן"}, {"value": "maybe", "label": "אולי"}, {"value": "no", "label": "לא"}]},
      {"id": "ratings", "type": "ratings", "required": true, "label": "דרגו מ-1 עד 5",
       "items": [
         {"id": "hook", "label": "ההוק", "hint": "עד כמה הפתיחה תפסה אתכם"},
         {"id": "voice", "label": "הקול", "hint": "קול מספר ייחודי ואמין"},
         {"id": "clarity", "label": "הבהירות", "hint": "הבנתם מה קורה ולמי"},
         {"id": "protagonist", "label": "הגיבור/ה", "hint": "אכפת לכם ממנו/ה"},
         {"id": "pace", "label": "הקצב", "hint": "לא איטי מדי ולא דוחס מדי"}
       ]},
      {"id": "about", "type": "text", "required": true, "maxLength": 300, "label": "במשפט אחד: על מה לדעתכם הספר?"},
      {"id": "strongest", "type": "textarea", "required": false, "maxLength": 1000, "label": "מה הרגע הכי חזק?"},
      {"id": "weakest", "type": "textarea", "required": false, "maxLength": 1000, "label": "ומה הרגע הכי חלש?"},
      {"id": "key_answer", "type": "key_question", "required": true, "maxLength": 1000},
      {"id": "note", "type": "textarea", "required": true, "minLength": 125, "maxLength": 3000,
       "label": "כמה מילים חופשיות לכותב/ת",
       "hint": "מה הייתם רוצים שהכותב/ת יידע/תדע? לפחות 125 תווים — זה מה שהופך תגובה לשימושית."}
    ]
  }'::jsonb
);
